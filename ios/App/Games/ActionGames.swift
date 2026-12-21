import SwiftUI

private func hint(_ a: String, _ b: String? = nil) -> some View { VStack(spacing: 2) { Text(T(a)).font(.headline); if let b { Text(T(b)).font(.subheadline).opacity(0.9) } }.multilineTextAlignment(.center).shadow(color: .black.opacity(0.6), radius: 4) }

/// A game key answers the moment it is touched, not when the finger lifts.
struct QuickKey<Face: View>: View {
    var again = false
    let act: () -> Void
    @ViewBuilder let face: Face
    @State private var down = false
    @State private var rep: Task<Void, Never>?
    var body: some View {
        face.scaleEffect(down ? 0.93 : 1).brightness(down ? 0.08 : 0).animation(.spring(duration: 0.18, bounce: 0.4), value: down)
            .gesture(Finger(changed: { _ in if !down { down = true } }, ended: { _, _ in down = false }))
            .onChange(of: down) { _, on in
                rep?.cancel(); guard on else { return }
                act()
                if again { rep = Task { try? await Task.sleep(for: .milliseconds(210)); while !Task.isCancelled { act(); try? await Task.sleep(for: .milliseconds(55)) } } }
            }
            .onDisappear { rep?.cancel() }
            .accessibilityElement(children: .ignore).accessibilityAddTraits([.isButton, .allowsDirectInteraction]).accessibilityAction { act() }
    }
}

struct StartPrompt: View {
    let m: GameModel; let text: String
    var body: some View {
        if !m.started { Button { Sound.shared.warm(); Feel.ready(); m.started = true; m.last = nil; Feel.tap() } label: { VStack(spacing: 14) { Image(systemName: "play.fill").font(.system(size: 40)).foregroundStyle(P.night).frame(width: 96, height: 96).background(m.info.glow, in: .circle); Text(T(text)).font(.title3.weight(.semibold)).multilineTextAlignment(.center) }.padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).background(P.night.opacity(0.45)) }.buttonStyle(.plain).accessibilityLabel(T("Start") + ". " + T(text)) }
    }
}

