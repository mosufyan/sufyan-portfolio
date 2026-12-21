import Charts
import SwiftUI

/// The website's CV analytics: who took the CV or opened a checked page, from where, and how they were checked.
struct OwnerCv: View {
    @State private var s = OwnerStore.shared
    @State private var pick = "All"
    @State private var find = ""
    @State private var days = 14
    @State private var file: URL?
    private static let filters: [(String, (JSON) -> Bool)] = [("All", { _ in true }), ("PDF", { $0.action.string == "pdf" }), ("Code confirmed", { $0.verificationStatus.string == "otp_verified" }), ("Flagged", { $0.isVpnSuspected.bool }), ("Came back", { $0.isSubsequent.bool })]
    private var shown: [JSON] {
        let f = Self.filters.first { $0.0 == pick }?.1 ?? { _ in true }
        return s.downloads.filter { f($0) && CvFacts.matches($0, find, ["visitorName", "visitorEmail", "visitorPhone", "ipAddress", "country", "city", "isp", "formatLabel", "reason", "downloadId"]) }
    }
    var body: some View {
        let f = CvFacts(s.downloads), list = shown
        Screen("CV downloads") {
            Card("All time") {
                Row("CV downloads and checks", value: s.downloads.count.formatted()); Row("Different visits", value: f.visits.formatted())
                Row("Confirmed an email", sub: "\(f.otp) with a code", value: (f.otp + f.mx).formatted()); Row("Possible VPN", value: f.vpn.formatted())
            }
            VStack(alignment: .leading, spacing: 12) {
                H2("Day by day")
                Picker("Days", selection: $days) { ForEach([7, 14, 30], id: \.self) { Text("\($0) days").tag($0) } }.pickerStyle(.segmented).controlSize(.large)
                DayChart(days: days, downloads: s.downloads, messages: s.messages)
            }.padding(.horizontal, 20)
            meters("CV formats", f.formats, s.downloads.count)
            meters("Opened after a check", f.unlocks, s.downloads.count)
            if !f.places.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    H2("Where they are")
                    ForEach(f.places, id: \.0) { p in Button { find = find == p.0 ? "" : p.0; Feel.tick() } label: { Meter(label: p.0, value: "\(p.1)", part: Double(p.1) / Double(max(1, f.places[0].1))) }.buttonStyle(.plain).accessibilityHint("Shows only this country") }
                }.padding(.horizontal, 20)
            }
            meters("How they were checked", [("Email code", f.otp), ("Email address exists", f.mx), ("Came back", f.back), ("Phone only", f.phone)].filter { $0.1 > 0 }, s.downloads.count)
            Chips(items: Self.filters.map(\.0), selected: { $0 == pick }) { pick = $0 }.padding(.horizontal, 20)
            if list.isEmpty { Text(s.downloads.isEmpty ? "Nobody has taken the CV yet." : "Nobody matches that.").foregroundStyle(P.sub).padding(.horizontal, 20) } else {
                Card(list.count == 1 ? "1 person" : "\(list.count) records") { ForEach(list, id: \.downloadId.string) { d in
                    Row(d.visitorName.text ?? "No name", sub: [d.visitorEmail.text ?? d.visitorPhone.string, d.formatLabel.string, [d.city.string, d.country.string].filter { !$0.isEmpty }.joined(separator: ", ")].filter { !$0.isEmpty }.joined(separator: "\n"), icon: d.riskLevel.string == "high" ? "exclamationmark.triangle" : nil, value: ago(d.createdAtMs.double)) { Router.shared.ownerPath.append(.download(d.downloadId.string)) }
                } }
            }
        }.searchable(text: $find, prompt: "Name, email, place or address")
            .toolbar { Menu("Export", systemImage: "square.and.arrow.up") {
                Button("Spreadsheet", systemImage: "tablecells") { file = CvFacts.save("cv-download-analytics", "misc", "buildCsvFromDownloadLogs", list) }
                Button("Light PDF", systemImage: "sun.max") { file = CvReport.pdf(list, dark: false) }; Button("Dark PDF", systemImage: "moon") { file = CvReport.pdf(list, dark: true) }
            } }
            .sheet(isPresented: Binding { file != nil } set: { if !$0 { file = nil } }) { if let file { ShareSheet(items: [file]) } }
    }
    @ViewBuilder private func meters(_ t: String, _ l: [(String, Int)], _ n: Int) -> some View {
        if !l.isEmpty { VStack(alignment: .leading, spacing: 14) { H2(t); ForEach(l, id: \.0) { Meter(label: $0.0, value: "\($0.1)", part: Double($0.1) / Double(max(1, n))) } }.padding(.horizontal, 20) }
    }
}

