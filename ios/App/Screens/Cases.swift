import SwiftUI

struct CaseScreen: View {
    let id: String
    @State private var tab = "Overview"
    private static let tabs = ["Overview", "Architecture", "Scale & availability", "Failure handling", "Design decisions", "Security & impact"]
    var body: some View {
        if let c = Site.shared.openCases.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    VStack(alignment: .leading, spacing: 6) {
                        IconTile(icon: "point.3.connected.trianglepath.dotted", size: 56).padding(.bottom, 8)
                        Text(T(c.title)).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                        Text(T(c.employer) + ", " + plainDates(c.period)).font(.subheadline.weight(.semibold)).foregroundStyle(P.tint)
                    }.panel().padding(.horizontal, 16)
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) { ForEach(Self.tabs, id: \.self) { t in
                            Button(T(t)) { Feel.tick(); tab = t }.font(.subheadline.weight(.semibold)).foregroundStyle(tab == t ? P.on : P.ink).padding(.horizontal, 16).frame(minHeight: 44).background(tab == t ? P.tint : P.raised, in: .capsule).accessibilityAddTraits(tab == t ? .isSelected : [])
                        } }
                    }.scrollIndicators(.hidden).contentMargins(.horizontal, 16)
                    if tab == "Overview" { overview(c) } else if Gate.shared.isOpen(.casestudies) { deep(c) } else { Locked(action: .casestudies) }
                    Text(T(c.boundary)).font(.footnote).foregroundStyle(P.sub).padding(.horizontal, 20)
                }.padding(.top, 4).padding(.bottom, 44).animation(.snappy(duration: 0.25), value: tab)
            }.progressed().background { PageBack() }.navigationBarTitleDisplayMode(.inline)
        } else { Gone() }
    }
    @ViewBuilder private func overview(_ c: CaseStudy) -> some View {
        Group {
            Text(T(c.problem)).font(.title3)
            section("How it works") { Stages(items: c.stages.map { ($0.label, $0.hint) }).panel() }
            section("What made it hard") { points(c.challenges) }
            section("What was delivered") { points(c.delivered) }
            section("My part") { Text(T(c.role)).panel(pad: 18) }
            section("Result") { Label(T(c.outcome), systemImage: "checkmark.seal.fill").labelStyle(TopLabel()).font(.body.weight(.medium)).panel(P.good, pad: 18) }
            section("Built with") { Tags(items: c.stack, open: true) }
        }.padding(.horizontal, 20)
    }
    @ViewBuilder private func deep(_ c: CaseStudy) -> some View {
        switch tab {
        case "Architecture":
            ChartView(source: c.architecture)
            if ReadingMode.deep {
                H2("Sequence").padding(.horizontal, 20)
                ChartView(source: c.sequence)
            }
            Text(T(Site.shared.raw.caseStudyPatternNote.string)).font(.footnote).foregroundStyle(P.sub).padding(.horizontal, 20)
        case "Scale & availability":
            section("How it scales") { points(c.scale) }.padding(.horizontal, 20)
            section("How it stays available") { points(c.availability) }.padding(.horizontal, 20)
        case "Failure handling":
            H2("What happens when a part fails").padding(.horizontal, 20)
            ChartView(source: c.failure)
        case "Design decisions":
            ForEach(c.decisions, id: \.self) { d in
                VStack(alignment: .leading, spacing: 10) {
                    Text(T(d.choice)).font(.title3.bold())
                    Text(T("Why")).font(.subheadline.weight(.semibold)).foregroundStyle(P.tint); Text(T(d.why))
                    Text(T("Trade-off")).font(.subheadline.weight(.semibold)).foregroundStyle(P.warm); Text(T(d.tradeoff))
                }.panel().padding(.horizontal, 16).rise()
            }
        default:
            section("Security and governance") { points(c.security) }.padding(.horizontal, 20)
            section("Impact") { ForEach(c.impact, id: \.self) { Label(T($0), systemImage: "checkmark").labelStyle(TopLabel()) } }.padding(.horizontal, 20)
        }
    }
    private func section<C: View>(_ t: String, @ViewBuilder _ c: () -> C) -> some View { VStack(alignment: .leading, spacing: 12) { H2(t, icon: Self.icons[t]).rise(); c() }.frame(maxWidth: .infinity, alignment: .leading) }
    private static let icons = ["How it works": "gearshape.2.fill", "What made it hard": "flame.fill", "What was delivered": "shippingbox.fill", "My part": "person.fill", "Result": "flag.checkered", "Built with": "hammer.fill", "How it scales": "arrow.up.right.circle.fill", "How it stays available": "heart.text.square.fill", "Security and governance": "lock.shield.fill", "Impact": "bolt.fill"]
    private func points(_ p: [Point]) -> some View { ForEach(p, id: \.self) { x in VStack(alignment: .leading, spacing: 6) { Text(T(x.title)).font(.headline); Text(T(x.detail)).foregroundStyle(P.sub) }.accessibilityElement(children: .combine).panel(pad: 18).rise() } }
}
struct TopLabel: LabelStyle { func makeBody(configuration c: Configuration) -> some View { HStack(alignment: .firstTextBaseline, spacing: 10) { c.icon.foregroundStyle(P.tint); c.title } } }

