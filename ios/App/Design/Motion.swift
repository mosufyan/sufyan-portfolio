import SwiftUI

// The website's motion, done the iPhone way. Everything here stands still when Reduce Motion is on.

/// Blocks rise and fade in as they scroll up from the bottom edge, tied to the finger.
struct RiseIn: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var calm
    func body(content: Content) -> some View {
        let still = calm
        content.visualEffect { c, p in
            let seen = p.bounds(of: .scrollView(axis: .vertical))?.maxY ?? 999
            let k = still ? 1 : min(1, max(0, (seen + 10) / 70)), e = 1 - (1 - k) * (1 - k)
            return c.opacity(0.15 + 0.85 * e).scaleEffect(0.94 + 0.06 * e, anchor: .top).offset(y: 34 * (1 - e))
        }
    }
}
/// Plays once when the view first comes on screen.
struct OnSeen: ViewModifier {
    let act: () -> Void
    @State private var done = false
    func body(content: Content) -> some View {
        let h = UIApplication.height
        content.onGeometryChange(for: Bool.self) { p in let f = p.frame(in: .global); return f.minY < h * 0.94 && f.maxY > 0 } action: { on in if on && !done { done = true; act() } }
    }
}
/// The first screen arrives piece by piece, once per launch.
struct Arrive: ViewModifier {
    let n: Int
    @State private var on = Arrive.over
    @Environment(\.accessibilityReduceMotion) private var calm
    static var over = false
    func body(content: Content) -> some View {
        content.opacity(on || calm ? 1 : 0).offset(y: on || calm ? 0 : 22)
            .onAppear { withAnimation(.spring(duration: 0.8, bounce: 0.18).delay(0.15 + Double(n) * 0.09)) { on = true } }
    }
}
/// A band of light that crosses the view now and then.
struct Shine: ViewModifier {
    var radius: CGFloat = 26
    @Environment(\.accessibilityReduceMotion) private var calm
    func body(content: Content) -> some View {
        content.overlay {
            if !calm {
                GeometryReader { g in
                    LinearGradient(colors: [.clear, .white.opacity(0.15), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 90).rotationEffect(.degrees(18)).scaleEffect(y: 1.8)
                        .phaseAnimator([false, true]) { v, k in v.offset(x: k ? g.size.width + 60 : CGFloat(-130)) } animation: { k in k ? .easeInOut(duration: 1.3).delay(4) : .linear(duration: 0.01) }
                }.clipShape(.rect(cornerRadius: radius)).allowsHitTesting(false).accessibilityHidden(true)
            }
        }
    }
}
extension View {
    func rise() -> some View { modifier(RiseIn()) }
    func onSeen(_ f: @escaping () -> Void) -> some View { modifier(OnSeen(act: f)) }
    func arrive(_ n: Int) -> some View { modifier(Arrive(n: n)) }
    func shine(_ r: CGFloat = 26) -> some View { modifier(Shine(radius: r)) }
    /// The card this page grows out of.
    func grows(to r: Route) -> some View { modifier(GrowSource(route: r)) }
    /// A content card: raised surface, hairline, soft light from the accent along the top.
    func panel(_ c: Color? = nil, pad: CGFloat = 20) -> some View {
        padding(pad).frame(maxWidth: .infinity, alignment: .leading)
            .background { RoundedRectangle(cornerRadius: 26).fill(P.card).overlay(alignment: .top) { RoundedRectangle(cornerRadius: 26).fill(LinearGradient(colors: [(c ?? P.tint).opacity(0.13), .clear], startPoint: .topLeading, endPoint: .center)) } }
            .overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(LinearGradient(colors: [(c ?? P.tint).opacity(0.45), P.line, P.line], startPoint: .topLeading, endPoint: .bottomTrailing)))
    }
}
extension UIApplication {
    static var height: CGFloat { shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.bounds.height }.first ?? 900 }
}

/// A number that counts up when it first comes on screen. Text around the number stays as it is.
struct CountUp: View {
    let text: String
    @State private var k = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm
    init(_ t: String) { text = t }
    var body: some View {
        Rolling(text: text, k: calm ? 1 : k).onSeen { withAnimation(.easeOut(duration: 1.1)) { k = 1 } }
            .accessibilityElement().accessibilityLabel(Text(verbatim: text)).accessibilityAddTraits(.isStaticText)
    }
    private struct Rolling: View, Animatable {
        let text: String; var k: Double
        var animatableData: Double { get { k } set { k = newValue } }
        var body: some View {
            let n = text.prefix { $0.isNumber || $0 == "." }
            if k < 1, let v = Double(n) { Text(verbatim: (n.contains(".") ? String(format: "%.1f", v * k) : "\(Int(v * k))") + text.dropFirst(n.count)) } else { Text(verbatim: text) }
        }
    }
}