/// Totals counted the way the website counts them.
struct CvFacts {
    var visits = 0, otp = 0, mx = 0, back = 0, phone = 0, vpn = 0
    var formats: [(String, Int)] = [], unlocks: [(String, Int)] = [], places: [(String, Int)] = []
    private static let opened = ["install": "Installed the website", "architecture": "Architecture", "casestudies": "Case studies", "rolefit": "Role fit check", "booking": "Book a call"]
    init(_ l: [JSON]) {
        visits = Set(l.compactMap(\.sessionId.text)).count; vpn = l.filter(\.isVpnSuspected.bool).count
        for x in l { switch x.verificationStatus.string { case "otp_verified": otp += 1; case "mx_verified": mx += 1; case "repeat_session": back += 1; default: phone += 1 } }
        formats = Self.top(l.filter { Self.opened[$0.action.string] == nil }.map { $0.formatLabel.text ?? $0.action.string.uppercased() }, 5)
        unlocks = Self.top(l.compactMap { Self.opened[$0.action.string] }, 5)
        places = Self.top(l.map { $0.country.text ?? "Unknown" }, 6, other: false)
    }
    private static func top(_ names: [String], _ n: Int, other: Bool = true) -> [(String, Int)] {
        var counts: [String: Int] = [:]
        for x in names { counts[x, default: 0] += 1 }
        let all: [(String, Int)] = counts.map { ($0.key, $0.value) }.sorted { (a: (String, Int), b: (String, Int)) -> Bool in a.1 == b.1 ? a.0 < b.0 : a.1 > b.1 }
        var out: [(String, Int)] = Array(all.prefix(n))
        let rest: Int = all.dropFirst(n).map(\.1).reduce(0, +)
        if other && rest > 0 { out.append(("Other", rest)) }
        return out
    }
    static func matches(_ j: JSON, _ q: String, _ keys: [String]) -> Bool {
        let q = q.trimmingCharacters(in: .whitespaces); return q.isEmpty || keys.contains { j[$0].string.localizedCaseInsensitiveContains(q) }
    }
    /// How many records fall on each of the last days, today included.
    static func daily(_ l: [JSON], _ days: Int) -> [(Date, Int)] {
        let c = Calendar.current, today = c.startOfDay(for: .now)
        let n = Dictionary(grouping: l) { c.startOfDay(for: Date(timeIntervalSince1970: $0.createdAtMs.double / 1000)) }.mapValues(\.count)
        return (0..<days).reversed().compactMap { c.date(byAdding: .day, value: -$0, to: today) }.map { ($0, n[$0] ?? 0) }
    }
    static func save(_ name: String, _ module: String, _ builder: String, _ l: [JSON]) -> URL? {
        let u = OwnerFiles.folder.appending(path: "\(name)-\(Date.now.formatted(.iso8601.year().month().day())).csv")
        return (try? Data(Core.shared.call(module, builder, l.map { $0.raw ?? [:] }).string.utf8).write(to: u, options: [.atomic, .completeFileProtection])).map { u }
    }
}

struct DayChart: View {
    let days: Int; let downloads: [JSON]; let messages: [JSON]
    private static let second = Color(hex: 0x8b5cf6)
    var body: some View {
        let a = CvFacts.daily(downloads, days), b = CvFacts.daily(messages, days)
        Chart {
            ForEach(a, id: \.0) { BarMark(x: .value("Day", $0.0, unit: .day), y: .value("Count", $0.1)).foregroundStyle(by: .value("Kind", "CV")).position(by: .value("Kind", "CV")).cornerRadius(3) }
            ForEach(b, id: \.0) { BarMark(x: .value("Day", $0.0, unit: .day), y: .value("Count", $0.1)).foregroundStyle(by: .value("Kind", "Messages")).position(by: .value("Kind", "Messages")).cornerRadius(3) }
        }
        .chartForegroundStyleScale(["CV": P.tint, "Messages": Self.second])
        .chartXAxis { AxisMarks(values: .stride(by: .day, count: days == 7 ? 1 : days == 14 ? 3 : 7)) { _ in AxisValueLabel(format: .dateTime.month(.abbreviated).day()) } }
        .frame(height: 200).dynamicTypeSize(...DynamicTypeSize.xLarge).accessibilityLabel("The last \(days) days: \(a.reduce(0) { $0 + $1.1 }) CV records and \(b.reduce(0) { $0 + $1.1 }) messages")
    }
}

