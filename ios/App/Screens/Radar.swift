import SwiftUI

/// One side of a radar: what it is called, how much it holds and its color.
struct RadarAxis: Identifiable {
    let id, label, short, about: String
    let count: Int
    let note: String
    let dark, light: UInt32
    /// The website keeps every side's own color, and turns only its blue ones amber with the amber accent.
    var follows = false
    var color: Color { follows && Prefs.shared.amber ? P.tint : Color(UIColor { UIColor(Color(hex: $0.userInterfaceStyle == .dark ? dark : light)) }) }
}

/// The website's five-sided radar. Tap a point, or drag around the dial, to choose a side.
struct RadarChart: View {
    let axes: [RadarAxis]
    let total: Int
    var unit: String?
    /// The website never lets a small side shrink to nothing: counts fill the rest above this floor.
    let floor: Double
    @Binding var pick: String
    @State private var grown = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        GeometryReader { g in
            let c = CGPoint(x: g.size.width / 2, y: g.size.height / 2 + 16), r = min(g.size.width / 2 - 78, g.size.height / 2 - 34)
            ZStack {
                ForEach([0.25, 0.5, 0.75, 1.0], id: \.self) { k in Circle().stroke(P.line, style: .init(lineWidth: 1, dash: k == 1 ? [] : [4, 4])).frame(width: r * 2 * k, height: r * 2 * k).position(c) }
                Path { p in for i in axes.indices { p.move(to: c); p.addLine(to: at(i, 1, c, r)) } }.stroke(P.line)
                if let i = axes.firstIndex(where: { $0.id == pick }) { Path { p in p.move(to: c); p.addLine(to: at(i, 1, c, r)) }.stroke(axes[i].color.opacity(0.7), style: .init(lineWidth: 2.5, lineCap: .round)) }
                Web(values: axes.map(reach), grown: grown).fill(P.tint.opacity(0.17)).frame(width: r * 2, height: r * 2).position(c)
                Web(values: axes.map(reach), grown: grown).stroke(P.tint, style: .init(lineWidth: 2.4, lineJoin: .round)).frame(width: r * 2, height: r * 2).position(c)
                Circle().fill(P.soft).overlay(Circle().strokeBorder(P.tint.opacity(0.5), lineWidth: 1.5)).overlay { VStack(spacing: -1) { Text(verbatim: "\(total)x").font(.headline.weight(.heavy)); if let unit { Text(T(unit)).font(.caption2) } }.foregroundStyle(P.tint).minimumScaleFactor(0.6).lineLimit(1).padding(4) }.frame(width: 56, height: 56).position(c).accessibilityHidden(true)
                ForEach(Array(axes.enumerated()), id: \.element.id) { i, a in
                    let on = a.id == pick, n = at(i, reach(a) * grown, c, r), l = at(i, 1 + 42 / r, c, r)
                    Circle().fill(a.color).overlay(Circle().strokeBorder(P.card, lineWidth: 2)).frame(width: on ? 18 : 13, height: on ? 18 : 13)
                        .background { if on { Circle().stroke(a.color.opacity(0.6), lineWidth: 2).frame(width: 28, height: 28) } }.position(n).accessibilityHidden(true)
                    Button { choose(a.id) } label: {
                        VStack(spacing: 1) { Text(T(a.short)).font(.footnote.weight(on ? .heavy : .semibold)).foregroundStyle(on ? P.ink : P.sub); Text(verbatim: a.note).font(.caption.monospacedDigit()).foregroundStyle(P.tint) }
                            .multilineTextAlignment(.center).lineLimit(1).minimumScaleFactor(0.7).frame(width: 104, height: 44).contentShape(.rect)
                    }.buttonStyle(.plain).position(x: min(g.size.width - 52, max(52, l.x)), y: l.y)
                        .accessibilityLabel(T(a.label)).accessibilityValue(a.note).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .contentShape(.circle)
            .gesture(SpatialTapGesture().onEnded { choose(near($0.location, c)) })
            .simultaneousGesture(LongPressGesture(minimumDuration: 0.18).sequenced(before: DragGesture(minimumDistance: 0)).onChanged { v in if case .second(true, let d?) = v { choose(near(d.location, c)) } })
        }
        .frame(height: 320).dynamicTypeSize(...DynamicTypeSize.xxLarge).environment(\.layoutDirection, .leftToRight)
        .onAppear { if calm { grown = 1 } else { withAnimation(.spring(duration: 0.8, bounce: 0.25)) { grown = 1 } } }
    }
    private func reach(_ a: RadarAxis) -> Double { floor + Double(a.count) / Double(max(1, axes.map(\.count).max() ?? 1)) * (1 - floor) }
    private func angle(_ i: Int) -> Double { -.pi / 2 + Double(i) * 2 * .pi / Double(axes.count) }
    private func at(_ i: Int, _ k: Double, _ c: CGPoint, _ r: CGFloat) -> CGPoint { CGPoint(x: c.x + cos(angle(i)) * k * r, y: c.y + sin(angle(i)) * k * r) }
    private func near(_ p: CGPoint, _ c: CGPoint) -> String {
        let a = atan2(p.y - c.y, p.x - c.x)
        return axes.indices.min { abs(remainder(angle($0) - a, 2 * .pi)) < abs(remainder(angle($1) - a, 2 * .pi)) }.map { axes[$0].id } ?? pick
    }
    private func choose(_ id: String) { if id != pick { Feel.tick(); withAnimation(.snappy(duration: 0.3)) { pick = id } } }
    private struct Web: Shape {
        let values: [Double]; var grown: Double
        var animatableData: Double { get { grown } set { grown = newValue } }
        nonisolated func path(in r: CGRect) -> Path {
            var p = Path()
            for (i, v) in values.enumerated() {
                let a = -Double.pi / 2 + Double(i) * 2 * .pi / Double(values.count), q = CGPoint(x: r.midX + cos(a) * v * grown * r.width / 2, y: r.midY + sin(a) * v * grown * r.width / 2)
                i == 0 ? p.move(to: q) : p.addLine(to: q)
            }
            p.closeSubpath(); return p
        }
    }
}

/// Title, count and description of the chosen side.
private struct RadarHead: View {
    let a: RadarAxis
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RoundedRectangle(cornerRadius: 4).fill(a.color).frame(width: 6)
            VStack(alignment: .leading, spacing: 5) { Text(T(a.label)).font(.title2.bold()).accessibilityAddTraits(.isHeader); Text(T(a.about)).font(.subheadline).foregroundStyle(P.sub) }
        }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20)
    }
}