/// An icon in a tinted square, used at the top of every card.
struct IconTile: View {
    let icon: String; var color: Color?; var size: CGFloat = 46
    var body: some View {
        let c = color ?? P.tint
        Image(systemName: icon).font(.system(size: size * 0.44, weight: .semibold)).foregroundStyle(c).frame(width: size, height: size)
            .background(c.opacity(0.15), in: .rect(cornerRadius: size * 0.3)).overlay(RoundedRectangle(cornerRadius: size * 0.3).strokeBorder(c.opacity(0.35))).accessibilityHidden(true)
    }
}
struct Badge: View {
    let text: String; var color: Color?
    var body: some View { let c = color ?? P.tint; Text(T(text)).font(.footnote.weight(.semibold)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.13), in: .capsule).overlay(Capsule().strokeBorder(c.opacity(0.35))) }
}
/// The mark of whoever issued a certificate, as on the website.
struct IssuerMark: View {
    let issuer: String; var size: CGFloat = 46
    private var mark: (String, Color, Bool)? {
        let s = issuer.lowercased()
        if s.contains("amazon") { return ("IssuerAWS", P.hue(0xb45309, 0xfcd34d), true) }
        if s.contains("microsoft") { return ("IssuerMicrosoft", P.hue(0x0284c7, 0x38bdf8), false) }
        if s.contains("google") { return ("IssuerGoogle", P.hue(0x2563eb, 0x60a5fa), false) }
        if s.contains("databricks") { return ("IssuerDatabricks", P.hue(0xe11d48, 0xfb7185), true) }
        return nil
    }
    var body: some View {
        if let m = mark {
            Image(m.0).resizable().renderingMode(m.2 ? .template : .original).scaledToFit().foregroundStyle(m.1).padding(size * 0.24).frame(width: size, height: size)
                .background(m.1.opacity(0.15), in: .rect(cornerRadius: size * 0.3)).overlay(RoundedRectangle(cornerRadius: size * 0.3).strokeBorder(m.1.opacity(0.35))).accessibilityHidden(true)
        } else { IconTile(icon: "graduationcap.fill", size: size) }
    }
}

/// A card that gives way under the finger.
struct CardPress: ButtonStyle {
    func makeBody(configuration c: Configuration) -> some View {
        c.label.contentShape(.rect(cornerRadius: 26)).scaleEffect(c.isPressed ? 0.965 : 1).brightness(c.isPressed ? 0.03 : 0).animation(.spring(duration: 0.3, bounce: 0.35), value: c.isPressed)
    }
}

// MARK: Pages that grow out of their card

private struct GrowKey: EnvironmentKey { static let defaultValue: Namespace.ID? = nil }
extension EnvironmentValues { var growSpace: Namespace.ID? { get { self[GrowKey.self] } set { self[GrowKey.self] = newValue } } }
struct GrowSource: ViewModifier {
    let route: Route
    @Environment(\.growSpace) private var space
    func body(content: Content) -> some View { if let space { content.matchedTransitionSource(id: route, in: space) } else { content } }
}
struct GrowPage: ViewModifier {
    let route: Route
    @Environment(\.growSpace) private var space
    func body(content: Content) -> some View {
        if let space, route.grows { content.navigationTransition(.zoom(sourceID: route, in: space)) } else { content }
    }
}
extension Route { var grows: Bool { switch self { case .caseStudy, .role, .award: true; default: false } } }

// MARK: How far down the page

