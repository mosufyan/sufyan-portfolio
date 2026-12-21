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
    static func filter(_ f: String, _ op: String, _ v: Any) -> [String: Any] { ["fieldFilter": ["field": ["fieldPath": f], "op": op, "value": wrap(v)]] }
    private func run(_ collection: String, _ w: [String: Any], by f: String? = nil, limit: Int) async throws -> [JSON] {
        var q: [String: Any] = ["from": [["collectionId": collection]], "limit": limit, "where": w]
        if let f { q["orderBy"] = [["field": ["fieldPath": f], "direction": "DESCENDING"]] }
        return try await call("POST", ":runQuery", body: ["structuredQuery": q]).array.filter { $0.document.exists }.map { doc($0.document) }
    }
    /// Items the owner has not removed. The database refuses visitors any list that does not ask for exactly this.
    func kept(_ collection: String) async throws -> [JSON] { try await run(collection, Self.filter("deleted", "EQUAL", false), limit: 300) }
    /// Planned posts that are due. It needs every condition of the rule, and stops a minute early because this phone's clock may run fast.
    static func dueFilter(_ now: Date) -> [String: Any] {
        ["compositeFilter": ["op": "AND", "filters": [filter("status", "EQUAL", "scheduled"), filter("scheduledAtMs", "GREATER_THAN", 0), filter("scheduledAtMs", "LESS_THAN_OR_EQUAL", Int(now.timeIntervalSince1970 * 1000) - 60_000)]]]
    }
    /// Visitors may only read published items, so the query has to say so.
    func published(_ collection: String) async throws -> [JSON] {
        async let live = run(collection, Self.filter("status", "EQUAL", "published"), by: "createdAt", limit: 100)
        // Posts whose planned time has come show too, although their status still says "scheduled".
        async let due = try? run(collection, Self.dueFilter(.now), by: "scheduledAtMs", limit: 100)
        return Self.inOrder(try await live, due: await due ?? [])
    }
    /// Months since year 0 for a "OCTOBER 2026" label, or 0 when it cannot be read.
    static func month(_ label: String) -> Int {
        guard let m = label.lowercased().firstMatch(of: /\b([a-z]{3})[a-z]*\.?\s+(\d{4})\b/), let y = Int(m.2),
              let i = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].firstIndex(of: String(m.1)) else { return 0 }
        return y * 12 + i
    }
    private static func made(_ j: JSON) -> Double {
        let s = j.createdAt.string
        return ((try? Date(s, strategy: .iso8601.year().month().day().timeZone(separator: .omitted).time(includingFractionalSeconds: true))) ?? (try? Date(s, strategy: .iso8601)))?.timeIntervalSince1970 ?? 0
    }
    /// The website's order (`compareAnnouncementsForVisitors`): planned time, then when it was made, then the month on its label, newest first.
    static func inOrder(_ live: [JSON], due: [JSON]) -> [JSON] {
        let ids = Set(live.map(\.id.string)), late = due.filter { !ids.contains($0.id.string) }.map { JSON($0.dict.merging(["status": "published"]) { _, b in b }) }
        let ranked = (live + late).enumerated().map { (at: $0.offset, by: [$0.element.scheduledAtMs.double, made($0.element), Double(month($0.element.date.string))], item: $0.element) }
        return ranked.sorted { a, b in for (x, y) in zip(a.by, b.by) where x != y { return x > y }; return a.at < b.at }.map(\.item)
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