/// Packet Runner: the side-on rules shown as a road coming toward you.
struct RunnerBoard: View {
    let m: GameModel; let t: Date
    /// A touch waits a moment to see whether it is a swipe down, so ducking never starts with a hop.
    @State private var down: Date?
    @State private var jumpUntil: Date?
    @State private var duckUntil: Date?
    /// This touch has been seen. `held` is already true by the first change, so it cannot tell a new touch.
    @State private var touched = false
    @State private var held = false
    private static let peek = 0.055, buffer = 0.16, least = 0.52
    var body: some View {
        let s = m.s
        ZStack(alignment: .bottom) {
            Canvas { c, z in
                let hor = z.height * 0.42, floor = z.height * 0.9, now = t.timeIntervalSinceReferenceDate, run = s.distance.double, mid = z.width / 2
                Art.city(c, z, base: hor, shift: CGFloat(sin(run / 900)) * 8)
                c.fill(Path(CGRect(x: 0, y: hor, width: z.width, height: z.height - hor)), with: .linearGradient(Gradient(colors: [Color(hex: 0x0b3a4e), Color(hex: 0x04101c)]), startPoint: .init(x: 0, y: hor), endPoint: .init(x: 0, y: z.height)))
                func k(_ d: Double) -> CGFloat { CGFloat(1 / (1 + 5 * max(-0.16, d))) }
                func at(_ x: CGFloat, _ d: Double) -> CGPoint { .init(x: mid + x * k(d), y: hor + (floor - hor) * k(d)) }
                for i in -3...3 { var p = Path(); p.move(to: at(CGFloat(i) * 80, 6)); p.addLine(to: at(CGFloat(i) * 80, -0.15)); c.stroke(p, with: .color(Color(hex: 0x22d3ee, abs(i) == 3 ? 1 : 0.35)), lineWidth: abs(i) == 3 ? 3.5 : 1.5) }
                let off = (run / 120).truncatingRemainder(dividingBy: 1)
                for i in 0..<16 { let d = (Double(i) - off) * 0.17, a = at(-240, d), b = at(240, d); var p = Path(); p.move(to: a); p.addLine(to: b); c.stroke(p, with: .color(Color(hex: 0x22d3ee, 0.4 * min(1, Double(k(d)) * 1.5))), lineWidth: 1.5) }
                let hero = { (c: GraphicsContext) in
                    let lift = s.lift.cg * 1.55, duck = s.ducking.bool, p = at(0, 0)
                    c.fill(Path(ellipseIn: CGRect(x: p.x - 52 + lift * 0.1, y: p.y - 13, width: 104 - lift * 0.2, height: 24)), with: .color(.black.opacity(0.5)))
                    Art.glow(c, .init(x: p.x, y: p.y - 46 - lift), 86, Color(hex: 0x22d3ee), 0.35)
                    Art.gem(c, .init(x: p.x, y: p.y - (duck ? 27 : 50) - lift), 52, Color(hex: 0x22d3ee), squash: duck ? 0.5 : lift > 2 ? 1.08 : 1 + 0.03 * sin(now * 16), blink: Int(now * 10) % 37 == 0)
                }
                var drawn = false
                for o in s.obstacles.array.sorted(by: { $0.x.double > $1.x.double }) {
                    let d = (o.x.double - 110) / 690; if d < -0.13 || d > 1.3 { continue }
                    if d < 0 && !drawn { hero(c); drawn = true }
                    var g = c; g.opacity = d < -0.02 ? max(0, 1 + (d + 0.02) * 9) : 1
                    let q = k(d), p = at(0, d)
                    switch o.kind.string {
                    case "firewall": Art.wall(g, CGRect(x: p.x - 95 * q, y: p.y - 84 * q, width: 190 * q, height: 84 * q), t: now)
                    case "spike": for i in 0..<4 { let x = p.x + (CGFloat(i) - 1.5) * 44 * q; g.fill(Art.poly([.init(x: x - 22 * q, y: p.y), .init(x: x, y: p.y - 66 * q), .init(x: x + 2 * q, y: p.y)]), with: .color(Color(hex: 0xfda4af))); g.fill(Art.poly([.init(x: x + 2 * q, y: p.y), .init(x: x, y: p.y - 66 * q), .init(x: x + 22 * q, y: p.y)]), with: .color(Color(hex: 0xbe123c))) }
                    default: g.fill(Path(ellipseIn: CGRect(x: p.x - 60 * q, y: p.y - 8 * q, width: 120 * q, height: 18 * q)), with: .color(.black.opacity(0.4))); Art.drone(g, .init(x: p.x, y: p.y - 116 * q + CGFloat(sin(now * 6)) * 3), 170 * q, t: now)
                    }
                }
                if !drawn { hero(c) }
            }.ignoresSafeArea().contentShape(.rect)
                .gesture(Finger(changed: { v in
                    held = true; if !touched { touched = true; down = .now }
                    if v.translation.height > 12 && v.translation.height > abs(v.translation.width) { if duckUntil == nil { Feel.tick() }; down = nil; jumpUntil = nil; duckUntil = .now + Self.least } else if v.translation.height < -12, down != nil { leap() }
                }, ended: { _, real in held = false; touched = false; if down != nil { if real { leap() } else { down = nil } } }))
                .accessibilityElement().accessibilityLabel(T("Road")).accessibilityHint(T("Tap to jump. Swipe down to duck.")).accessibilityAddTraits(.allowsDirectInteraction)
            if m.started, s.elapsed.double < 4000 { hint("Tap to jump. Swipe down to duck.").padding(.bottom, 24).allowsHitTesting(false) }
            if !m.demo { StartPrompt(m: m, text: "Tap to jump. Swipe down to duck.") }
        }
        .onChange(of: t) { _, d in 
            let was = m.s.lift.double, now = Date.now
            if let w = down, now.timeIntervalSince(w) > Self.peek { leap() }
            if duckUntil != nil && held { duckUntil = max(duckUntil!, now + 0.05) } else if let u = duckUntil, now > u { duckUntil = nil }
            _ = m.frame(d, ["jump": jumpUntil.map { now < $0 } ?? false, "duck": duckUntil != nil])
            if was == 0 && m.s.lift.double > 0 { jumpUntil = nil; Feel.tap(); Sound.shared.play(330, to: 660, ms: 130) } }
    }
    /// A jump asked for just before landing still counts.
    private func leap() { down = nil; jumpUntil = .now + Self.buffer }
}