@Observable final class ScrollMark { var at = 0.0 }
/// The website's progress line with its glowing tip.
struct ProgressLine: View {
    let mark: ScrollMark
    var body: some View {
        GeometryReader { g in
            Capsule().fill(LinearGradient(colors: [P.mid, P.tint], startPoint: .leading, endPoint: .trailing)).frame(width: max(CGFloat(0), g.size.width * CGFloat(mark.at)), height: 3)
                .overlay(alignment: .trailing) { Circle().fill(P.tint).frame(width: 8, height: 8).shadow(color: P.tint, radius: 5).offset(x: 3) }
                .opacity(mark.at > 0.01 ? 1 : 0)
        }.frame(height: 8).allowsHitTesting(false).accessibilityHidden(true)
    }
}
struct Progressed: ViewModifier {
    @State private var mark = ScrollMark()
    func body(content: Content) -> some View {
        content.onScrollGeometryChange(for: Double.self) { g in
            let all = Double(g.contentSize.height + g.contentInsets.top + g.contentInsets.bottom - g.containerSize.height)
            let at = Double(g.contentOffset.y + g.contentInsets.top)
            guard all >= 260 else { return 0.0 }
            let part: Double = min(1.0, max(0.0, at / all))
            return (part * 400.0).rounded() / 400.0
        } action: { a, v in if v == 1 && a < 1 && a > 0.9 { Feel.tap() }; mark.at = v }
            .overlay(alignment: .top) { ProgressLine(mark: mark) }
    }
}
extension View { func progressed() -> some View { modifier(Progressed()) } }

// MARK: Moving between sections

/// The website's section bar: every work section in order, one touch apart.
enum Sections {
    struct Item { let route: Route; let title, icon, line: String }
    static var all: [Item] {
        let s = Site.shared
        var o = [Item(route: .experience, title: "Experience", icon: "briefcase.fill", line: "\(s.career.count) roles"), Item(route: .skills, title: "Skills", icon: "cpu.fill", line: "\(s.disciplines.count) disciplines"),
                 Item(route: .certs, title: "Certifications", icon: "checkmark.seal.fill", line: "\(s.certs.count) verified"), Item(route: .awards, title: "Awards", icon: "trophy.fill", line: "\(s.awards.count) honors"),
                 Item(route: .recs, title: "Recommendations", icon: "quote.bubble.fill", line: "\(s.recs.count) people"), Item(route: .education, title: "Education and philosophy", icon: "graduationcap.fill", line: "9.5/10")]
        if s.on("enablePortfolioArchitecture") { o.append(Item(route: .architecture, title: "Architecture", icon: "square.3.layers.3d", line: "\(s.flows.count) diagrams")) }
        if s.on("enableResumeStudio") { o.append(Item(route: .cv, title: "CV", icon: "doc.text.fill", line: "PDF, photo or link")) }
        return o
    }
    static func next(_ r: Route) -> Item? { let a = all; guard let i = a.firstIndex(where: { $0.route == r }) else { return nil }; return a[(i + 1) % a.count] }
}
struct SectionMenu: View {
    let here: Route
    var top: () -> Void
    var body: some View {
        let all = Sections.all, i = all.firstIndex { $0.route == here } ?? 0
        Menu {
            Section(T("Go to")) { ForEach(all, id: \.route) { s in Button { if s.route != here { Feel.tick(); Router.shared.swap(s.route) } } label: { Label(T(s.title), systemImage: s.route == here ? "checkmark" : s.icon) } } }
            Section {
                if Site.shared.on("enableReadingModes") { Button(T(Prefs.shared.deep ? "30-second brief" : "Full technical"), systemImage: Prefs.shared.deep ? "bolt" : "square.3.layers.3d") { Feel.tick(); withAnimation(.snappy) { Prefs.shared.deep.toggle() } } }
                Button(T("Back to top"), systemImage: "arrow.up", action: top)
            }
        } label: { HStack(spacing: 5) { Image(systemName: "safari"); Text(verbatim: "\(i + 1)/\(all.count)").monospacedDigit() }.font(.subheadline.weight(.semibold)) }
            .accessibilityLabel(T("Sections")).accessibilityValue("\(i + 1) / \(all.count)")
    }
}
/// At the end of a section: where to go next.
struct NextUp: View {
    let here: Route
    var body: some View {
        if let n = Sections.next(here) {
            Button { Feel.tap(); Router.shared.swap(n.route) } label: {
                HStack(spacing: 14) {
                    IconTile(icon: n.icon)
                    VStack(alignment: .leading, spacing: 2) { Text(T("Next")).font(.footnote.weight(.semibold)).foregroundStyle(P.tint); Text(T(n.title)).font(.title3.bold()) }.multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Image(systemName: "arrow.forward").font(.headline).foregroundStyle(P.tint).symbolEffect(.wiggle.forward, options: .repeat(.periodic(delay: 4)))
                }.panel(pad: 16)
            }.buttonStyle(CardPress()).padding(.horizontal, 16)
        }
    }
}

// MARK: Backdrop