/// Certificates by cloud provider.
struct CloudRadar: View {
    let showAll: (String) -> Void
    @State private var pick = "aws"
    static let sides: [(id: String, label: String, short: String, about: String, dark: UInt32, light: UInt32, find: String)] = [
        ("aws", "Amazon Web Services", "AWS", "DevOps Engineer Professional, Solutions Architect Associate, Cloud Practitioner & GenAI.", 0xf59e0b, 0xd97706, "Amazon"),
        ("azure", "Microsoft Azure", "Azure", "DevOps Engineer Expert (AZ-400), Architect Solutions, Administrator & Data Fundamentals.", 0x38bdf8, 0x0284c7, "Microsoft"),
        ("gcp", "Google Cloud", "GCP", "Associate Cloud Engineer & Generative AI Leader across GCP security & compute.", 0x34d399, 0x059669, "Google"),
        ("databricks", "Databricks", "Databricks", "Generative AI Fundamentals & Building AI Agents on Lakehouse architecture.", 0xfb7185, 0xe11d48, "Databricks"),
        ("ai-academy", "AI & SecOps Academies", "Applied AI", "Applied GenAI, Agentic Systems, Prompt Engineering & Python Data Science credentials.", 0xa78bfa, 0x7c3aed, "")]
    static func side(_ c: Cert) -> String { c.issuer.contains("Amazon Web Services") ? "aws" : c.issuer == "Microsoft" ? "azure" : c.issuer == "Google" ? "gcp" : c.issuer == "Databricks" ? "databricks" : "ai-academy" }
    var body: some View {
        let all = Site.shared.certs, by = Dictionary(grouping: all, by: Self.side)
        let axes = Self.sides.map { s in RadarAxis(id: s.id, label: s.label, short: s.short, about: s.about, count: by[s.id]?.count ?? 0, note: "\(by[s.id]?.count ?? 0) " + T("certs"), dark: s.dark, light: s.light) }
        VStack(alignment: .leading, spacing: 20) {
            RadarChart(axes: axes, total: all.count, floor: 0.42, pick: $pick).padding(.horizontal, 8).padding(.vertical, 10).background(P.card, in: .rect(cornerRadius: 30)).overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(P.line)).padding(.horizontal, 16)
            if let a = axes.first(where: { $0.id == pick }) { RadarHead(a: a) }
            Card { ForEach(by[pick] ?? []) { c in Row(c.title, sub: T(c.issuer) + ", " + niceMonth(c.issueDate), icon: "checkmark.seal") { Router.shared.push(.cert(c.id)) } } }
            if let s = Self.sides.first(where: { $0.id == pick }), !s.find.isEmpty { BigButton("Show in the list", icon: "list.bullet", soft: true) { showAll(s.find) }.padding(.horizontal, 16) }
        }
    }
}