struct DefenderBoard: View {
    let m: GameModel; let t: Date
    @State private var target: Double?
    @State private var fireUntil = Date.distantPast
    @State private var held = false
    @State private var fx: [(JSON, Date)] = []
    var body: some View {
        let s = m.s
        GeometryReader { geo in
            let z = geo.size, k = z.width / 480, top = max(0, z.height - 640 * k - 8)
            ZStack(alignment: .bottom) {
                Canvas { c, z in
                    let now = t.timeIntervalSinceReferenceDate
                    Art.stars(c, z, now)
                    var g = c; g.translateBy(x: 0, y: top); g.scaleBy(x: k, y: k)
                    var arc = Path(); arc.addArc(center: .init(x: 240, y: 660), radius: 250, startAngle: .degrees(212), endAngle: .degrees(328), clockwise: false); g.stroke(arc, with: .color(Color(hex: 0x22d3ee, 0.5)), style: .init(lineWidth: 2.5, lineCap: .round, dash: [2, 9]))
                    for b in s.beams.array { Art.glow(g, .init(x: b.x.cg, y: b.y.cg), 22, Color(hex: 0x67e8f9), 0.8); g.fill(Path(roundedRect: CGRect(x: b.x.cg - 3, y: b.y.cg - 6, width: 6, height: 34), cornerRadius: 3), with: .color(.white)) }
                    for p in s.packets.array {
                        let bad = p.kind.string == "malicious", col = Color(hex: bad ? 0xe11d48 : 0x2bc48a), r = CGRect(x: p.x.cg, y: p.y.cg, width: p.w.cg, height: p.h.cg)
                        g.fill(Path(CGRect(x: r.minX + 4, y: r.minY - 34, width: r.width - 8, height: 44)), with: .linearGradient(Gradient(colors: [.clear, col.opacity(0.4)]), startPoint: .init(x: 0, y: r.minY - 34), endPoint: .init(x: 0, y: r.minY + 10)))
                        g.fill(Path(roundedRect: r.offsetBy(dx: 0, dy: 4), cornerRadius: 15), with: .color(Art.shade(col, -0.45))); g.fill(Path(roundedRect: r, cornerRadius: 15), with: .color(col)); g.fill(Path(roundedRect: CGRect(x: r.minX + 8, y: r.minY + 3, width: r.width - 16, height: 6), cornerRadius: 3), with: .color(.white.opacity(0.45)))
                        if !p.small.bool { g.draw(Text(verbatim: (bad ? "" : "✓ ") + p.label.string).font(.system(size: 15, weight: .bold)).foregroundStyle(bad ? .white : P.night), at: .init(x: r.midX, y: r.midY + 1)) }
                    }
                    for (e, at) in fx {
                        let a = t.timeIntervalSince(at) / 0.45; guard a >= 0, a < 1 else { continue }
                        let p = CGPoint(x: e.x.cg, y: e.y.cg), bad = ["false-positive", "breach"].contains(e.kind.string), col = Color(hex: bad ? 0xff5a6a : e.kind.string == "served" ? 0x2bc48a : 0xfde047)
                        Art.glow(g, p, 20 + 50 * a, col, 0.9 * (1 - a))
                        for i in 0..<8 { let q = Double(i) * .pi / 4; var l = Path(); l.move(to: .init(x: p.x + cos(q) * 40 * a, y: p.y + sin(q) * 40 * a)); l.addLine(to: .init(x: p.x + cos(q) * (14 + 44 * a), y: p.y + sin(q) * (14 + 44 * a))); g.stroke(l, with: .color(col.opacity(1 - a)), style: .init(lineWidth: 4, lineCap: .round)) }
                        if e.amount.double != 0 && e.kind.string != "wave" { g.draw(Text(verbatim: (bad ? "−" : "+") + "\(abs(e.amount.int))").font(.system(size: 20, weight: .heavy)).foregroundStyle(col.opacity(1 - a)), at: .init(x: p.x, y: p.y - 24 - 26 * a)) }
                    }
                    let x = s.turretX.cg
                    g.fill(Path(ellipseIn: CGRect(x: 30, y: 566, width: 420, height: 68)), with: .color(Color(hex: 0x1d4ed8, 0.25)))
                    Art.cube(g, .init(x: x, y: 570), 92, Color(hex: 0x155e9b)); Art.cube(g, .init(x: x, y: 546), 54, Color(hex: 0x22b8d6)); g.fill(Path(roundedRect: CGRect(x: x - 7, y: 506, width: 14, height: 36), cornerRadius: 4), with: .color(.white)); g.fill(Path(roundedRect: CGRect(x: x - 11, y: 500, width: 22, height: 13), cornerRadius: 5), with: .color(Color(hex: 0x22d3ee)))
                }.ignoresSafeArea().contentShape(.rect)
                    .gesture(Finger(changed: { held = true; target = min(480, max(0, $0.location.x / k)); fireUntil = .now + 0.22 }, ended: { _, _ in held = false }))
                    .accessibilityElement().accessibilityLabel(T("Firewall")).accessibilityAddTraits(.allowsDirectInteraction)
                VStack(spacing: 8) {
                    if s.waveBreak.double > 0 { Text(T("Wave") + " \(s.wave.int)").font(.largeTitle.bold()); if !s.newThreats.strings.isEmpty { Text(T("New") + ": " + s.newThreats.strings.joined(separator: ", ")).font(.headline).foregroundStyle(Color(hex: 0xfda4af)) }; Spacer().frame(height: z.height * 0.4) }
                    HStack { Text(T("Server health")); Spacer(); Text(verbatim: "\(s.hp.int)%").monospacedDigit() }.font(.subheadline.weight(.medium))
                    Capsule().fill(.white.opacity(0.18)).frame(height: 10).overlay(alignment: .leading) { Capsule().fill(Color(hex: s.hp.int > 50 ? 0x2bd48f : s.hp.int > 25 ? 0xfbbf24 : 0xff5a6a)).frame(width: max(0, (z.width - 40) * s.hp.cg / 100)) }
                }.padding(.horizontal, 20).padding(.bottom, 6).allowsHitTesting(false).accessibilityElement(children: .combine)
                if !m.demo { StartPrompt(m: m, text: "Hold and drag to aim. It fires by itself. Let the green users through.") }
            }
        }.onChange(of: t) { _, d in
            let on = held || Date.now < fireUntil // a quick tap still aims and shoots
            _ = m.frame(d, ["targetX": on ? target as Any? ?? NSNull() : NSNull(), "fire": on && target != nil])
            let e = m.s.events.array; if !e.isEmpty {
                fx = fx.filter { d.timeIntervalSince($0.1) < 0.5 } + e.map { ($0, d) }
                for x in e { switch x.kind.string { case "blocked": Feel.tap(); Sound.shared.play(700, to: 240, ms: 90, square: true); case "breach", "false-positive": Feel.bad(); Sound.shared.play(200, to: 80, ms: 220, square: true); case "wave": Sound.shared.play(400, to: 800, ms: 260); default: break } }
            }
        }
    }
}

