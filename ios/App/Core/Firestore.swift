import Foundation

/// Minimal Firestore REST client. Public reads need only the project id; owner calls add the sign-in token.
final class Firestore {
    static let shared = Firestore()
    static func info(_ k: String) -> String { Bundle.main.object(forInfoDictionaryKey: k) as? String ?? "" }
    static var configured: Bool { !info("FirebaseProjectID").isEmpty && !info("FirebaseAPIKey").isEmpty }
    private var root: String {
        let db = Self.info("FirestoreDatabaseID")
        return "https://firestore.googleapis.com/v1/projects/\(Self.info("FirebaseProjectID"))/databases/\(db.isEmpty ? "(default)" : db)/documents"
    }

    private func call(_ method: String, _ path: String, query: [URLQueryItem] = [], body: Any? = nil) async throws -> JSON {
        guard Self.configured else { throw APIError(message: T("Live content is not connected in this build.")) }
        var c = URLComponents(string: root + path)!
        c.queryItems = query.isEmpty ? nil : query
        var r = URLRequest(url: c.url!)
        r.httpMethod = method
        r.setValue(Self.info("FirebaseAPIKey"), forHTTPHeaderField: "X-Goog-Api-Key")
        r.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        if let t = await AppCheck.shared.token() { r.setValue(t, forHTTPHeaderField: "X-Firebase-AppCheck") }
        if let body { r.httpBody = try JSONSerialization.data(withJSONObject: body); r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let t = await OwnerSession.shared.freshToken() { r.setValue("Bearer \(t)", forHTTPHeaderField: "Authorization") }
        let (d, resp) = try await Net.quiet.data(for: r)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            throw APIError(message: T(code == 403 ? "Your account is not allowed to do that." : code == 404 ? "Not found." : "Something went wrong. Try again in a moment."), status: code)
        }
        return JSON(data: d)
    }

    static func plain(_ v: Any) -> Any {
        guard let m = v as? [String: Any], let (k, x) = m.first else { return NSNull() }
        switch k {
        case "integerValue": return Int("\(x)") ?? 0
        case "nullValue": return NSNull()
        case "arrayValue": return ((x as? [String: Any])?["values"] as? [Any] ?? []).map(plain)
        case "mapValue": return ((x as? [String: Any])?["fields"] as? [String: Any] ?? [:]).mapValues(plain)
        default: return x
        }
    }
    static func wrap(_ v: Any) -> [String: Any] {
        switch v {
        case is NSNull: return ["nullValue": NSNull()]
        case let d as Date: return ["timestampValue": d.formatted(.iso8601.year().month().day().timeZone(separator: .omitted).time(includingFractionalSeconds: true))]
        case let n as NSNumber:
            if CFGetTypeID(n) == CFBooleanGetTypeID() { return ["booleanValue": n.boolValue] }
            return n.doubleValue == n.doubleValue.rounded() && abs(n.doubleValue) < 9e15 ? ["integerValue": "\(n.int64Value)"] : ["doubleValue": n.doubleValue]
        case let s as String: return ["stringValue": s]
        case let a as [Any]: return ["arrayValue": ["values": a.map(wrap)]]
        case let m as [String: Any]: return ["mapValue": ["fields": m.mapValues(wrap)]]
        default: return ["stringValue": "\(v)"]
        }
    }
    private func doc(_ j: JSON) -> JSON {
        var d = j.fields.dict.mapValues(Self.plain)
        d["id"] = d["id"] ?? j.name.string.components(separatedBy: "/").last
        return JSON(d)
    }

    func document(_ path: String) async throws -> JSON { doc(try await call("GET", "/" + path)) }
    func list(_ collection: String, orderBy: String? = nil, limit: Int = 300) async throws -> [JSON] {
        var q = [URLQueryItem(name: "pageSize", value: "\(limit)")]
        if let orderBy { q.append(URLQueryItem(name: "orderBy", value: orderBy)) }
        return try await call("GET", "/" + collection, query: q).documents.array.map(doc)
    }
    /// Visitors may only read published items, so the query has to say so.
    func published(_ collection: String) async throws -> [JSON] {
        func filter(_ f: String, _ op: String, _ v: [String: Any]) -> [String: Any] { ["fieldFilter": ["field": ["fieldPath": f], "op": op, "value": v]] }
        func run(_ w: [String: Any], by f: String) async throws -> [JSON] {
            let q: [String: Any] = ["structuredQuery": ["from": [["collectionId": collection]], "limit": 100, "where": w, "orderBy": [["field": ["fieldPath": f], "direction": "DESCENDING"]]]]
            return try await call("POST", ":runQuery", body: q).array.filter { $0.document.exists }.map { doc($0.document) }
        }
        async let live = run(filter("status", "EQUAL", ["stringValue": "published"]), by: "createdAt")
        // Posts whose planned time has come show too, although their status still says "scheduled".
        async let due = try? run(["compositeFilter": ["op": "AND", "filters": [filter("status", "EQUAL", ["stringValue": "scheduled"]), filter("scheduledAtMs", "LESS_THAN_OR_EQUAL", ["integerValue": "\(Int(Date.now.timeIntervalSince1970 * 1000))"])]]], by: "scheduledAtMs")
        return Self.inOrder(try await live, due: await due ?? [])
    }
    /// The website's order: planned posts first, latest first, then the rest by when they were made.
    static func inOrder(_ live: [JSON], due: [JSON]) -> [JSON] {
        let ids = Set(live.map(\.id.string)), late = due.filter { !ids.contains($0.id.string) }.map { JSON($0.dict.merging(["status": "published"]) { _, b in b }) }
        return (live + late).enumerated().sorted { a, b in let x = a.element.scheduledAtMs.double, y = b.element.scheduledAtMs.double; return x == y ? a.offset < b.offset : x > y }.map(\.element)
    }
    /// Writes only the named fields, so nothing else in the document changes.
    func set(_ path: String, _ fields: [String: Any]) async throws {
        _ = try await call("PATCH", "/" + path, query: fields.keys.sorted().map { URLQueryItem(name: "updateMask.fieldPaths", value: $0) }, body: ["fields": fields.mapValues(Self.wrap)])
    }
    /// A write stamped with the server's own clock, which the security rules insist on.
    /// `merge` changes only the named fields of a document that must already exist; otherwise the document is replaced.
    func commit(_ path: String, _ fields: [String: Any], times: [String], merge: Bool) async throws {
        let name = root.replacingOccurrences(of: "https://firestore.googleapis.com/v1/", with: "") + "/" + path
        var w: [String: Any] = ["update": ["name": name, "fields": fields.mapValues(Self.wrap)], "updateTransforms": times.map { ["fieldPath": $0, "setToServerValue": "REQUEST_TIME"] }]
        if merge { w["updateMask"] = ["fieldPaths": fields.keys.sorted()]; w["currentDocument"] = ["exists": true] }
        _ = try await call("POST", ":commit", body: ["writes": [w]])
    }
    func delete(_ path: String) async throws { _ = try await call("DELETE", "/" + path) }
}
