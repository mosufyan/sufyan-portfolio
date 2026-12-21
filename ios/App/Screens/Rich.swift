import Charts
import SwiftUI

/// Assistant text: Markdown plus the website's chart and diagram blocks.
struct RichText: View {
    let text: String
    private enum Part { case text(String), table([[String]]), code(String), chart(JSON), diagram(String) }
    private var parts: [Part] {
        var out: [Part] = [], buf: [String] = [], code: [String]?, kind = ""
        func flush() { let t = buf.joined(separator: "\n").trimmingCharacters(in: .newlines); if !t.isEmpty { out.append(.text(t)) }; buf = [] }
        for l in text.components(separatedBy: "\n") {
            if l.hasPrefix("```") {
                if let c = code {
                    let s = c.joined(separator: "\n")
                    if kind == "chart" { let j = Core.shared.call("charts", "parseAssistantChart", s); if j.exists { out.append(.chart(j)) } } else if kind == "mermaid" { out.append(.diagram(s)) } else { out.append(.code(s)) }
                    code = nil
                } else { flush(); kind = String(l.dropFirst(3)).trimmingCharacters(in: .whitespaces); code = [] }
            } else if code != nil { code!.append(l) } else if l.trimmingCharacters(in: .whitespaces).wholeMatch(of: /\|.*\|/) != nil {
                if l.contains(/[^|:\-\s]/) {
                    let row = l.trimmingCharacters(in: CharacterSet(charactersIn: "| ")).components(separatedBy: "|").map { $0.trimmingCharacters(in: .whitespaces) }
                    if buf.isEmpty, case .table(let t)? = out.last { out[out.count - 1] = .table(t + [row]) } else { flush(); out.append(.table([row])) }
                }
            } else { buf.append(l) }
        }
        flush(); return out
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(Array(parts.enumerated()), id: \.offset) { _, p in
                switch p {
                case .text(let t): lines(t)
                case .table(let t): table(t)
                case .code(let c): ScrollView(.horizontal) { Text(verbatim: c).font(.footnote.monospaced()).textSelection(.enabled).padding(14) }.scrollIndicators(.hidden).background(P.raised, in: .rect(cornerRadius: 14)).environment(\.layoutDirection, .leftToRight)
                case .chart(let c): AnswerChart(c: c)
                case .diagram(let d): ChartView(source: d).padding(.horizontal, -16)
                }
            }
        }
    }
    private func table(_ t: [[String]]) -> some View {
        ScrollView(.horizontal) {
            Grid(alignment: .leading, horizontalSpacing: 18, verticalSpacing: 10) {
                ForEach(Array(t.enumerated()), id: \.offset) { n, r in
                    GridRow { ForEach(Array(r.enumerated()), id: \.offset) { _, c in md(c).font(n == 0 ? .subheadline.bold() : .subheadline).frame(maxWidth: 200, alignment: .leading) } }
                    if n < t.count - 1 { Rectangle().fill(P.line).frame(height: 1).gridCellUnsizedAxes(.horizontal) }
                }
            }.padding(14)
        }.scrollIndicators(.hidden).background(P.raised.opacity(0.5), in: .rect(cornerRadius: 16))
    }
    private func lines(_ t: String) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            ForEach(Array(t.components(separatedBy: "\n").filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.enumerated()), id: \.offset) { _, l in
                let s = l.trimmingCharacters(in: .whitespaces)
                if s.hasPrefix("- ") || s.hasPrefix("* ") || s.hasPrefix("• ") { HStack(alignment: .firstTextBaseline, spacing: 9) { Circle().fill(P.tint).frame(width: 6, height: 6).alignmentGuide(.firstTextBaseline) { $0.height + 2 }; md(String(s.dropFirst(2))) } }
                else if let m = s.wholeMatch(of: /(\d+)[.)]\s+(.+)/) { HStack(alignment: .firstTextBaseline, spacing: 9) { Text(verbatim: m.1 + ".").font(.subheadline.bold()).foregroundStyle(P.tint).monospacedDigit(); md(String(m.2)) } }
                else if s.hasPrefix(">") { md(s.trimmingCharacters(in: CharacterSet(charactersIn: "> "))).italic().padding(.leading, 12).overlay(alignment: .leading) { Capsule().fill(P.tint).frame(width: 3) } }
                else if s.hasPrefix("#") { md(s.trimmingCharacters(in: CharacterSet(charactersIn: "# "))).font(.headline) } else { md(s) }
            }
        }.textSelection(.enabled)
    }
    private func md(_ s: String) -> Text { Text((try? AttributedString(markdown: Self.linked(s), options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(s)) }
}

extension RichText {
    /// Plain web and email addresses become links, as on the website. Existing Markdown links stay as they are.
    static func linked(_ s: String) -> String {
        guard !s.contains("](") else { return s }
        return s.replacing(/https?:\/\/[^\s<>)"\]]+[^\s<>)"\].,;!?*]|[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/) { m in "[\(m.output)](\(m.output.contains("://") ? "" : "mailto:")\(m.output))" }
    }
}
/// The website's chart colors, checked there for color-blind separation in light and dark.
func chartColor(_ i: Int) -> Color {
    let dark: [UInt32] = [0x338ced, 0xe76624, 0x00a888, 0xd28e05, 0xe24d8b, 0x0aac23, 0x9887ef, 0xeb6263], light: [UInt32] = [0x257de0, 0xf47230, 0x00b894, 0xf2a600, 0xee7fac, 0x008a17, 0x6a4ce2, 0xec4647]
    return Color(UIColor { t in UIColor(Color(hex: (t.userInterfaceStyle == .dark ? dark : light)[i % 8])) })
}

struct AnswerChart: View {
    let c: JSON
    private var items: [(Int, JSON)] { Array(c.items.array.enumerated()) }
    private func val(_ j: JSON) -> String { j.display.text ?? j.value.double.formatted(.number.precision(.fractionLength(0...1))) }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let t = c.title.text { Text(T(t)).font(.headline) }
            switch c.type.string {
            case "donut": donut
            case "columns": Columns(items: items.map { (T($0.1.label.string), $0.1.value.double) })
            case "stats":
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    ForEach(items, id: \.0) { n, i in
                        VStack(alignment: .leading, spacing: 3) { Text(verbatim: val(i)).font(.title2.bold()).minimumScaleFactor(0.7).lineLimit(1); Text(T(i.label.string)).font(.footnote).foregroundStyle(P.sub) }
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(12).padding(.leading, 4).background(P.card).overlay(alignment: .leading) { chartColor(n).frame(width: 4) }.clipShape(.rect(cornerRadius: 12)).accessibilityElement(children: .combine)
                    }
                }
            case "timeline":
                let lo = items.map { $0.1.start.double }.min() ?? 0, hi = items.map { $0.1.end.double }.max() ?? 1
                ForEach(items, id: \.0) { n, i in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack { Text(T(i.label.string)).font(.subheadline); Spacer(); Text(verbatim: i.display.string).font(.footnote).foregroundStyle(P.sub) }
                        GeometryReader { g in Capsule().fill(chartColor(n)).frame(width: max(8, g.size.width * (i.end.double - i.start.double) / max(0.1, hi - lo)), height: 10).offset(x: g.size.width * (i.start.double - lo) / max(0.1, hi - lo)) }.frame(height: 10)
                    }
                }
            default:
                let top = c.unit.string == "%" ? 100 : items.flatMap { [$0.1.value.double, $0.1.second.double] }.max() ?? 1
                let pair = c.series.array.count == 2
                if pair { HStack(spacing: 16) { ForEach(0..<2, id: \.self) { k in HStack(spacing: 6) { RoundedRectangle(cornerRadius: 3).fill(chartColor(k)).frame(width: 11, height: 11); Text(T(c.series[k].string)).font(.footnote).foregroundStyle(P.sub) } } } }
                ForEach(items, id: \.0) { n, i in
                    let unit = i.display.exists ? "" : c.unit.text.map { $0 == "%" ? "%" : " " + T($0) } ?? ""
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(T(i.label.string)); Spacer(minLength: 12)
                            (Text(verbatim: val(i) + unit).fontWeight(.semibold) + Text(verbatim: i.second.exists ? " / " + i.second.double.formatted() : "").foregroundStyle(P.sub)).monospacedDigit()
                        }.font(.subheadline)
                        bar(i.value.double / max(top, 0.001), chartColor(pair ? 0 : n))
                        if i.second.exists { bar(i.second.double / max(top, 0.001), chartColor(1)) }
                    }.accessibilityElement(children: .combine)
                }
            }
        }.padding(16).background(P.raised.opacity(0.5), in: .rect(cornerRadius: 20))
    }
    private func bar(_ k: Double, _ c: Color) -> some View {
        Capsule().fill(P.raised).frame(height: 9).overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(c).frame(width: k > 0 ? max(9, g.size.width * min(1, k)) : 0) } }
    }
    private var donut: some View {
        let total = items.reduce(0) { $0 + $1.1.value.double }
        return VStack(spacing: 14) {
            Chart(items, id: \.0) { n, i in SectorMark(angle: .value("", i.value.double), innerRadius: .ratio(0.62), angularInset: 2).cornerRadius(5).foregroundStyle(chartColor(n)) }
                .frame(height: 170).overlay { Text(total.formatted(.number.precision(.fractionLength(0...1)))).font(.title.bold()) }.accessibilityHidden(true)
            ForEach(items, id: \.0) { n, i in HStack { Circle().fill(chartColor(n)).frame(width: 10, height: 10); Text(T(i.label.string)).font(.subheadline); Spacer(); Text(verbatim: val(i)).font(.subheadline.monospacedDigit()).foregroundStyle(P.sub) }.accessibilityElement(children: .combine) }
        }
    }
}