struct TetrisBoard: View {
    let m: GameModel; let t: Date
    @State private var dragged = 0
    @State private var fallen = 0
    @State private var lines = 0
    private static let col: [String: Color] = ["I": Color(hex: 0x2bc48a), "O": Color(hex: 0xf5b01f), "T": Color(hex: 0x8b72f0), "S": Color(hex: 0x22b8d6), "Z": Color(hex: 0xef5350), "J": Color(hex: 0x7587a1), "L": Color(hex: 0xec6ead)]
    var body: some View {
        let s = m.s
        VStack(spacing: 10) {
            HStack(spacing: 14) {
                Text(T("Next")).font(.subheadline.weight(.semibold))
                ForEach(Array(s.next.array.enumerated()), id: \.offset) { i, n in
                    Canvas { c, z in let q = z.width / 4.4, a = n.cells.array, w = (a.map(\.x.double).max() ?? 0) - (a.map(\.x.double).min() ?? 0) + 1, h = (a.map(\.y.double).max() ?? 0) - (a.map(\.y.double).min() ?? 0) + 1, x0 = a.map(\.x.double).min() ?? 0, y0 = a.map(\.y.double).min() ?? 0
                        for p in a { Art.block(c, CGRect(x: (z.width - w * q) / 2 + (p.x.cg - x0) * q, y: (z.height - h * q) / 2 + (p.y.cg - y0) * q, width: q, height: q), Self.col[n.kind.string] ?? .gray) } }.frame(width: i == 0 ? 46 : 34, height: i == 0 ? 32 : 24).opacity(i == 0 ? 1 : 0.65)
                }
                Spacer(); Text("\(s.lines.int) " + T(s.lines.int == 1 ? "line" : "lines")).font(.subheadline.weight(.semibold)).monospacedDigit()
            }.padding(.horizontal, 24).accessibilityElement(children: .combine)
            GeometryReader { g in
                let q = min((g.size.width - 24) / 12.4, (g.size.height - 22) / 20), w = q * 12.4, x0 = (g.size.width - w) / 2
                Canvas { c, _ in
                    func r(_ x: CGFloat, _ y: CGFloat) -> CGRect { CGRect(x: x0 + x * q + (x / 4).rounded(.down) * q * 0.2, y: y * q, width: q, height: q) }
                    for n in 0..<3 { let a = CGRect(x: x0 + CGFloat(n) * q * 4.2, y: 0, width: q * 4, height: q * 20); c.fill(Path(roundedRect: a, cornerRadius: 14), with: .linearGradient(Gradient(colors: [Color(hex: 0x1a1438), Color(hex: 0x2c2160)]), startPoint: a.origin, endPoint: .init(x: a.minX, y: a.maxY))); c.draw(Text(T("Node") + " \(n + 1)").font(.footnote.weight(.medium)).foregroundStyle(.white.opacity(0.9)), at: .init(x: a.midX, y: a.maxY + 13)) }
                    var d = Path(); d.move(to: .init(x: x0, y: q * 5)); d.addLine(to: .init(x: x0 + w, y: q * 5)); c.stroke(d, with: .color(Color(hex: 0xff5a6a, s.danger.bool ? 1 : 0.6)), style: .init(lineWidth: 1.6, dash: [6, 5]))
                    for (y, row) in s.board.array.enumerated() { for (x, v) in row.array.enumerated() where v.exists { Art.block(c, r(CGFloat(x), CGFloat(y)), Self.col[v.string] ?? .gray) } }
                    let k = Self.col[s.piece.kind.string] ?? .gray
                    for p in s.ghost.array where p.y.double >= 0 { c.stroke(Path(roundedRect: r(p.x.cg, p.y.cg).insetBy(dx: 2.5, dy: 2.5), cornerRadius: q * 0.2), with: .color(k), lineWidth: 1.8) }
                    for p in s.cells.array where p.y.double >= 0 { Art.block(c, r(p.x.cg, p.y.cg), k) }
                    if s.lastClear.exists { let a = (s.elapsed.double - s.lastClear.at.double) / 380; if a >= 0 && a < 1 { for y in s.lastClear.rows.array { c.fill(Path(CGRect(x: x0, y: y.cg * q, width: w, height: q)), with: .color(.white.opacity(0.85 * (1 - a)))) } } }
                }.contentShape(.rect)
                    .gesture(Finger(changed: { v in
                        // Every column the finger crossed counts, however fast it went.
                        let n = Int((v.translation.width / q).rounded())
                        if fallen == 0 { while dragged != n { let s = n > dragged ? 1 : -1; m.act("move", ["dx": s]); dragged += s; Feel.tick() } }
                        // Pulling down slowly lowers the block; a flick drops it.
                        if dragged == 0 && v.velocity.y < 900 && v.translation.height > abs(v.translation.width) * 1.5 { let k = Int(v.translation.height / q); while fallen < k { m.act("soft"); fallen += 1 } }
                    }, ended: { v, real in
                        if real {
                            if hypot(v.translation.width, v.translation.height) < 10 { turn() } // a tap
                            else if dragged == 0 && fallen < 3 && v.ahead.height > 200 && v.translation.height > abs(v.translation.width) * 1.2 { drop() }
                        }
                        dragged = 0; fallen = 0
                    }))
                    .accessibilityElement().accessibilityLabel(T("Cluster")).accessibilityValue("\(s.lines.int) " + T(s.lines.int == 1 ? "line" : "lines"))
            }
            HStack(spacing: 10) { key("Left", "chevron.left", again: true) { m.act("move", ["dx": -1]); Feel.tick() }; key("Turn", "arrow.clockwise", turn); key("Drop", "arrow.down.to.line", drop); key("Right", "chevron.right", again: true) { m.act("move", ["dx": 1]); Feel.tick() } }.padding(.horizontal, 18).padding(.bottom, 8).environment(\.layoutDirection, .leftToRight)
        }.overlay { if !m.demo { StartPrompt(m: m, text: "Fill a row on any node. Tap to turn, drag to move.") } }
            .onChange(of: t) { _, d in _ = m.frame(d); if m.s.lines.int > lines { Feel.good(); Sound.shared.play(440, to: 990, ms: 240) }; lines = m.s.lines.int }
    }
    private func turn() { m.act("rotate", ["dir": 1]); Feel.tick(); Sound.shared.play(500, ms: 40, volume: 0.08) }
    private func drop() { m.act("hard"); Feel.thud(); Sound.shared.play(160, to: 70, ms: 110) }
    /// Only the side keys repeat when held: a repeating Drop would throw away the pieces that follow.
    private func key(_ t: String, _ i: String, again: Bool = false, _ f: @escaping () -> Void) -> some View { QuickKey(again: again, act: f) { Image(systemName: i).frame(maxWidth: .infinity, minHeight: 58).contentShape(.capsule) }.accessibilityLabel(T(t)).font(.title2.weight(.semibold)).glassEffect(.regular.interactive(), in: .capsule) }
}

