import SwiftUI

/// Drawing helpers shared by the game boards.
enum Art {
    static func rnd(_ i: Int) -> Double { let x = sin(Double(i) * 127.1 + 311.7) * 43758.5453; return x - x.rounded(.down) }
    static func poly(_ p: [CGPoint]) -> Path { var q = Path(); q.addLines(p); q.closeSubpath(); return q }
    static func hex(_ c: CGPoint, _ r: CGFloat) -> [CGPoint] { (0..<6).map { let a = CGFloat($0) * .pi / 3 - .pi / 2; return CGPoint(x: c.x + cos(a) * r, y: c.y + sin(a) * r) } }
    static func shade(_ c: Color, _ by: Double) -> Color { by > 0 ? c.mix(with: .white, by: by) : c.mix(with: .black, by: -by) }

    /// The player's faceted hexagon, with eyes.
    static func gem(_ c: GraphicsContext, _ p: CGPoint, _ r: CGFloat, _ color: Color, happy: Bool = false, squash: CGFloat = 1, blink: Bool = false) {
        var g = c; g.translateBy(x: p.x, y: p.y); g.scaleBy(x: 1 + (1 - squash) * 0.35, y: squash)
        let o = hex(.zero, r), i = hex(.zero, r * 0.6), tone = [0.5, 0.05, -0.35, -0.5, -0.25, 0.65]
        for k in 0..<6 { g.fill(poly([o[k], o[(k + 1) % 6], i[(k + 1) % 6], i[k]]), with: .color(shade(color, tone[k]))) }
        g.fill(poly(i), with: .linearGradient(Gradient(colors: [shade(color, 0.28), color]), startPoint: CGPoint(x: -r, y: -r), endPoint: CGPoint(x: r, y: r)))
        g.stroke(poly(o), with: .color(shade(color, 0.55)), style: .init(lineWidth: max(1, r * 0.035), lineJoin: .round))
        let w = r * 0.15, h = blink ? r * 0.05 : r * 0.3
        for x in [-1.0, 1.0] { g.fill(Path(roundedRect: CGRect(x: x * r * 0.23 - w / 2, y: -r * 0.06 - h / 2, width: w, height: h), cornerRadius: w / 2), with: .color(P.night)) }
        if happy { var m = Path(); m.addArc(center: CGPoint(x: 0, y: r * 0.16), radius: r * 0.17, startAngle: .degrees(15), endAngle: .degrees(165), clockwise: false); g.stroke(m, with: .color(P.night), style: .init(lineWidth: r * 0.065, lineCap: .round)) }
    }
    static func cube(_ c: GraphicsContext, _ p: CGPoint, _ w: CGFloat, _ color: Color, tall: CGFloat = 0.62) {
        let h = w * 0.28, d = w * tall * 0.75, x = w / 2
        c.fill(Path(ellipseIn: CGRect(x: p.x - w * 0.6, y: p.y + d * 0.62, width: w * 1.2, height: w * 0.36)), with: .color(.black.opacity(0.35)))
        c.fill(poly([.init(x: p.x - x, y: p.y - d / 2), .init(x: p.x, y: p.y - d / 2 + h), .init(x: p.x, y: p.y + d / 2 + h), .init(x: p.x - x, y: p.y + d / 2)]), with: .color(color))
        c.fill(poly([.init(x: p.x + x, y: p.y - d / 2), .init(x: p.x, y: p.y - d / 2 + h), .init(x: p.x, y: p.y + d / 2 + h), .init(x: p.x + x, y: p.y + d / 2)]), with: .color(shade(color, -0.42)))
        c.fill(poly([.init(x: p.x, y: p.y - d / 2 - h), .init(x: p.x + x, y: p.y - d / 2), .init(x: p.x, y: p.y - d / 2 + h), .init(x: p.x - x, y: p.y - d / 2)]), with: .color(shade(color, 0.55)))
    }
    static func block(_ c: GraphicsContext, _ r: CGRect, _ color: Color) {
        let q = r.insetBy(dx: 1, dy: 1), k = r.width * 0.2
        c.fill(Path(roundedRect: q, cornerRadius: k), with: .color(shade(color, -0.4)))
        c.fill(Path(roundedRect: CGRect(x: q.minX, y: q.minY, width: q.width, height: q.height * 0.88), cornerRadius: k), with: .linearGradient(Gradient(colors: [shade(color, 0.22), color]), startPoint: q.origin, endPoint: CGPoint(x: q.minX, y: q.maxY)))
        c.fill(Path(roundedRect: CGRect(x: q.minX + q.width * 0.16, y: q.minY + q.height * 0.12, width: q.width * 0.68, height: q.height * 0.2), cornerRadius: q.height * 0.1), with: .color(.white.opacity(0.5)))
    }
    static func glow(_ c: GraphicsContext, _ p: CGPoint, _ r: CGFloat, _ color: Color, _ a: Double = 0.7) {
        c.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)), with: .radialGradient(Gradient(colors: [color.opacity(a), color.opacity(0)]), center: p, startRadius: 0, endRadius: r))
    }
    static func city(_ c: GraphicsContext, _ z: CGSize, base: CGFloat, shift: CGFloat = 0) {
        c.fill(Path(ellipseIn: CGRect(x: z.width * 0.08, y: base - z.height * 0.28, width: z.width * 0.84, height: z.height * 0.42)), with: .radialGradient(Gradient(colors: [Color(hex: 0x22d3ee, 0.42), .clear]), center: CGPoint(x: z.width / 2, y: base), startRadius: 0, endRadius: z.width * 0.42))
        let n = 11, w = z.width / CGFloat(n - 2)
        for i in 0..<n {
            let x = CGFloat(i) * w - w / 2 - shift, edge = abs(CGFloat(i) - 5) / 5, h = z.height * (0.1 + 0.2 * edge + 0.09 * rnd(i + 4))
            let r = CGRect(x: x, y: base - h, width: w * 0.94, height: h)
            c.fill(Path(r), with: .linearGradient(Gradient(colors: [Color(hex: 0x0d3448), Color(hex: 0x061726)]), startPoint: r.origin, endPoint: CGPoint(x: x, y: base)))
            var y = r.minY + 9, k = i * 40
            while y < base - 10 {
                for q in 0..<2 { if rnd(k) > 0.28 { c.fill(Path(roundedRect: CGRect(x: x + 5 + CGFloat(q) * w * 0.44, y: y, width: w * 0.28, height: 2.6), cornerRadius: 1), with: .color(rnd(k + 7) > 0.8 ? Color(hex: 0xfbbf24, 0.8) : Color(hex: 0x22d3ee, 0.6))) }; k += 1 }
                y += 12
            }
        }
    }
    static func wall(_ c: GraphicsContext, _ r: CGRect, t: Double) {
        let rows = 4, h = r.height / CGFloat(rows), w = r.width / 3
        c.fill(Path(ellipseIn: CGRect(x: r.minX - w * 0.2, y: r.maxY - h * 0.35, width: r.width * 1.25, height: h * 0.9)), with: .color(.black.opacity(0.4)))
        for (k, x) in [0.22, 0.5, 0.78].enumerated() {
            let f = 1 + 0.16 * sin(t * 9 + Double(k) * 2), bx = r.minX + r.width * x, hh = r.height * 0.52 * f
            for (s, col) in [(1.0, 0xf97316 as UInt32), (0.72, 0xfbbf24), (0.4, 0xfff3c4)] {
                var p = Path(); let a = w * 0.42 * s; p.move(to: .init(x: bx - a, y: r.minY)); p.addQuadCurve(to: .init(x: bx + sin(t * 7 + x * 9) * 3, y: r.minY - hh * s), control: .init(x: bx - a * 1.1, y: r.minY - hh * s * 0.5)); p.addQuadCurve(to: .init(x: bx + a, y: r.minY), control: .init(x: bx + a * 1.1, y: r.minY - hh * s * 0.5)); c.fill(p, with: .color(Color(hex: col)))
            }
        }
        for i in 0..<rows {
            var x = r.minX - (i % 2 == 1 ? w / 2 : 0), k = i
            while x < r.maxX - 0.5 { let a = max(x, r.minX), b = min(x + w, r.maxX); c.fill(Path(CGRect(x: a + 0.8, y: r.minY + CGFloat(i) * h + 0.8, width: max(0, b - a - 1.6), height: h - 1.6)), with: .color(Color(hex: [0xea580c, 0xf97316, 0xfb923c][k % 3]))); x += w; k += 1 }
        }
        c.fill(poly([.init(x: r.minX, y: r.minY), .init(x: r.minX - w * 0.12, y: r.minY - h * 0.28), .init(x: r.maxX + w * 0.12, y: r.minY - h * 0.28), .init(x: r.maxX, y: r.minY)]), with: .color(Color(hex: 0xfdba74)))
    }
    static func drone(_ c: GraphicsContext, _ p: CGPoint, _ w: CGFloat, t: Double) {
        for s in [-1.0, 1.0] {
            var a = Path(); a.move(to: .init(x: p.x + s * w * 0.18, y: p.y - w * 0.08)); a.addLine(to: .init(x: p.x + s * w * 0.4, y: p.y - w * 0.24)); c.stroke(a, with: .color(Color(hex: 0xe2e8f0)), style: .init(lineWidth: w * 0.05, lineCap: .round))
            let q = w * 0.4 * (0.75 + 0.25 * abs(sin(t * 40))); c.fill(Path(ellipseIn: CGRect(x: p.x + s * w * 0.4 - q / 2, y: p.y - w * 0.28, width: q, height: w * 0.07)), with: .color(.white.opacity(0.55)))
        }
        c.fill(Path(roundedRect: CGRect(x: p.x - w * 0.27, y: p.y - w * 0.15, width: w * 0.54, height: w * 0.32), cornerRadius: w * 0.14), with: .linearGradient(Gradient(colors: [Color(hex: 0xff5a6a), Color(hex: 0xbe123c)]), startPoint: .init(x: p.x, y: p.y - w * 0.15), endPoint: .init(x: p.x, y: p.y + w * 0.17)))
        glow(c, p, w * 0.22, .white, 0.5); c.fill(Path(ellipseIn: CGRect(x: p.x - w * 0.1, y: p.y - w * 0.1, width: w * 0.2, height: w * 0.2)), with: .color(.white)); c.fill(Path(ellipseIn: CGRect(x: p.x - w * 0.045, y: p.y - w * 0.045, width: w * 0.09, height: w * 0.09)), with: .color(P.night))
    }
    static func stars(_ c: GraphicsContext, _ z: CGSize, _ t: Double) { for i in 0..<70 { let y = (rnd(i) * z.height + t * (6 + 14 * rnd(i + 99))).truncatingRemainder(dividingBy: z.height), r = 0.6 + rnd(i + 50) * 1.3; c.fill(Path(ellipseIn: CGRect(x: rnd(i + 200) * z.width, y: y, width: r * 2, height: r * 2)), with: .color(.white.opacity(0.25 + 0.6 * rnd(i + 20)))) } }
}