struct Locked: View {
    let action: GateAction
    @State private var asking = false
    var body: some View {
        VStack(spacing: 18) {
            ZStack { HexOutline().stroke(P.tint, style: .init(lineWidth: 8, lineJoin: .round)); Image(systemName: "lock.fill").font(.system(size: 34)).foregroundStyle(P.tint) }.frame(width: 110, height: 132).accessibilityHidden(true)
            Text(T(action.title)).font(.title2.bold()).multilineTextAlignment(.center)
            Text(T("Mohammed shares this with real people only. One code opens it until you close the app.")).foregroundStyle(P.sub).multilineTextAlignment(.center)
            BigButton("Email me a code") { asking = true }
        }.padding(.horizontal, 24).padding(.vertical, 12)
            .sheet(isPresented: $asking) { GateForm(action: action) { asking = false }.presentationDragIndicator(.visible) }
    }
}

struct ArchitectureScreen: View {
    private static let layers: [(String, String, UInt32, UInt32, UInt32)] = [
        ("Who connects", "Visitors, search engines, and you as the owner", 0x22b8d6, 0x0f7f99, 0x0a5c70), ("The app", "Portfolio, assistant, role fit, arcade and owner space", 0x8b72f0, 0x5b3fc4, 0x3f2b94),
        ("Edge", "Cloudflare and checks that stop bots", 0xf5b01f, 0xc2570c, 0x8f3d08), ("Cloud Run API", "Security, email codes, chat and insights", 0x2bc48a, 0x0f8a5c, 0x0a6343),
        ("Data", "Firestore, Redis, vector search and sign-in", 0xef5350, 0xb42332, 0x7f1723), ("AI and messaging", "Grok, Claude, Whisper, ElevenLabs and email", 0x22b8d6, 0x0f7f99, 0x0a5c70)]
    private static let names = ["system": "Whole system", "security": "Request security", "otp": "Email codes", "chat": "Chat and search", "ptt": "Push-to-talk", "s2s": "Live voice", "owner-assistant": "Owner assistant", "role-fit": "Role fit", "insights": "Speed and engagement", "arcade": "Arcade", "backup": "Backup and restore"]
    static func name(_ id: String) -> String { names[id] ?? Site.shared.flows.first { $0.id == id }?.title ?? id }
    @State private var picked: Int?
    @State private var open = false
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var group = "All"
    var body: some View {
        Gated(action: .architecture) {
            Screen("Architecture", intro: "How this app and website are built, layer by layer.", section: .architecture) {
                GeometryReader { g in
                    ZStack {
                        ForEach(Array(Self.layers.enumerated()).reversed(), id: \.offset) { i, l in
                            Slab(top: Color(hex: l.2), left: Color(hex: l.3), right: Color(hex: l.4)).frame(width: min(300, g.size.width - 60), height: 126)
                                .opacity(picked == nil || picked == i ? 0.95 : 0.3)
                                .offset(x: picked == i ? 14 : 0, y: CGFloat(i) * (open ? 56 : 10) - (open ? 140 : 25))
                                .animation(calm ? nil : .spring(duration: 0.8, bounce: 0.25).delay(Double(i) * 0.04), value: open)
                                .onTapGesture { Feel.tap(); withAnimation(.spring) { picked = picked == i ? nil : i } }
                        }
                    }.frame(maxWidth: .infinity, maxHeight: .infinity)
                }.frame(height: 430).accessibilityHidden(true).onAppear { open = true }
                Card {
                    ForEach(Array(Self.layers.enumerated()), id: \.offset) { i, l in
                        Button { withAnimation(.spring) { picked = picked == i ? nil : i } } label: {
                            HStack(spacing: 14) {
                                RoundedRectangle(cornerRadius: 5).fill(Color(hex: l.2)).frame(width: 20, height: 20)
                                VStack(alignment: .leading, spacing: 2) { Text(T(l.0)); Text(T(l.1)).font(.subheadline).foregroundStyle(P.sub) }.multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                            }.padding(.horizontal, 16).padding(.vertical, 12)
                        }.buttonStyle(PressStyle())
                    }
                }
                LiveStatus()
                Card("See a flow") { ForEach(Site.shared.flows.reversed()) { f in Row(Self.name(f.id)) { Router.shared.push(.flow(f.id)) } } }
                VStack(alignment: .leading, spacing: 18) {
                    H2("What each service does")
                    let all = Site.shared.integrations, names = Site.shared.raw.integrationCategories
                    let kinds = all.map(\.category).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
                    Chips(items: ["All"] + kinds.map { names[$0].string }, selected: { $0 == group }) { group = $0 }
                    ForEach(all.filter { group == "All" || names[$0.category].string == group }) { s in
                        DisclosureGroup {
                            VStack(alignment: .leading, spacing: 8) { Text(T(s.usedFor)); Label(T(s.securesHow), systemImage: "lock.shield").font(.subheadline).foregroundStyle(P.sub) }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
                        } label: { Text(verbatim: s.name).font(.headline).foregroundStyle(P.ink) }
                    }
                }.padding(.horizontal, 20)
            }.onAppear { API.engagement("architecture_view") }
        }
    }
}