/// Pipeline Snake, turned on its side so the 20 by 15 board fills a phone.
struct SnakeBoard: View {
    let m: GameModel; let t: Date
    @State private var start: CGPoint?
    @State private var ate = 0
    var body: some View {
        let s = m.s
        VStack(spacing: 12) {
            GeometryReader { g in
                let q = min((g.size.width - 16) / 15, g.size.height / 20), x0 = (g.size.width - q * 15) / 2
                Canvas { c, _ in
                    let now = t.timeIntervalSinceReferenceDate, area = CGRect(x: x0, y: 0, width: q * 15, height: q * 20)
                    c.clip(to: Path(roundedRect: area, cornerRadius: 26)); c.fill(Path(area), with: .color(Color(hex: 0x05251a)))
                    for x in 0..<15 { for y in 0..<20 where (x + y) % 2 == 0 { c.fill(Path(CGRect(x: x0 + CGFloat(x) * q, y: CGFloat(y) * q, width: q, height: q)), with: .color(Color(hex: 0x0a3324))) } }
                    func p(_ j: JSON) -> CGPoint { .init(x: x0 + (j.y.cg + 0.5) * q, y: (j.x.cg + 0.5) * q) }
                    for o in s.obstacles.array { let a = p(o), r = q * 0.44; c.fill(Path(ellipseIn: CGRect(x: a.x - r, y: a.y - r + 2, width: r * 2, height: r * 2)), with: .color(Color(hex: 0x7f1d1d))); c.fill(Path(ellipseIn: CGRect(x: a.x - r, y: a.y - r, width: r * 2, height: r * 2)), with: .color(Color(hex: 0xef4444))); var x = Path(); let e = r * 0.38; x.move(to: .init(x: a.x - e, y: a.y - e)); x.addLine(to: .init(x: a.x + e, y: a.y + e)); x.move(to: .init(x: a.x + e, y: a.y - e)); x.addLine(to: .init(x: a.x - e, y: a.y + e)); c.stroke(x, with: .color(.white), style: .init(lineWidth: q * 0.12, lineCap: .round)) }
                    if s.food.exists { let a = p(s.food); Art.glow(c, a, q * (1.1 + 0.15 * sin(now * 5)), Color(hex: 0x34d399), 0.7); c.fill(Path(ellipseIn: CGRect(x: a.x - q * 0.34, y: a.y - q * 0.34, width: q * 0.68, height: q * 0.68)), with: .color(Color(hex: 0x34d399))); c.fill(Path(ellipseIn: CGRect(x: a.x - q * 0.18, y: a.y - q * 0.22, width: q * 0.2, height: q * 0.14)), with: .color(.white.opacity(0.8))) }
                    let b = s.snake.array.map(p); guard let h = b.first else { return }
                    var l = Path(); l.addLines(b)
                    for (w, col, dy) in [(0.92, Color.black.opacity(0.35), 0.12), (0.84, Color(hex: 0x0e7490), 0), (0.66, Color(hex: 0x22d3ee), 0), (0.16, Color(hex: 0xcffafe, 0.85), -0.14)] { c.stroke(l.offsetBy(dx: w < 0.2 ? -q * 0.14 : 0, dy: q * dy), with: .color(col), style: .init(lineWidth: q * w, lineCap: .round, lineJoin: .round)) }
                    for a in b.dropFirst(2) { c.fill(Path(ellipseIn: CGRect(x: a.x - 1.5, y: a.y - 1.5, width: 3, height: 3)), with: .color(Color(hex: 0x0e7490))) }
                    let r = q * 0.62; c.fill(Path(roundedRect: CGRect(x: h.x - r, y: h.y - r, width: r * 2, height: r * 2), cornerRadius: r * 0.85), with: .color(Color(hex: 0x67e8f9)))
                    let dir: CGPoint = ["up": .init(x: -1, y: 0), "down": .init(x: 1, y: 0), "left": .init(x: 0, y: -1), "right": .init(x: 0, y: 1)][s.dir.string] ?? .zero
                    for k in [-1.0, 1.0] { let e = CGPoint(x: h.x + dir.x * r * 0.25 + (dir.x == 0 ? k * r * 0.42 : 0), y: h.y + dir.y * r * 0.25 + (dir.y == 0 ? k * r * 0.42 : 0)); c.fill(Path(ellipseIn: CGRect(x: e.x - r * 0.3, y: e.y - r * 0.3, width: r * 0.6, height: r * 0.6)), with: .color(.white)); c.fill(Path(ellipseIn: CGRect(x: e.x - r * 0.14 + dir.x * r * 0.1, y: e.y - r * 0.14 + dir.y * r * 0.1, width: r * 0.28, height: r * 0.28)), with: .color(P.night)) }
                }
            }
            hint("Swipe anywhere to steer", "Eat commits. Avoid failing tests.").padding(.bottom, 10)
        }.contentShape(.rect)
            .gesture(Finger(changed: { v in
                let a = start ?? v.start, dx = v.location.x - a.x, dy = v.location.y - a.y; if start == nil { start = a }
                if max(abs(dx), abs(dy)) > 16, max(abs(dx), abs(dy)) > min(abs(dx), abs(dy)) * 1.25 { let before = m.s.queue.array.count; m.act("turn", ["dir": abs(dx) > abs(dy) ? (dx > 0 ? "down" : "up") : (dy > 0 ? "right" : "left")]); start = v.location; if m.s.queue.array.count > before { Feel.tick() } }
            }, ended: { _, _ in start = nil }))
            .overlay { if !m.demo { StartPrompt(m: m, text: "Swipe to steer. Eat green commits, avoid red tests.") } }
            .onChange(of: t) { _, d in _ = m.frame(d); if m.s.commits.int > ate { Feel.tap(); Sound.shared.play(520, to: 880, ms: 90) }; ate = m.s.commits.int }
    }
}