/// Column chart with a touch readout.
struct Columns: View {
    let items: [(String, Double)]
    var height: CGFloat = 170
    @State private var pick: String?
    var body: some View {
        let hit = items.first { $0.0 == pick }
        VStack(alignment: .leading, spacing: 6) {
            Text(hit.map { "\($0.0): \($0.1.formatted())" } ?? T("Touch the chart for exact numbers")).font(.footnote.weight(hit == nil ? .regular : .semibold)).foregroundStyle(P.sub)
            Chart(items, id: \.0) { i in
                BarMark(x: .value(T("Day"), i.0), y: .value(T("Count"), i.1), width: .ratio(0.62)).cornerRadius(4).foregroundStyle(pick == nil || pick == i.0 ? chartColor(0) : P.mid)
            }.chartXSelection(value: $pick)
                .chartYAxis { AxisMarks(values: .automatic(desiredCount: 3)) { AxisGridLine().foregroundStyle(P.line); AxisValueLabel().foregroundStyle(P.sub) } }
                .chartXAxis { AxisMarks(values: items.count > 8 ? [items.first!.0, items[items.count / 2].0, items.last!.0] : items.map(\.0)) { AxisValueLabel().foregroundStyle(P.sub) } }
                .frame(height: height).dynamicTypeSize(...DynamicTypeSize.xLarge) // larger day names would run into each other; the line above repeats them in full size
        }.onChange(of: pick) { _, _ in Feel.tick() }
    }
}
