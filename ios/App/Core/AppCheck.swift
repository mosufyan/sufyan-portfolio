import CryptoKit
import DeviceCheck
import Foundation

/// Network sessions that never write replies, cookies or tokens to the phone's disk.
enum Net {
    static let quiet: URLSession = { let c = URLSessionConfiguration.ephemeral; c.urlCache = nil; c.requestCachePolicy = .reloadIgnoringLocalCacheData; c.timeoutIntervalForRequest = 45; return URLSession(configuration: c, delegate: SameHost(), delegateQueue: nil) }()
}

/// Firebase App Check for the app. The website proves itself with reCAPTCHA; the app proves itself with Apple's App Attest.
/// It needs a real iPhone and the Firebase app id, so it stays quiet in the Simulator.
final class AppCheck {
    static let shared = AppCheck()
    private var held = "", until = Date.distantPast
    private var running: Task<String?, Never>?
    private var appID: String { Firestore.info("FirebaseAppID") }

    func token() async -> String? {
        if !held.isEmpty && until > .now { return held }
        guard !appID.isEmpty, Firestore.configured else { return nil }
        #if TRIAL
        // The owner's own copy, signed without a paid Apple team, has no App Attest. It shows a private pass registered in Firebase instead.
        let pass = Firestore.info("AppCheckPass")
        if !pass.isEmpty { if let r = try? await call("exchangeDebugToken", ["debugToken": pass]), let t = r.token.text { keep(t, r) ; return t }; return nil }
        #endif
        guard DCAppAttestService.shared.isSupported else { return nil }
        if let running { return await running.value }
        let t = Task { () -> String? in
            if let t = try? await prove() { return t }
            // A restored or reinstalled phone loses its key, so make one new key before giving up.
            Keychain.set("attestKey", nil); Keychain.set("attestArtifact", nil)
            return try? await prove()
        }
        running = t; defer { running = nil }
        return await t.value
    }

    private func prove() async throws -> String {
        let s = DCAppAttestService.shared
        let challenge = try await call("generateAppAttestChallenge", [:]).challenge.string
        guard let c = Data(base64Encoded: challenge.padded) else { throw URLError(.cannotParseResponse) }
        let r: JSON
        if let key = Keychain.get("attestKey"), let saved = Keychain.get("attestArtifact"), let artifact = Data(base64Encoded: saved.padded) {
            let proof = try await s.generateAssertion(key, clientDataHash: Data(SHA256.hash(data: artifact + c)))
            r = try await call("exchangeAppAttestAssertion", ["artifact": saved, "assertion": proof.base64EncodedString(), "challenge": challenge])
        } else {
            let key = try await s.generateKey()
            let proof = try await s.attestKey(key, clientDataHash: Data(SHA256.hash(data: c)))
            let a = try await call("exchangeAppAttestAttestation", ["attestationStatement": proof.base64EncodedString(), "challenge": challenge, "keyId": key])
            Keychain.set("attestKey", key); Keychain.set("attestArtifact", a.artifact.string)
            r = a.appCheckToken
        }
        guard let t = r.token.text else { throw URLError(.userAuthenticationRequired) }
        keep(t, r); return t
    }
    private func keep(_ t: String, _ r: JSON) { held = t; until = .now.addingTimeInterval(max(60, (Double(r.ttl.string.dropLast()) ?? 1800) - 300)) }
    private func call(_ method: String, _ body: [String: Any]) async throws -> JSON {
        var r = URLRequest(url: URL(string: "https://firebaseappcheck.googleapis.com/v1/projects/\(Firestore.info("FirebaseProjectID"))/apps/\(appID):\(method)")!)
        r.httpMethod = "POST"; r.httpBody = body.isEmpty ? nil : try JSONSerialization.data(withJSONObject: body)
        r.setValue("application/json", forHTTPHeaderField: "Content-Type"); r.setValue(Firestore.info("FirebaseAPIKey"), forHTTPHeaderField: "X-Goog-Api-Key")
        r.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        let (d, resp) = try await Net.quiet.data(for: r)
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return JSON(data: d)
    }
}
private extension String {
    /// Google may send either base64 alphabet, without padding.
    var padded: String { let s = replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/"); return s + String(repeating: "=", count: (4 - s.count % 4) % 4) }
}
