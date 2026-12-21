import SwiftUI

/// Reads the website's Mermaid charts so the app can draw them natively.
struct FlowSource {
    struct Step: Hashable { var from, to, text: String; var back: Bool }
    struct Group: Hashable { var title: String; var nodes: [String] }
    var steps: [Step] = []
    var groups: [Group] = []
    var notes: [String] = []
    var links: [Step] = []

    init(_ src: String) {
        src.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("sequence") ? sequence(src) : flow(src)
    }
    static func clean(_ s: String) -> String {
        var t = s.replacingOccurrences(of: "<br\\s*/?>", with: " ", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: " \"'[](){}|/\\"))
        t = String(t.unicodeScalars.filter { !($0.properties.isEmojiPresentation || $0.value == 0xFE0F || ($0.properties.isEmoji && $0.value > 0x2000 && $0.value != 0x2192)) })
        return t.trimmingCharacters(in: .whitespaces)
    }
    private mutating func sequence(_ src: String) {
        var names: [String: String] = [:]
        for raw in src.split(separator: "\n") {
            let l = raw.trimmingCharacters(in: .whitespaces)
            if let m = l.wholeMatch(of: /(?:create )?(?:participant|actor)\s+(\w+)(?:\s+as\s+(.+))?/) { names[String(m.1)] = Self.clean(String(m.2 ?? m.1)) }
            else if let m = l.wholeMatch(of: /Note (?:over|right of|left of) [^:]+:\s*(.+)/) { notes.append(Self.clean(String(m.1))) }
            else if let m = l.wholeMatch(of: /(\w+)\s*(-{1,2}(?:>>|>|x|\)))[+-]?\s*(\w+)\s*:\s*(.+)/) {
                steps.append(Step(from: names[String(m.1)] ?? String(m.1), to: names[String(m.3)] ?? String(m.3), text: Self.clean(String(m.4)), back: m.2.hasPrefix("--")))
            }
        }
    }
    private mutating func flow(_ src: String) {
        var label: [String: String] = [:], home: [String: Int] = [:], order: [String] = [], stack: [Int] = []
        func note(_ t: Substring) -> String? {
            let s = t.trimmingCharacters(in: .whitespaces)
            guard let m = s.prefixMatch(of: /([A-Za-z_]\w*)/) else { return nil }
            let id = String(m.1), rest = String(s[m.range.upperBound...]).replacingOccurrences(of: ":::\\w+", with: "", options: .regularExpression)
            if !rest.isEmpty, "[({>".contains(rest.first!) { label[id] = Self.clean(rest) }
            if home[id] == nil { home[id] = stack.last ?? -1; order.append(id) }
            return id
        }
        var pairs: [(String, String, String)] = []
        for raw in src.split(separator: "\n") {
            let l = raw.trimmingCharacters(in: .whitespaces)
            if l.isEmpty || l.hasPrefix("%%") || l.hasPrefix("class") || l.hasPrefix("style") || l.hasPrefix("linkStyle") || l.hasPrefix("direction") || l.hasPrefix("flowchart") || l.hasPrefix("graph") { continue }
            if let m = l.wholeMatch(of: /subgraph\s+(\w+)\s*(?:\[(.+)\])?/) { groups.append(Group(title: Self.clean(String(m.2 ?? m.1)), nodes: [])); stack.append(groups.count - 1); continue }
            if l == "end" { _ = stack.popLast(); continue }
            let arrow = /\s*(?:--\s*"?([^">|-]+)"?\s*-->|<?-{2,}>|<?-\.+->|={2,}>|-{3,})\s*(?:\|([^|]*)\|)?\s*/
            var at = l.startIndex, prev: [String] = [], via = ""
            func take(_ t: Substring) { let ids = t.split(separator: "&").compactMap(note); for a in prev { for b in ids { pairs.append((a, b, via)) } }; prev = ids }
            for m in l.matches(of: arrow) { take(l[at..<m.range.lowerBound]); via = Self.clean(String(m.2 ?? m.1 ?? "")); at = m.range.upperBound }
            take(l[at...])
        }
        for id in order where home[id]! >= 0 { groups[home[id]!].nodes.append(label[id] ?? id) }
        let loose = order.filter { home[$0] == -1 }.map { label[$0] ?? $0 }
        if !loose.isEmpty { groups.append(Group(title: groups.isEmpty ? "" : "Also connected", nodes: loose)) }
        groups.removeAll { $0.nodes.isEmpty }
        links = pairs.map { Step(from: label[$0.0] ?? $0.0, to: label[$0.1] ?? $0.1, text: $0.2, back: false) }
    }
}

let flowColors: [Color] = [Color(hex: 0x22b8d6), Color(hex: 0xf5b01f), Color(hex: 0x2bc48a), Color(hex: 0x8b72f0), Color(hex: 0xef5350), Color(hex: 0x3b82f6), Color(hex: 0xec4899)]