struct OncallBoard: View {
    let m: GameModel; let t: Date
    @State private var pops: [Int: (String, Date)] = [:]
    var body: some View {
        // Short screens get smaller tiles; if even those do not fit (largest text), the board scrolls.
        ViewThatFits(in: .vertical) { board(false); board(true); ScrollView { board(true) } }
            .padding(.top, 10).frame(maxHeight: .infinity, alignment: .top).overlay { if !m.demo { StartPrompt(m: m, text: "Tap a service when it turns red. Leave the healthy ones alone.") } }
            .onChange(of: t) { _, d in _ = m.frame(d); for e in m.s.events.array { if e.kind.string == "outage" { Feel.bad(); Sound.shared.play(180, to: 90, ms: 260, square: true) } else { Sound.shared.play(880, ms: 60, volume: 0.1) } } }
    }
    private func board(_ small: Bool) -> some View {
        let s = m.s, b = max(0, min(1, s.budget.double / 100))
        return VStack(spacing: small ? 12 : 18) {
            ZStack(alignment: .bottom) {
                ForEach([1.0, b], id: \.self) { v in Circle().trim(from: 0, to: 0.5 * v).stroke(v == 1 && b < 1 ? AnyShapeStyle(Color(hex: 0x1d2c4d)) : AnyShapeStyle(AngularGradient(colors: [Color(hex: 0x2bd48f), Color(hex: 0xfbbf24)], center: .center, startAngle: .degrees(0), endAngle: .degrees(180))), style: .init(lineWidth: 20, lineCap: .round)).rotationEffect(.degrees(180)).frame(width: 230, height: 230) }
                VStack(spacing: 0) { Text(verbatim: "\(Int((b * 100).rounded()))%").font(.system(size: 46, weight: .bold).monospacedDigit()); Text(T("Error budget left")).font(.footnote) }.padding(.bottom, 112)
            }.frame(height: 136, alignment: .top).accessibilityElement(children: .combine)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) { ForEach(Array(s.tiles.array.enumerated()), id: \.offset) { i, x in tile(i, x, small) } }.padding(.horizontal, 14)
            HStack { Text(T("Tap a red service to fix it")).font(.headline); Spacer(); if s.combo.int > 1 { Text(T("Combo") + " ×\(s.multiplier.double.formatted())").font(.headline).foregroundStyle(Color(hex: 0xfbbf24)) } }.padding(.horizontal, 18)
        }
    }
    private func tile(_ i: Int, _ x: JSON, _ small: Bool) -> some View {
        let inc = x.incident, hot = inc.exists, left = hot ? 1 - inc.age.double / max(1, inc.life.double) : 1
        return QuickKey {
            m.act("resolve", ["tile": i]); let o = m.s.outcome
            if o.kind.string == "resolved" { Feel.good(); Sound.shared.play(600, to: 1200, ms: 100); pops[i] = ("+\(o.points.int)", .now) } else if o.kind.string == "false-page" { Feel.bad(); pops[i] = ("−\(abs(o.points.int))", .now) }
        } face: {
            VStack(alignment: .leading, spacing: small ? 3 : 6) {
                Text(verbatim: x.service.string).font(.subheadline.weight(.bold)).lineLimit(1).minimumScaleFactor(0.7)
                Canvas { c, z in
                    let v = x.samples.array.map(\.double), hi = max(1, v.max() ?? 1), n = max(1, v.count - 1); var p = Path()
                    for (k, a) in v.enumerated() { let q = CGPoint(x: CGFloat(k) / CGFloat(n) * z.width, y: z.height - 4 - CGFloat(a / hi) * (z.height - 8)); k == 0 ? p.move(to: q) : p.addLine(to: q) }
                    c.stroke(p, with: .color(hot ? .white : Color(hex: 0x34d399)), style: .init(lineWidth: 2.4, lineCap: .round, lineJoin: .round))
                }.frame(height: small ? 20 : 34)
                Text(hot ? inc.type.string : T("Healthy")).font(.footnote.weight(.semibold)).foregroundStyle(hot ? .white : Color(hex: 0x6ee7b7)).lineLimit(1).minimumScaleFactor(0.7)
                Capsule().fill(.white.opacity(hot ? 0.3 : 0)).frame(height: 4).overlay(alignment: .leading) { if hot { GeometryReader { g in Capsule().fill(.white).frame(width: g.size.width * max(0, left)) } } }
            }.padding(small ? 9 : 12).frame(maxWidth: .infinity, minHeight: small ? 84 : 122, alignment: .leading)
                .background(LinearGradient(colors: hot ? [Color(hex: 0xff5a5f), Color(hex: 0xb80f2c)] : [Color(hex: 0x1c2a47), Color(hex: 0x121c33)], startPoint: .top, endPoint: .bottom), in: .rect(cornerRadius: 20))
                .shadow(color: hot ? Color(hex: 0xff3b4e, 0.7) : .clear, radius: 12)
                .overlay(alignment: .topTrailing) { if let p = pops[i], t.timeIntervalSince(p.1) < 0.7 { Text(verbatim: p.0).font(.title3.bold()).foregroundStyle(Color(hex: 0xfde047)).offset(y: -30 * t.timeIntervalSince(p.1)).padding(8) } }
        }.accessibilityLabel(x.service.string + ", " + (hot ? inc.type.string : T("Healthy")))
    }
}

