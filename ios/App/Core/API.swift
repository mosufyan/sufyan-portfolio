import Foundation

struct APIError: LocalizedError { let message: String; var status = 0
    var errorDescription: String? { message }
    var expired: Bool { status == 401 }
}

/// Sign-in and chat proofs travel in headers, so a redirect may only lead to the same secure host.
final class SameHost: NSObject, URLSessionTaskDelegate {
    nonisolated static func allows(_ from: URL?, _ to: URL?) -> Bool { to?.scheme == "https" && to?.host()?.lowercased() == from?.host()?.lowercased() && from?.host() != nil }
    nonisolated func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? {
        Self.allows(task.originalRequest?.url, newRequest.url) ? newRequest : nil
    }
}

/// Talks to the website's own server. Debug builds use sample replies unless "Use the live website" is on.
final class API {
    static let shared = API()
    /// The address the server answers on. Without "www" it only forwards, and a forwarded form loses its contents.
    static let site = "https://www.mohammedsufyan.com"
    static var sample: Bool {
        #if DEBUG
        !UserDefaults.standard.bool(forKey: "live")
        #else
        false
        #endif
    }

    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral // replies and cookies stay in memory
        c.urlCache = nil; c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = 45
        c.waitsForConnectivity = false
        c.httpAdditionalHeaders = ["User-Agent": "PortfolioApp/1.0 (iPhone; iOS)", "Accept": "application/json"]
        return URLSession(configuration: c, delegate: SameHost(), delegateQueue: nil)
    }()

    func get(_ path: String, headers: [String: String] = [:]) async throws -> JSON { try await send("GET", path, nil, headers) }
    @discardableResult
    func post(_ path: String, _ body: [String: Any] = [:], headers: [String: String] = [:]) async throws -> JSON { try await send("POST", path, body, headers) }

    private func send(_ method: String, _ path: String, _ body: [String: Any]?, _ headers: [String: String]) async throws -> JSON {
        if Self.sample { return try await SampleServer.reply(method, path, JSON(body ?? [:])) }
        var r = URLRequest(url: URL(string: Self.site + path)!)
        r.httpMethod = method
        if let body {
            r.httpBody = try JSONSerialization.data(withJSONObject: body)
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return try await perform(r, headers)
    }

    /// One spoken turn: a WAV recording with a few text fields.
    func upload(_ path: String, wav: Data, fields: [String: String], headers: [String: String] = [:]) async throws -> JSON {
        if Self.sample { return try await SampleServer.reply("POST", path, JSON(fields)) }
        let b = "part-\(UUID().uuidString)"
        var d = Data()
        for (k, v) in fields { d.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8)) }
        d.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"utterance.wav\"\r\nContent-Type: audio/wav\r\n\r\n".utf8))
        d.append(wav); d.append(Data("\r\n--\(b)--\r\n".utf8))
        var r = URLRequest(url: URL(string: Self.site + path)!)
        r.httpMethod = "POST"; r.httpBody = d; r.timeoutInterval = 90
        r.setValue("multipart/form-data; boundary=\(b)", forHTTPHeaderField: "Content-Type")
        return try await perform(r, headers)
    }

    private func perform(_ req: URLRequest, _ headers: [String: String]) async throws -> JSON {
        var r = req
        r.setValue(Self.site, forHTTPHeaderField: "Origin")
        for (k, v) in headers { r.setValue(v, forHTTPHeaderField: k) }
        let data: Data, resp: URLResponse
        do { (data, resp) = try await session.data(for: r) } catch let e as URLError {
            if e.code == .cancelled { throw CancellationError() }
            throw APIError(message: e.code == .notConnectedToInternet ? T("You are offline. Try again when you are connected.") : T("Could not reach the website. Try again in a moment."))
        }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let j = JSON(data: data)
        if !(200..<300).contains(code) {
            let m = j.error.text ?? j.message.text
            throw APIError(message: m.map(T) ?? T(code == 429 ? "Too many tries. Wait a few minutes, then try again." : "Something went wrong. Try again in a moment."), status: code)
        }
        return j
    }

    /// Fields the website sends with each form, minus anything the phone should not share.
    static var context: [String: Any] {
        ["theme": UITraitCollection.current.userInterfaceStyle == .dark ? "dark" : "light", "accent": Prefs.shared.accentName,
         "locale": Lang.shared.id, "timezone": TimeZone.current.identifier, "deviceType": "mobile", "website": ""]
    }
    static var visitorID: String {
        if let v = UserDefaults.standard.string(forKey: "visitorID") { return v }
        let v = UUID().uuidString.lowercased()
        UserDefaults.standard.set(v, forKey: "visitorID")
        return v
    }
}
import UIKit
import UniformTypeIdentifiers

/// A visitor's details stay on this phone's clipboard only, and leave it after two minutes.
enum PrivateCopy { static func set(_ t: String) { UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: t]], options: [.localOnly: true, .expirationDate: Date.now.addingTimeInterval(120)]) } }