/// The website's drifting security mesh, shown when no holiday scene is on.
struct Mesh: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.scenePhase) private var phase
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let tint = P.tint, strong = scheme == .dark ? 1.0 : 0.75
        ZStack {
            RadialGradient(colors: [tint.opacity(0.13 * strong), .clear], center: .init(x: 0.85, y: 0.05), startRadius: 0, endRadius: 420)
            RadialGradient(colors: [P.mid.opacity(0.13 * strong), .clear], center: .init(x: 0.05, y: 0.8), startRadius: 0, endRadius: 380)
            TimelineView(.animation(minimumInterval: 1 / 20, paused: calm || phase != .active)) { t in
                Canvas { c, z in
                    let now = calm ? 0 : t.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 7200)
                    let dots = (0..<26).map { i -> CGPoint in
                        let a = Double(Art.rnd(i)), b = Double(Art.rnd(i + 50)), s = 0.03 + Double(Art.rnd(i + 90)) * 0.05
                        return CGPoint(x: (a + 0.07 * sin(now * s + b * 6)) * z.width, y: (b + 0.05 * cos(now * s * 1.3 + a * 6)) * z.height)
                    }
                    for i in dots.indices {
                        for j in dots.indices where j > i {
                            let d = hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y); guard d < 118 else { continue }
                            var p = Path(); p.move(to: dots[i]); p.addLine(to: dots[j]); c.stroke(p, with: .color(tint.opacity(0.2 * strong * (1 - d / 118))), lineWidth: 0.8)
                        }
                        c.fill(Path(ellipseIn: CGRect(x: dots[i].x - 1.5, y: dots[i].y - 1.5, width: 3, height: 3)), with: .color(tint.opacity(0.4 * strong)))
                    }
                }
            }
        }.accessibilityHidden(true)
    }
}

/// The website's moving line of skills. A touch or the button stops it; each name opens where it was used.
struct Marquee: View {
    let items: [(String, String?)]
    let tap: (String?) -> Void
    @State private var stopped = false
    @State private var width: CGFloat = 1
    @State private var base = 0.0
    @State private var began = Date.now
    @GestureState private var pull: CGFloat?
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.accessibilityVoiceOverEnabled) private var voice
    private func spot(_ d: Date) -> CGFloat { let x = base + (stopped || pull != nil ? 0 : d.timeIntervalSince(began) * 32) - Double(pull ?? 0), w = Double(width); return CGFloat(-(x.truncatingRemainder(dividingBy: w) + w).truncatingRemainder(dividingBy: w)) }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(T("Core skills")).font(.headline).accessibilityAddTraits(.isHeader); Spacer()
                if !calm && !voice { Button(T(stopped ? "Start moving" : "Stop moving"), systemImage: stopped ? "play.fill" : "pause.fill") { hold(); stopped.toggle(); Feel.tick() }.labelStyle(IconBox()).font(.footnote).foregroundStyle(P.sub).buttonStyle(.plain) }
            }.padding(.leading, 20).padding(.trailing, 10)
            if calm || voice { ScrollView(.horizontal) { row.padding(.horizontal, 16) }.scrollIndicators(.hidden) } else {
                TimelineView(.animation(paused: stopped && pull == nil)) { t in
                    Color.clear.frame(height: 46).overlay(alignment: .leading) { HStack(spacing: 8) { row.onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 + 8 }; row }.fixedSize().offset(x: spot(t.date)) }
                }.environment(\.layoutDirection, .leftToRight).clipped()
                    .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.06), .init(color: .black, location: 0.94), .init(color: .clear, location: 1)], startPoint: .leading, endPoint: .trailing))
                    .simultaneousGesture(DragGesture(minimumDistance: 10).updating($pull) { v, s, _ in s = v.translation.width }.onChanged { _ in if pull == nil { hold() } }.onEnded { v in base -= Double(v.translation.width); began = .now })
            }
        }
    }
    private func hold() { if !stopped { base += Date.now.timeIntervalSince(began) * 32 }; began = .now }
    private var row: some View {
        HStack(spacing: 8) { ForEach(items, id: \.0) { n, s in
            Button { Feel.tap(); tap(s) } label: { Text(T(n)).font(.subheadline.weight(.medium)).lineLimit(1).fixedSize().padding(.horizontal, 16).frame(height: 44).background(P.card, in: .capsule).overlay(Capsule().strokeBorder(P.line)) }.buttonStyle(CardPress())
        } }.dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}