struct Slab: View {
    let top, left, right: Color
    var body: some View {
        Canvas { c, s in
            let t = s.height - 14, w = s.width
            func poly(_ p: [CGPoint]) -> Path { var q = Path(); q.addLines(p); q.closeSubpath(); return q }
            c.fill(poly([.init(x: 0, y: t / 2), .init(x: w / 2, y: t), .init(x: w / 2, y: t + 14), .init(x: 0, y: t / 2 + 14)]), with: .color(left))
            c.fill(poly([.init(x: w, y: t / 2), .init(x: w / 2, y: t), .init(x: w / 2, y: t + 14), .init(x: w, y: t / 2 + 14)]), with: .color(right))
            let face = poly([.init(x: w / 2, y: 1), .init(x: w, y: t / 2), .init(x: w / 2, y: t), .init(x: 0, y: t / 2)])
            c.fill(face, with: .color(top)); c.stroke(face, with: .color(.white.opacity(0.55)), lineWidth: 1.5)
            c.fill(poly([.init(x: w / 2, y: t * 0.24), .init(x: w * 0.76, y: t / 2), .init(x: w / 2, y: t * 0.76), .init(x: w * 0.24, y: t / 2)]), with: .color(.white.opacity(0.22)))
        }
    }
}

struct FlowScreen: View {
    let id: String
    @State private var zoom = 1.0
    @GestureState private var pinch = 1.0
    var body: some View {
        Gated(action: .architecture) {
            if let f = Site.shared.flows.first(where: { $0.id == id }) {
                Screen(ArchitectureScreen.name(id)) {
                    ChartView(source: f.chart).scaleEffect(min(2.5, max(1, zoom * pinch)), anchor: .top)
                        .gesture(MagnifyGesture().updating($pinch) { v, s, _ in s = v.magnification }.onEnded { zoom = min(2.5, max(1, zoom * $0.magnification)) })
                        .onTapGesture(count: 2) { withAnimation(.spring) { zoom = zoom > 1 ? 1 : 1.8 } }
                }
            } else { Gone() }
        }
    }
}