/// The hidden field and the symbol keys, built once and not on every frame.
struct TyperInput: View, Equatable {
    let m: GameModel
    var focus: FocusState<Bool>.Binding
    /// Spaces in front leave the delete key something to delete.
    private static let pad = String(repeating: " ", count: 60)
    @State private var typed = TyperInput.pad
    nonisolated static func == (a: Self, b: Self) -> Bool { true }
    var body: some View {
        VStack(spacing: 8) {
            TextField("", text: $typed, axis: .vertical).focused(focus).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.asciiCapable).foregroundStyle(.clear).tint(.clear).frame(height: 1).accessibilityLabel(T("Type the code"))
                .onChange(of: typed) { old, new in took(old, new) }
            // Our own row, not the system's keyboard toolbar: that one folds four keys behind a menu and freezes when VoiceOver reads it.
            if !m.demo {
                HStack(spacing: 5) { ForEach(["(", ")", "[", "]", "{", "}", ":", "_", "=", "\""], id: \.self) { k in
                    QuickKey { enter(k) } face: { Text(verbatim: k).font(.system(.title3, design: .monospaced).bold()).frame(maxWidth: .infinity, minHeight: 44).background(.white.opacity(0.14), in: .rect(cornerRadius: 10)) }.accessibilityLabel(Text(verbatim: k))
                } }.padding(.horizontal, 8).environment(\.layoutDirection, .leftToRight)
            }
        }
    }
    /// Reads only what changed. Clearing the field after each letter lost or doubled letters when typing fast.
    private func took(_ old: String, _ new: String) {
        let same = zip(old, new).prefix { $0 == $1 }.count, gone = plain(old.dropFirst(same)); var came = plain(new.dropFirst(same))
        if !gone.isEmpty && came.hasPrefix(gone) { came.removeFirst(gone.count) } // "-" turned into "—": only the second dash is new
        else { for _ in gone { m.act("back") } }
        if !came.isEmpty { enter(came) }
    }
    /// The keyboard may curl quotes and join dashes; code needs the plain ones.
    private func plain(_ t: Substring) -> String { [("“", "\""), ("”", "\""), ("‘", "'"), ("’", "'"), ("—", "--"), ("–", "-"), ("…", "...")].reduce(String(t)) { $0.replacingOccurrences(of: $1.0, with: $1.1) } }
    private func enter(_ k: String) { let a = m.s.correctChars.int; m.act("type", ["text": k]); m.s.correctChars.int > a ? Sound.shared.play(900, ms: 18, volume: 0.05) : Feel.bad() }
}

