import AuthenticationServices
import CryptoKit
import LocalAuthentication
import SwiftUI

/// Owner sign-in (Google through Firebase) kept in the Keychain, opened with Face ID.
@Observable final class OwnerSession: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = OwnerSession()
    private(set) var signedIn = false
    private(set) var unlocked = false
    private(set) var uid = ""
    @ObservationIgnored private var idToken = ""
    @ObservationIgnored private var expires = Date.distantPast
    @ObservationIgnored private var web: ASWebAuthenticationSession?
    static var configured: Bool { Firestore.configured && !Firestore.info("GoogleClientID").isEmpty }

    private override init() {
        super.init()
        // The Keychain outlives a deleted app, so a fresh install starts signed out.
        if !UserDefaults.standard.bool(forKey: "installed") { ["refresh", "email", "attestKey", "attestArtifact"].forEach { Keychain.set($0, nil) }; UserDefaults.standard.set(true, forKey: "installed") }
        signedIn = API.sample || Keychain.get("refresh") != nil
        uid = UserDefaults.standard.string(forKey: "ownerUID") ?? ""
    }
    var presentationAnchorWindow: UIWindow? { UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first }
    func presentationAnchor(for s: ASWebAuthenticationSession) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
    }

    /// Face ID, with the passcode as a fallback.
    func unlock() async -> Bool {
        if await Self.confirm(T("Open the owner space")) { opened = .now; touched = Self.begin; unlocked = true; return true }
        return false
    }
    static func confirm(_ why: String) async -> Bool {
        let c = LAContext()
        var e: NSError?
        guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return API.sample } // a simulator without a passcode
        return (try? await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: why)) ?? false
    }
    func lock() { unlocked = false }

    /// The website's limits: locked after 15 idle minutes, and after 8 hours whatever happens.
    nonisolated static let idleLimit: TimeInterval = 15 * 60, longest: TimeInterval = 8 * 3600, warning: TimeInterval = 2 * 60
    @ObservationIgnored private(set) var opened = Date.now
    @ObservationIgnored var touched = OwnerSession.begin
    private static var begin: Date {
        #if DEBUG
        .now.addingTimeInterval(-UserDefaults.standard.double(forKey: "idled"))
        #else
        .now
        #endif
    }
    nonisolated static func left(opened: Date, touched: Date, now: Date = .now) -> TimeInterval { min(idleLimit - now.timeIntervalSince(touched), longest - now.timeIntervalSince(opened)) }
    var left: TimeInterval { Self.left(opened: opened, touched: touched) }

    func signIn() async throws {
        guard Self.configured else { throw APIError(message: T("Owner sign-in is not connected in this build yet.")) }
        let client = Firestore.info("GoogleClientID"), scheme = Firestore.info("GoogleReversedClientID")
        let verifier = Data((0..<32).map { _ in UInt8.random(in: 0...255) }).urlSafe
        let state = UUID().uuidString
        var u = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        let redirect = "\(scheme):/oauth2redirect"
        u.queryItems = [("client_id", client), ("redirect_uri", redirect), ("response_type", "code"), ("scope", "openid email profile"), ("state", state),
                        ("code_challenge", Data(SHA256.hash(data: Data(verifier.utf8))).urlSafe), ("code_challenge_method", "S256")].map { URLQueryItem(name: $0.0, value: $0.1) }
        let back: URL = try await withCheckedThrowingContinuation { k in
            let s = ASWebAuthenticationSession(url: u.url!, callback: .customScheme(scheme)) { url, e in
                if let url { k.resume(returning: url) } else { k.resume(throwing: e ?? CancellationError()) }
            }
            s.presentationContextProvider = self; web = s; s.start()
        }
        let parts = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard parts.first(where: { $0.name == "state" })?.value == state, let code = parts.first(where: { $0.name == "code" })?.value else { throw APIError(message: T("Google did not finish signing you in.")) }
        let g = try await form("https://oauth2.googleapis.com/token", ["client_id": client, "code": code, "code_verifier": verifier, "grant_type": "authorization_code", "redirect_uri": redirect])
        let f = try await post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp",
            ["postBody": "id_token=\(g.id_token.string)&providerId=google.com", "requestUri": "http://localhost", "returnSecureToken": true])
        guard let t = f.idToken.text, let r = f.refreshToken.text else { throw APIError(message: T("Google did not finish signing you in.")) }
        idToken = t; expires = .now.addingTimeInterval(3300); uid = f.localId.string
        do { try await API.shared.post("/api/owner/session/login", ["idToken": t]) } catch { idToken = ""; throw APIError(message: T("This account is not an owner of the site.")) }
        Keychain.set("refresh", r); Keychain.set("email", f.email.string)
        UserDefaults.standard.set(uid, forKey: "ownerUID")
        signedIn = true; opened = .now; touched = .now; unlocked = true
        await OwnerStore.shared.recordSession(true)
    }
    func signOut() async {
        await OwnerStore.shared.recordSession(false)
        _ = try? await api("POST", "/api/owner/session/logout")
        Keychain.set("refresh", nil); Keychain.set("email", nil); OwnerStore.shared.forget(); idToken = ""; signedIn = API.sample; unlocked = false; AppGroup.waiting = 0; Alerts.clear(); OwnerFiles.clear()
    }

    func freshToken() async -> String? {
        if !idToken.isEmpty && expires > .now { return idToken }
        guard let r = Keychain.get("refresh"), Firestore.configured,
              let j = try? await form("https://securetoken.googleapis.com/v1/token", ["grant_type": "refresh_token", "refresh_token": r]), let t = j.id_token.text else { return nil }
        guard Keychain.get("refresh") == r else { return nil } // signed out, or in as someone else, while this was on its way
        idToken = t; expires = .now.addingTimeInterval(3300)
        return t
    }
    /// An owner request with the sign-in token attached.
    @discardableResult func api(_ m: String, _ path: String, _ body: [String: Any] = [:]) async throws -> JSON {
        var h: [String: String] = [:]
        if !API.sample { guard let t = await freshToken() else { throw APIError(message: T("Sign in again to continue."), status: 401) }; h["Authorization"] = "Bearer \(t)" }
        return m == "GET" ? try await API.shared.get(path, headers: h) : try await API.shared.post(path, body, headers: h)
    }

    private func form(_ url: String, _ f: [String: String]) async throws -> JSON {
        var c = URLComponents(); c.queryItems = f.map { URLQueryItem(name: $0.key, value: $0.value) }
        return try await raw(url, Data((c.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8), "application/x-www-form-urlencoded")
    }
    private func post(_ url: String, _ b: [String: Any]) async throws -> JSON { try await raw(url, JSONSerialization.data(withJSONObject: b), "application/json") }
    private func raw(_ url: String, _ d: Data, _ type: String) async throws -> JSON {
        var r = URLRequest(url: URL(string: url)!); r.httpMethod = "POST"; r.httpBody = d
        if !url.hasPrefix("https://oauth2.") { // Firebase signs in only apps that prove they are genuine
            r.setValue(Firestore.info("FirebaseAPIKey"), forHTTPHeaderField: "X-Goog-Api-Key")
            if let t = await AppCheck.shared.token() { r.setValue(t, forHTTPHeaderField: "X-Firebase-AppCheck") }
        }
        r.setValue(type, forHTTPHeaderField: "Content-Type"); r.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        let (o, resp) = try await Net.quiet.data(for: r)
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw APIError(message: T("Google did not finish signing you in.")) }
        return JSON(data: o)
    }
}

extension Data { var urlSafe: String { base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") } }

/// Exports with visitor details: removed at sign-out and each time the app starts.
enum OwnerFiles {
    private static let place = URL.temporaryDirectory.appending(path: "owner", directoryHint: .isDirectory)
    static var folder: URL { try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete]); return place }
    static func clear() { try? FileManager.default.removeItem(at: place) }
}

enum Keychain {
    private static func q(_ k: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: "owner", kSecAttrAccount: k] }
    static func get(_ k: String) -> String? {
        var o: AnyObject?
        guard SecItemCopyMatching(q(k).merging([kSecReturnData: true]) { _, b in b } as CFDictionary, &o) == errSecSuccess, let d = o as? Data else { return nil }
        return String(decoding: d, as: UTF8.self)
    }
    static func set(_ k: String, _ v: String?) {
        SecItemDelete(q(k) as CFDictionary)
        if let v { SecItemAdd(q(k).merging([kSecValueData: Data(v.utf8), kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]) { _, b in b } as CFDictionary, nil) }
    }
}
