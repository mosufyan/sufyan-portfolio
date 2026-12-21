import Foundation

/// Read-only view over decoded JSON, for server replies and game snapshots.
@dynamicMemberLookup
nonisolated struct JSON: @unchecked Sendable, Equatable {
    let raw: Any?
    init(_ raw: Any?) { self.raw = raw is NSNull ? nil : raw }
    init(text: String) { self.init(try? JSONSerialization.jsonObject(with: Data(text.utf8), options: .fragmentsAllowed)) }
    init(data: Data) { self.init(try? JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)) }

    subscript(dynamicMember k: String) -> JSON { self[k] }
    subscript(_ k: String) -> JSON { JSON((raw as? [String: Any])?[k]) }
    subscript(_ i: Int) -> JSON { let a = raw as? [Any]; return JSON(a.flatMap { $0.indices.contains(i) ? $0[i] : nil }) }

    var exists: Bool { raw != nil }
    var string: String { raw as? String ?? (raw as? NSNumber)?.stringValue ?? "" }
    var text: String? { (raw as? String).flatMap { $0.isEmpty ? nil : $0 } }
    var double: Double { (raw as? NSNumber)?.doubleValue ?? Double(raw as? String ?? "") ?? 0 }
    var cg: CGFloat { CGFloat(double) }
    var int: Int { let d = double; return d.isFinite ? Int(max(-9e15, min(9e15, d))) : 0 }
    var bool: Bool { (raw as? NSNumber)?.boolValue ?? false }
    var array: [JSON] { (raw as? [Any])?.map { JSON($0) } ?? [] }
    var strings: [String] { raw as? [String] ?? [] }
    var dict: [String: Any] { raw as? [String: Any] ?? [:] }
    var keys: [String] { dict.keys.sorted() }

    var encoded: String {
        guard let raw, let d = try? JSONSerialization.data(withJSONObject: raw, options: [.fragmentsAllowed]) else { return "null" }
        return String(decoding: d, as: UTF8.self)
    }
    func decode<T: Decodable>(_ t: T.Type) -> T? { try? JSONDecoder().decode(t, from: Data(encoded.utf8)) }
    static func == (a: JSON, b: JSON) -> Bool {
        switch (a.raw, b.raw) {
        case (nil, nil): true
        case let (x as NSObject, y as NSObject): x.isEqual(y)
        default: a.encoded == b.encoded
        }
    }
}