struct OwnerDownload: View {
    let id: String
    @State private var s = OwnerStore.shared
    @State private var ask = false
    @State private var error = ""
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        if let d = s.downloads.first(where: { $0.downloadId.string == id }) {
            Screen(d.visitorName.text ?? "No name") {
                Card {
                    if let e = d.visitorEmail.text { Row(e, sub: "Tap to copy", icon: "envelope", chevron: false) { PrivateCopy.set(e); Feel.good() } }
                    if let p = d.visitorPhone.text { Row(p, icon: "phone", chevron: false) }
                    Row(d.formatLabel.text ?? d.action.string, sub: Date(timeIntervalSince1970: d.createdAtMs.double / 1000).formatted(date: .long, time: .shortened), icon: "doc")
                    Row(["otp_verified": "Confirmed with an email code", "mx_verified": "The email address exists", "repeat_session": "Came back after a check"][d.verificationStatus.string] ?? "Phone number only", icon: "checkmark.shield")
                    if let r = d.reason.text { Row("Reason", sub: r, icon: "text.quote") }
                }
                NetworkCard(row: d, email: d.visitorEmail.string, from: "CV log \(id)")
                if !error.isEmpty { Notice(error, good: false) }
                Card { Row("Delete this record", icon: "trash", chevron: false, color: P.bad) { ask = true } }
            }.navigationBarTitleDisplayMode(.inline)
                .confirmationDialog("Delete this record?", isPresented: $ask, titleVisibility: .visible) { Button("Delete", role: .destructive) { Task { do { try await s.deleteDownload(id); dismiss() } catch { self.error = error.localizedDescription } } } } message: { Text("This cannot be undone.") }
        } else { ContentUnavailableView("Record not found", systemImage: "doc", description: Text("It may have been deleted.")).frame(maxWidth: .infinity, maxHeight: .infinity).background(P.bg) }
    }
}

/// Where a visitor came from, with one-tap rules to trust or block them.
struct NetworkCard: View {
    let row: JSON; let email: String; let from: String
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var ask: (match: String, value: String)?
    var body: some View {
        let ip = ["", "Unknown"].contains(row.ipAddress.string) ? "" : row.ipAddress.string, domain = email.split(separator: "@").count == 2 ? String(email.split(separator: "@")[1]).lowercased() : ""
        let rule = Core.shared.call("gov", "evaluateAccessRules", s.rules.map { $0.raw ?? [:] }, ["email": email, "ipAddress": ip])
        if !v.note.isEmpty { Notice(v.note, good: v.good) }
        Card("Network and access") {
            Row("Place", value: [row.city.string, row.region.string, row.country.string].filter { !$0.isEmpty }.joined(separator: ", ").nonEmpty ?? "Unknown")
            if !ip.isEmpty { Row("IP address", value: ip) }
            if let i = row.isp.text { Row("Internet provider", sub: i + (row.asn.text.map { " (\($0))" } ?? "")) }
            if row.timezone.exists || row.clientTimezone.exists { Row("Time zone", sub: "Network: \(row.timezone.text ?? "unknown")\nPhone or computer: \(row.clientTimezone.text ?? "unknown")", icon: row.timezoneMismatch.bool ? "exclamationmark.triangle" : nil, color: row.timezoneMismatch.bool ? P.bad : nil) }
            if let r = row.riskReasons.text { Row("Noticed", sub: r, icon: "exclamationmark.triangle") }
            if let r = row.referrer.text { Row("Came from", sub: r) }
            if rule.blocked.bool { Row("Blocked by a rule", icon: "nosign", color: P.bad) } else if rule.allowlisted.bool { Row("Always allowed by a rule", icon: "checkmark.shield", color: P.good) }
            if !domain.isEmpty && !rule.allowlisted.bool { Row("Always allow @\(domain)", icon: "checkmark.shield", chevron: false) { add("allow", "domain", domain) } }
            if !rule.blocked.bool {
                if !email.isEmpty { Row("Block this email", icon: "nosign", chevron: false, color: P.bad) { ask = ("email", email) } }
                if !ip.isEmpty { Row("Block this IP address", icon: "nosign", chevron: false, color: P.bad) { ask = ("ip", ip) } }
            }
        }.confirmationDialog("Block \(ask?.value ?? "")?", isPresented: Binding { ask != nil } set: { if !$0 { ask = nil } }, titleVisibility: .visible) { if let a = ask { Button("Block", role: .destructive) { add("block", a.match, a.value) } } } message: { Text("They can no longer send messages, chat or take the CV. You can undo this under Email codes and access.") }
    }
    private func add(_ type: String, _ match: String, _ value: String) { v.run(type == "allow" ? "Always allowed: \(value)" : "Blocked: \(value)") { try await s.addRule(["ruleType": type, "matchType": match, "value": value, "note": (type == "allow" ? "Trusted via " : "Blocked from ") + from]) } }
}
extension String { var nonEmpty: String? { isEmpty ? nil : self } }