/// A sequence as a winding path of numbered hexagons.
struct PathFlow: View {
    let steps: [FlowSource.Step]
    @State private var shown = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    private var who: [String] { steps.reduce(into: []) { if !$0.contains($1.from) { $0.append($1.from) } } }
    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                let left = i % 2 == 0, c = flowColors[(who.firstIndex(of: s.from) ?? 0) % flowColors.count]
                HStack(spacing: 18) {
                    if !left { text(s, .trailing) }
                    ZStack { HexOutline().fill(c); Text(verbatim: "\(i + 1)").font(.headline).foregroundStyle(P.night) }.frame(width: 66, height: 78)
                        .scaleEffect(shown > i ? 1 : 0.6).opacity(shown > i ? 1 : 0.25)
                    if left { text(s, .leading) }
                }.frame(minHeight: 92)
                    .background(alignment: left ? .bottomLeading : .bottomTrailing) {
                        if i < steps.count - 1 {
                            GeometryReader { g in
                                Path { p in
                                    let a = left ? 33 : g.size.width - 33, b = left ? g.size.width - 33 : 33, y = g.size.height / 2 + 34
                                    p.move(to: CGPoint(x: a, y: y)); p.addCurve(to: CGPoint(x: b, y: y + g.size.height - 68), control1: CGPoint(x: a, y: y + 26), control2: CGPoint(x: b, y: y))
                                }.trim(to: shown > i + 1 ? 1 : 0).stroke(c, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [2, 8]))
                            }
                        }
                    }
                    .accessibilityElement(children: .combine)
            }
        }.padding(.horizontal, 20).environment(\.layoutDirection, .leftToRight)
            .task { if calm { shown = 99 } else { for i in 1...(steps.count + 1) { withAnimation(.spring(duration: 0.45)) { shown = i }; try? await Task.sleep(for: .milliseconds(140)) } } }
    }
    private func text(_ s: FlowSource.Step, _ a: HorizontalAlignment) -> some View {
        VStack(alignment: a, spacing: 2) {
            Text(T(s.text)).font(.headline)
            Text(T(s.from) + (s.from == s.to ? "" : " → " + T(s.to))).font(.subheadline).foregroundStyle(P.sub)
        }.multilineTextAlignment(a == .leading ? .leading : .trailing).frame(maxWidth: .infinity, alignment: a == .leading ? .leading : .trailing)
    }
}

/// Layers of a flowchart stacked from top to bottom.
struct LayerFlow: View {
    let groups: [FlowSource.Group]
    var links: [FlowSource.Step] = []
    @State private var open = false
    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(groups.enumerated()), id: \.offset) { i, g in
                let c = flowColors[i % flowColors.count]
                VStack(alignment: .leading, spacing: 10) {
                    if !g.title.isEmpty { HStack(spacing: 10) { RoundedRectangle(cornerRadius: 5).fill(c).frame(width: 18, height: 18); Text(T(g.title)).font(.headline) } }
                    Wrap { ForEach(g.nodes, id: \.self) { Text(T($0)).font(.subheadline).padding(.horizontal, 12).padding(.vertical, 8).background(P.raised, in: .rect(cornerRadius: 12)) } }
                }.padding(16).frame(maxWidth: .infinity, alignment: .leading).background(P.card, in: .rect(cornerRadius: 22)).overlay(RoundedRectangle(cornerRadius: 22).stroke(c.opacity(0.55), lineWidth: 1.5))
                if i < groups.count - 1 { Image(systemName: "arrow.down").font(.headline).foregroundStyle(c).frame(height: 34).accessibilityHidden(true) }
            }
            if !links.isEmpty {
                DisclosureGroup(isExpanded: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(Array(links.enumerated()), id: \.offset) { _, l in
                            let c = flowColors[(groups.firstIndex { $0.nodes.contains(l.from) } ?? 0) % flowColors.count]
                            HStack(alignment: .firstTextBaseline, spacing: 8) { Circle().fill(c).frame(width: 8, height: 8); (Text(T(l.from)) + Text(verbatim: " → ").foregroundStyle(c) + Text(T(l.to)) + Text(verbatim: l.text.isEmpty ? "" : "  " + T(l.text)).foregroundStyle(P.sub)).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading) }
                        }
                    }.padding(.top, 10)
                } label: { Text(T("How they connect")).font(.headline).frame(minHeight: 44) }.padding(.top, 14).padding(.horizontal, 4)
            }
        }.padding(.horizontal, 16)
    }
}
struct ChartView: View {
    let source: String
    var body: some View {
        let c = FlowSource(source)
        VStack(alignment: .leading, spacing: 16) {
            if c.steps.isEmpty { LayerFlow(groups: c.groups, links: c.links) } else { PathFlow(steps: c.steps) }
            ForEach(c.notes, id: \.self) { Label(T($0), systemImage: "info.circle").font(.subheadline).foregroundStyle(P.sub).padding(.horizontal, 20) }
        }
    }
}