/// Cover picture for a game, large or as a list tile.
struct GameArt: View {
    let id: String
    var small = false
    var body: some View {
        let w = GameInfo.worlds[id] ?? World(top: 0x06080d, bottom: 0x10202b, glow: 0x22d3ee, icon: "gamecontroller.fill"), g = Color(hex: w.glow)
        ZStack {
            LinearGradient(colors: [Color(hex: w.top), Color(hex: w.bottom)], startPoint: .top, endPoint: .bottom)
            Canvas { c, z in draw(c, z, g) }
        }.accessibilityHidden(true)
    }
    private func draw(_ c: GraphicsContext, _ z: CGSize, _ g: Color) {
        let m = CGPoint(x: z.width / 2, y: z.height / 2), u = min(z.width, z.height)
        Art.glow(c, m, u * 0.75, g, 0.4)
        switch id {
        case "packet-runner":
            if small { Art.gem(c, .init(x: m.x, y: m.y), u * 0.34, g) } else {
                Art.city(c, z, base: z.height * 0.66)
                c.fill(Path(CGRect(x: 0, y: z.height * 0.66, width: z.width, height: z.height * 0.34)), with: .color(Color(hex: 0x061726)))
                for i in 0..<7 { var p = Path(); p.move(to: .init(x: m.x + CGFloat(i - 3) * 16, y: z.height * 0.66)); p.addLine(to: .init(x: m.x + CGFloat(i - 3) * z.width * 0.32, y: z.height)); c.stroke(p, with: .color(g.opacity(0.45)), lineWidth: 1.5) }
                Art.wall(c, CGRect(x: z.width * 0.6, y: z.height * 0.5, width: u * 0.52, height: u * 0.34), t: 0.4); Art.gem(c, .init(x: z.width * 0.34, y: z.height * 0.55), u * 0.25, g); Art.drone(c, .init(x: z.width * 0.83, y: z.height * 0.2), u * 0.3, t: 0.02)
            }
        case "firewall-defender":
            Art.stars(c, z, 0); pill(c, .init(x: m.x - u * 0.16, y: m.y - u * 0.2), u * 0.42, Color(hex: 0xe11d48)); pill(c, .init(x: m.x + u * 0.2, y: m.y - u * 0.02), u * 0.36, Color(hex: 0x2bc48a)); Art.cube(c, .init(x: m.x, y: m.y + u * 0.26), u * 0.34, Color(hex: 0x22b8d6))
        case "container-tetris":
            let s = u * 0.2; for (x, y, k) in [(-1, 1, 0), (0, 1, 0), (1, 1, 2), (-1, 0, 1), (0, 0, 2), (0, -1, 2), (1, 0, 4)] { Art.block(c, CGRect(x: m.x + CGFloat(x) * s - s / 2, y: m.y + CGFloat(y) * s - s / 2, width: s, height: s), [Color(hex: 0x22b8d6), Color(hex: 0x8b72f0), Color(hex: 0x2bc48a), Color(hex: 0xf5b01f), Color(hex: 0xef5350)][k]) }
        case "pipeline-snake":
            var p = Path(); p.move(to: .init(x: m.x - u * 0.28, y: m.y + u * 0.26)); for q in [(-0.28, 0.0), (0.06, 0.0), (0.06, -0.24), (0.27, -0.24)] { p.addLine(to: .init(x: m.x + u * q.0, y: m.y + u * q.1)) }
            c.stroke(p, with: .color(Color(hex: 0x0e7490)), style: .init(lineWidth: u * 0.2, lineCap: .round, lineJoin: .round)); c.stroke(p, with: .color(Color(hex: 0x22d3ee)), style: .init(lineWidth: u * 0.14, lineCap: .round, lineJoin: .round)); eyes(c, .init(x: m.x + u * 0.27, y: m.y - u * 0.24), u * 0.1)
        case "scale-it": Art.cube(c, .init(x: m.x, y: m.y - u * 0.2), u * 0.32, Color(hex: 0x8b72f0)); Art.cube(c, .init(x: m.x - u * 0.2, y: m.y + u * 0.18), u * 0.32, Color(hex: 0x2bc48a)); Art.cube(c, .init(x: m.x + u * 0.2, y: m.y + u * 0.18), u * 0.32, Color(hex: 0xf5b01f))
        case "techle":
            let s = u * 0.27; for (i, ch) in ["T", "E", "C", "H"].enumerated() { let r = CGRect(x: m.x + (i % 2 == 0 ? -s - 1 : 1), y: m.y + (i < 2 ? -s - 1 : 1), width: s, height: s); Art.block(c, r, [Color(hex: 0x2bb673), Color(hex: 0xe0a11b), Color(hex: 0x52617a), Color(hex: 0x2bb673)][i]); c.draw(Text(verbatim: ch).font(.system(size: s * 0.56, weight: .heavy)).foregroundStyle(.white), at: .init(x: r.midX, y: r.midY)) }
        default:
            c.fill(Art.poly(Art.hex(m, u * 0.4)), with: .color(g.opacity(0.22))); c.stroke(Art.poly(Art.hex(m, u * 0.4)), with: .color(g), style: .init(lineWidth: u * 0.03, lineJoin: .round))
            var i = c.resolve(Image(systemName: GameInfo.worlds[id]?.icon ?? "gamecontroller.fill")); i.shading = .linearGradient(Gradient(colors: [.white, g]), startPoint: .init(x: m.x, y: m.y - u * 0.2), endPoint: .init(x: m.x, y: m.y + u * 0.2))
            let k = u * 0.4 / max(i.size.width, i.size.height); c.draw(i, in: CGRect(x: m.x - i.size.width * k / 2, y: m.y - i.size.height * k / 2, width: i.size.width * k, height: i.size.height * k))
        }
    }
    private func pill(_ c: GraphicsContext, _ p: CGPoint, _ w: CGFloat, _ k: Color) { let r = CGRect(x: p.x - w / 2, y: p.y - w * 0.2, width: w, height: w * 0.4); c.fill(Path(roundedRect: r.offsetBy(dx: 0, dy: w * 0.06), cornerRadius: w), with: .color(Art.shade(k, -0.45))); c.fill(Path(roundedRect: r, cornerRadius: w), with: .color(k)); c.fill(Path(roundedRect: CGRect(x: r.minX + w * 0.12, y: r.minY + w * 0.05, width: w * 0.76, height: w * 0.09), cornerRadius: w), with: .color(.white.opacity(0.5))) }
    private func eyes(_ c: GraphicsContext, _ p: CGPoint, _ r: CGFloat) { c.fill(Path(ellipseIn: CGRect(x: p.x - r * 1.5, y: p.y - r * 1.5, width: r * 3, height: r * 3)), with: .color(Color(hex: 0x67e8f9))); for s in [-1.0, 1.0] { c.fill(Path(ellipseIn: CGRect(x: p.x + s * r * 0.6 - r * 0.45, y: p.y - r * 0.6, width: r * 0.9, height: r * 0.9)), with: .color(.white)); c.fill(Path(ellipseIn: CGRect(x: p.x + s * r * 0.6 - r * 0.2, y: p.y - r * 0.35, width: r * 0.42, height: r * 0.42)), with: .color(P.night)) } }
}