/// The analytics as an A4 PDF, light or dark: totals first, then every record.
struct CvReport: View {
    let dark: Bool; let facts: CvFacts?; let rows: [JSON]; let total: Int; let page: String
    private var ink: Color { dark ? .white : Color(hex: 0x0b1220) }
    private var soft: Color { Color(hex: dark ? 0xa0adc0 : 0x4d5a6c) }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack { Text("CV download analytics").font(.system(size: 20, weight: .bold)); Spacer(); Text(Date.now.formatted(date: .long, time: .omitted)).font(.system(size: 10)).foregroundStyle(soft) }
            if let f = facts {
                HStack(spacing: 24) { big("Records", total); big("Visits", f.visits); big("Confirmed emails", f.otp + f.mx); big("Possible VPN", f.vpn) }
                list("CV formats", f.formats); list("Opened after a check", f.unlocks); list("Where they are", f.places)
            }
            ForEach(Array(rows.enumerated()), id: \.offset) { _, d in
                VStack(alignment: .leading, spacing: 2) {
                    HStack { Text(d.visitorName.text ?? "No name").font(.system(size: 11, weight: .semibold)); Text(d.formatLabel.string).font(.system(size: 10)).foregroundStyle(soft); Spacer(); Text(Date(timeIntervalSince1970: d.createdAtMs.double / 1000).formatted(date: .abbreviated, time: .shortened)).font(.system(size: 9)).foregroundStyle(soft) }
                    Text([d.visitorEmail.string, [d.city.string, d.country.string].filter { !$0.isEmpty }.joined(separator: ", "), d.reason.string].filter { !$0.isEmpty }.joined(separator: "   ")).font(.system(size: 9)).foregroundStyle(soft).lineLimit(1)
                    Rectangle().fill(soft.opacity(0.3)).frame(height: 0.5)
                }
            }
            Spacer(minLength: 0)
            HStack { Text("Private. For the site owner only."); Spacer(); Text(page) }.font(.system(size: 9)).foregroundStyle(soft)
        }.padding(36).frame(width: 595, height: 842, alignment: .topLeading).foregroundStyle(ink).background(dark ? Color(hex: 0x06080d) : .white).environment(\.dynamicTypeSize, .large)
    }
    private func big(_ t: String, _ n: Int) -> some View { VStack(alignment: .leading) { Text(n.formatted()).font(.system(size: 22, weight: .bold)); Text(t).font(.system(size: 10)).foregroundStyle(soft) } }
    @ViewBuilder private func list(_ t: String, _ l: [(String, Int)]) -> some View {
        if !l.isEmpty { VStack(alignment: .leading, spacing: 4) { Text(t).font(.system(size: 13, weight: .semibold)); ForEach(l, id: \.0) { x in HStack(spacing: 8) { Text(x.0).frame(width: 170, alignment: .leading); RoundedRectangle(cornerRadius: 3).fill(Color(hex: dark ? 0x22d3ee : 0x0369a1)).frame(width: max(4, 260 * Double(x.1) / Double(max(1, l[0].1))), height: 8); Text("\(x.1)") }.font(.system(size: 10)) } }.padding(.top, 8) }
    }
    static func pdf(_ l: [JSON], dark: Bool) -> URL? {
        let per = 18, chunks = stride(from: 0, to: l.count, by: per).map { Array(l[$0..<min(l.count, $0 + per)]) }, n = chunks.count + 1
        let u = OwnerFiles.folder.appending(path: "cv-download-analytics-\(Date.now.formatted(.iso8601.year().month().day())).pdf")
        var box = CGRect(x: 0, y: 0, width: 595, height: 842)
        guard let c = CGContext(u as CFURL, mediaBox: &box, nil) else { return nil }
        for i in 0..<n {
            let r = ImageRenderer(content: CvReport(dark: dark, facts: i == 0 ? CvFacts(l) : nil, rows: i == 0 ? [] : chunks[i - 1], total: l.count, page: "\(i + 1) of \(n)")); r.proposedSize = .init(width: 595, height: 842)
            r.render { _, draw in c.beginPDFPage(nil); draw(c); c.endPDFPage() }
        }
        c.closePDF(); return u
    }
}