/// Awards and recommendations together, by what they praise.
struct ImpactRadar: View {
    let showOrg: (String) -> Void
    @State private var pick = "platform-security"
    @State private var quotes = false
    private static let sides: [(id: String, label: String, short: String, about: String, dark: UInt32, light: UInt32)] = [
        ("platform-security", "Platform & Security Delivery", "Platform", "Executive recognition for launching Cisco STO Project Atlas, vulnerability orchestration & JupiterOne graph analytics.", 0x22d3ee, 0x0284c7),
        ("architecture-ai", "Architecture & Technical Innovation", "Architecture", "HCL Technical Excellence, Shining Star & Achievers League honors for resilient microservices and compliance pipelines.", 0x38bdf8, 0x0369a1),
        ("knowledge-mentorship", "Knowledge & Team Mentorship", "Mentorship", "4× ERS Knowledge Champion streak backed by direct-report and cross-team mentoring testimonials.", 0xa78bfa, 0x7c3aed),
        ("execution-impact", "Execution & Collaboration", "Execution", "Cisco Play to Win Together, Champion awards, and Spark recognition for rapid delivery under pressure.", 0xf59e0b, 0xd97706),
        ("tenure-consistency", "Sustained Tenure & Reliability", "Consistency", "5+ years Tata Consultancy Services Service Commitment, On-the-Spot distinction & Apple/TCS peer praise.", 0x34d399, 0x059669)]
    @State private var groups: [String: (awards: [Award], recs: [Rec])] = [:]
    private static func group() -> [String: (awards: [Award], recs: [Rec])] {
        func raw<V: Encodable>(_ v: V) -> Any { (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(v))) ?? [] }
        let g = Core.shared.call("pillars", "groupRecognitionByPillar", raw(Site.shared.awards), raw(Site.shared.recs))
        return Dictionary(uniqueKeysWithValues: sides.map { ($0.id, (g[$0.id].awards.decode([Award].self) ?? [], g[$0.id].recommendations.decode([Rec].self) ?? [])) })
    }
    var body: some View {
        let site = Site.shared
        let axes = Self.sides.map { s in
            let a = groups[s.id]?.awards.count ?? 0, q = groups[s.id]?.recs.count ?? 0
            return RadarAxis(id: s.id, label: s.label, short: s.short, about: s.about, count: a + q, note: "\(a) + \(q)", dark: s.dark, light: s.light, follows: [0x22d3ee, 0x38bdf8].contains(s.dark))
        }
        VStack(alignment: .leading, spacing: 20) {
            if !groups.isEmpty {
                VStack(spacing: 4) {
                    RadarChart(axes: axes, total: site.awards.count + site.recs.count, unit: "proofs", floor: 0.44, pick: $pick)
                    Text(T("Awards + recommendations")).font(.footnote).foregroundStyle(P.sub)
                }.padding(.horizontal, 8).padding(.vertical, 14).background(P.card, in: .rect(cornerRadius: 30)).overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(P.line)).padding(.horizontal, 16)
            }
            if let a = axes.first(where: { $0.id == pick }) { RadarHead(a: a) }
            let now = groups[pick]
            Picker(T("Show"), selection: $quotes) { Text(T("Awards") + " \(now?.awards.count ?? 0)").tag(false); Text(T("Recommendations") + " \(now?.recs.count ?? 0)").tag(true) }.pickerStyle(.segmented).controlSize(.large).padding(.horizontal, 16)
            if quotes {
                ForEach(now?.recs ?? []) { r in
                    VStack(alignment: .leading, spacing: 12) {
                        Text("“" + T(r.quote) + "”").lineLimit(6)
                        HStack(spacing: 12) { Initials(name: r.author); VStack(alignment: .leading, spacing: 1) { Text(verbatim: r.author).font(.headline); Text(T(r.relationship)).font(.footnote).foregroundStyle(P.sub) } }
                    }.padding(18).frame(maxWidth: .infinity, alignment: .leading).background(P.card, in: .rect(cornerRadius: 26)).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(P.line)).padding(.horizontal, 16).accessibilityElement(children: .combine)
                }
                BigButton("All recommendations", icon: "quote.bubble", soft: true) { Router.shared.push(.recs) }.padding(.horizontal, 16)
            } else {
                Card { ForEach(now?.awards ?? []) { w in Row(w.title, sub: T(w.organization) + "\n" + niceMonth(w.date), icon: "rosette") { Router.shared.push(.award(w.id)) } } }
            }
            Card("By organization") {
                ForEach([("Cisco", "Cisco"), ("HCLTech", "HCL"), ("TCS", "Tata")], id: \.0) { name, key in
                    let n = site.awards.filter { $0.organization.contains(key) }.count
                    if n > 0 { Row(name, value: "\(n)") { showOrg(name) } }
                }
            }
        }.task { groups = Self.group() }
    }
}