struct TyperBoard: View {
    let m: GameModel; let t: Date
    @FocusState private var focus: Bool
    var body: some View {
        let s = m.s, left = max(0, s.left.double) / 1000, total = 60.0, txt = Array(s["text"].string), pos = s.pos.int, bad = s.errorAt.exists
        VStack(spacing: 14) {
            HStack(spacing: 26) {
                fact("\(s.wpm.int)", "words a minute")
                ZStack { Circle().stroke(Color(hex: 0x3b2a5c), lineWidth: 11); Circle().trim(from: 0, to: left / total).stroke(LinearGradient(colors: [Color(hex: 0xf9a8d4), Color(hex: 0xfbbf24)], startPoint: .top, endPoint: .bottom), style: .init(lineWidth: 11, lineCap: .round)).rotationEffect(.degrees(-90)); VStack(spacing: -2) { Text(verbatim: "\(Int(left.rounded(.up)))").font(.title.bold().monospacedDigit()); Text(T("seconds")).font(.caption) } }.frame(width: 100, height: 100).accessibilityElement(children: .combine)
                fact("\(Int((s.accuracy.double * 100).rounded()))%", "accuracy")
            }
            if !s.started.bool && !m.demo { ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(s.languages.array, id: \.id.string) { l in let on = l.id.string == s.lang.string; Button(l.label.string) { m.extra["lang"] = l.id.string; m.act("lang", ["lang": l.id.string]); Feel.tick() }.font(.subheadline.weight(.semibold)).foregroundStyle(on ? P.night : .white).padding(.horizontal, 16).frame(minHeight: 44).background(on ? m.info.glow : .white.opacity(0.14), in: .capsule) } } }.contentMargins(.horizontal, 16).scrollIndicators(.hidden) }
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    if let f = s.file.text { Text(verbatim: f).font(.footnote.weight(.bold)).foregroundStyle(m.info.glow) }
                    (Text(verbatim: String(txt.prefix(pos))).foregroundStyle(Color(hex: 0x6ee7b7)) + Text(cursor(txt, pos, bad)) + Text(verbatim: String(txt.dropFirst(pos + 1))).foregroundStyle(Color(hex: 0xb9a7cf))).font(.system(.callout, design: .monospaced)).lineSpacing(5)
                }.padding(18).frame(maxWidth: .infinity, alignment: .leading)
            }.background(Color(hex: 0x1a0d26, 0.85), in: .rect(cornerRadius: 22)).overlay(RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.16))).padding(.horizontal, 14).environment(\.layoutDirection, .leftToRight).onTapGesture { focus = true }
            TyperInput(m: m, focus: $focus).equatable()
        }.padding(.bottom, 8)
            .onAppear { if !m.demo { m.started = true; focus = true } }
            .onChange(of: t) { _, d in _ = m.frame(d) }
    }
    private func cursor(_ x: [Character], _ i: Int, _ bad: Bool) -> AttributedString {
        let ch = i < x.count ? String(x[i]) : " "; var a = AttributedString(ch == "\n" ? "⏎\n" : ch); a.backgroundColor = bad ? Color(hex: 0xff5a6a) : m.info.glow; a.foregroundColor = P.night; return a
    }
    private func fact(_ a: String, _ b: String) -> some View { VStack(spacing: 0) { Text(verbatim: a).font(.title2.bold().monospacedDigit()); Text(T(b)).font(.caption).multilineTextAlignment(.center) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
}
