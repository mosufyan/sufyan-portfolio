import SwiftUI

/// The website's logo, measured from its 512-point image (public/pwa-512x512.png).
struct LogoShape: Shape {
    nonisolated static let polygons: [[(CGFloat, CGFloat)]] = [
        [(256, 71), (405, 159), (405, 341), (256, 429), (107, 341), (107, 159)],
        [(256, 102.5), (133, 175), (133, 324), (256, 397), (379, 324), (379, 175)],
        [(165.5, 176.5), (246, 226), (246, 270.5), (198, 239.5), (198, 321), (165.5, 301.5)],
        [(293, 185.5), (346, 185.5), (346, 218.5), (307, 218.5), (258.5, 260.5), (258.5, 217)],
        [(292, 247.5), (346, 247.5), (346, 302), (256, 355.5), (224, 335.5), (315, 280), (255, 280)],
    ]
    /// The part of the 512-point image that fills the given rectangle.
    var box: CGRect
    nonisolated func path(in r: CGRect) -> Path {
        let s = min(r.width / box.width, r.height / box.height), o = CGPoint(x: r.midX - box.midX * s, y: r.midY - box.midY * s)
        var q = Path()
        for p in Self.polygons { q.addLines(p.map { CGPoint(x: o.x + $0.0 * s, y: o.y + $0.1 * s) }); q.closeSubpath() }
        return q
    }
}

/// The hexagon alone, for badges and locks.
struct HexOutline: Shape {
    nonisolated func path(in r: CGRect) -> Path {
        let s = min(r.width / 320, r.height / 384), ox = r.midX - 160 * s, oy = r.midY - 192 * s
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + (x - 96) * s, y: oy + (y - 64) * s) }
        var q = Path()
        q.addLines([p(256, 78), p(404, 163.5), p(404, 348.5), p(256, 434), p(108, 348.5), p(108, 163.5)]); q.closeSubpath()
        return q
    }
}

/// The logo as the website shows it: the mark on its navy tile, cyan or amber.
struct BrandMark: View {
    var size: CGFloat = 40
    var amber = AppGroup.amber
    var body: some View {
        LogoShape(box: CGRect(x: 11, y: 10, width: 490, height: 490)).fill(Color(hex: amber ? 0xfbbf24 : 0x01ddff), style: FillStyle(eoFill: true))
            .frame(width: size, height: size).background(Color(hex: 0x01102f), in: .rect(cornerRadius: size * 0.184))
            .environment(\.layoutDirection, .leftToRight) // a logo never flips
            .accessibilityHidden(true)
    }
}

/// The mark on its own, where the system or a dark card supplies the background.
struct BrandGlyph: View {
    var size: CGFloat
    var color: Color
    var body: some View {
        LogoShape(box: CGRect(x: 107, y: 71, width: 298, height: 358)).fill(color, style: FillStyle(eoFill: true))
            .frame(width: size * 298 / 358, height: size).environment(\.layoutDirection, .leftToRight).accessibilityHidden(true)
    }
}

extension Color {
    nonisolated init(hex: UInt32, _ a: Double = 1) {
        self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255, opacity: a)
    }
    nonisolated init(css: String) {
        self.init(hex: UInt32(css.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x22d3ee)
    }
}

/// One stretch of the career trace, in months since December 2013.
struct CareerSpan: Codable, Hashable { var start: Int; var months: Int; var company: String }

enum AppGroup {
    nonisolated static let id = "group.com.mohammedsufyan.portfolio"
    nonisolated static var defaults: UserDefaults { UserDefaults(suiteName: id) ?? .standard }

    nonisolated static var career: [CareerSpan] {
        if let d = defaults.data(forKey: "career"), let s = try? JSONDecoder().decode([CareerSpan].self, from: d), !s.isEmpty { return s }
        return [(0, 13, "tcs"), (13, 20, "tcs"), (33, 12, "tcs"), (45, 4, "tcs"), (49, 20, "tcs"), (69, 34, "hcl"), (103, 17, "hcl"), (120, 10, "hcl"), (130, 22, "hcl"), (152, 4, "cisco")]
            .map { CareerSpan(start: $0.0, months: $0.1, company: $0.2) }
    }
    nonisolated static var careerLabel: String { defaults.string(forKey: "careerLabel") ?? "12 years, 11 months" }
    nonisolated static var waiting: Int { get { defaults.integer(forKey: "waiting") } set { defaults.set(newValue, forKey: "waiting") } }
    nonisolated static var amber: Bool { defaults.bool(forKey: "amber") }
}

/// Small trace of the ten roles, shared by Home's preview surfaces and the widgets.
struct MiniTrace: View {
    var spans: [CareerSpan] = AppGroup.career
    var tint: Color
    var mid: Color
    var past: Color
    var body: some View {
        GeometryReader { g in
            let total = CGFloat(max(1, spans.map { $0.start + $0.months }.max() ?? 1))
            let step = g.size.height / CGFloat(max(1, spans.count))
            ForEach(Array(spans.enumerated()), id: \.offset) { i, s in
                Capsule()
                    .fill(s.company == "cisco" ? tint : s.company == "hcl" ? mid : past)
                    .frame(width: max(5, CGFloat(s.months) / total * g.size.width - 2), height: max(4, min(8, step * 0.62)))
                    .offset(x: min(g.size.width - 5, CGFloat(s.start) / total * g.size.width), y: CGFloat(i) * step)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityHidden(true)
    }
}
