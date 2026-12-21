import SwiftUI

/// One running game: the website's rules hold the state, this holds the latest snapshot.
@Observable final class GameModel {
    let info: GameInfo
    let demo: Bool
    private(set) var s = JSON(nil)
    private(set) var over = false
    var paused = false { didSet { if paused && !oldValue { away = .now } else if !paused && oldValue, let a = away { begun = begun.map { $0 + Date.now.timeIntervalSince(a) }; away = nil } } }
    var started = false { didSet { if started && !oldValue && realtime { began() } } }
    @ObservationIgnored private var begun: Date?
    @ObservationIgnored private var away: Date?
    private func began() { if !demo { begun = .now; Visits.shared.played(info.id) } }
    private(set) var beaten: Int?
    var extra: [String: Any] = [:]
    @ObservationIgnored var last: Date?
    @ObservationIgnored private var wait = 0.0
    @ObservationIgnored private let calm = UIAccessibility.isReduceMotionEnabled
    /// Games that run on a clock.
    var realtime: Bool { ["packet-runner", "firewall-defender", "container-tetris", "pipeline-snake", "oncall-hero", "code-typer"].contains(info.id) }
    var score: Int { s.score.exists ? s.score.int : s.total.int }

    init(_ i: GameInfo, demo: Bool) { info = i; self.demo = demo; restart() }
    func restart() {
        var x = extra; x["now"] = now
        if info.id == "techle", !demo, extra["practice"] == nil { x["save"] = JSON(text: UserDefaults.standard.string(forKey: "techle") ?? "null").raw ?? NSNull() }
        s = Core.shared.startGame(info.id, calm: calm, x); over = false; beaten = nil; last = nil; paused = false; wait = 0; begun = nil; started = demo || !realtime
        check()
        if !realtime && !over { began() }
    }
    var now: Double { let t = Date.now.timeIntervalSince1970; return info.id == "terminal-ctf" ? t : t * 1000 }
    func act(_ a: String, _ p: [String: Any] = [:]) {
        guard !over, !paused else { return }
        #if SPEEDTEST
        let t0 = CACurrentMediaTime(); defer { SpeedTest.took(CACurrentMediaTime() - t0) }
        #endif
        #if DEBUG
        let old = s; defer { if Probe.on && !demo { Probe.note(a, old, s) } }
        #endif
        let r = Core.shared.act(info.id, a, p); if r.exists { s = r }; check()
    }
    /// Advance by the time since the last frame.
    func frame(_ t: Date, _ p: [String: Any] = [:]) -> Double {
        defer { last = t }
        guard let l = last, !over, !paused, started else { return 0 }
        let dt = min(120, t.timeIntervalSince(l) * 1000); guard dt > 0 else { return 0 }
        if demo {
            wait -= dt
            if realtime && info.id != "code-typer" { act("auto", ["dt": dt]) } else if wait <= 0 { act("auto", ["now": now]); wait = s.delay.exists ? s.delay.double : 1300 }
        } else if realtime { act("step", p.merging(["dt": dt]) { _, b in b }) }
        return dt
    }
    private func check() {
        guard !over, s.over.bool || s.done.bool || s.phase.string == "done" else { return }
        over = true
        guard !demo else { return }
        if let b = begun { Visits.shared.finished(info.id, seconds: Int(Date.now.timeIntervalSince(b)), score: min(score, info.cap)); begun = nil }
        beaten = Best.save(info.id, min(score, info.cap))
        beaten != nil ? Feel.good() : Feel.thud()
        Sound.shared.play(beaten != nil ? 520 : 300, to: beaten != nil ? 1040 : 120, ms: 420)
    }
}

struct World { let top, bottom, glow: UInt32; let icon: String }
extension GameInfo {
    static let worlds: [String: World] = [
        "packet-runner": World(top: 0x04101c, bottom: 0x0b3550, glow: 0x22d3ee, icon: "hexagon.fill"), "firewall-defender": World(top: 0x070414, bottom: 0x321463, glow: 0xff4d5e, icon: "shield.lefthalf.filled"),
        "container-tetris": World(top: 0x0b0718, bottom: 0x241a52, glow: 0x8b72f0, icon: "square.grid.3x3.fill"), "pipeline-snake": World(top: 0x02120b, bottom: 0x063b22, glow: 0x2bc48a, icon: "point.bottomleft.forward.to.point.topright.scurvepath.fill"),
        "oncall-hero": World(top: 0x070b18, bottom: 0x3a0f1e, glow: 0xff4d5e, icon: "bell.badge.fill"), "scale-it": World(top: 0x04101f, bottom: 0x0d315c, glow: 0x22d3ee, icon: "cube.transparent.fill"),
        "code-typer": World(top: 0x14081e, bottom: 0x4a1647, glow: 0xf9a8d4, icon: "keyboard.fill"), "techle": World(top: 0x080c1a, bottom: 0x14304a, glow: 0x2bc48a, icon: "character.square.fill"),
        "phish-or-legit": World(top: 0x0c1020, bottom: 0x123b3a, glow: 0x10b981, icon: "envelope.badge.shield.half.filled.fill"), "trace-hunt": World(top: 0x0b0b16, bottom: 0x4a2f05, glow: 0xfbbf24, icon: "magnifyingglass"),
        "query-lab": World(top: 0x06101c, bottom: 0x10406a, glow: 0x3b82f6, icon: "cylinder.split.1x2.fill"), "least-privilege": World(top: 0x0c0a16, bottom: 0x4a3408, glow: 0xfbbf24, icon: "key.fill"),
        "regex-relay": World(top: 0x100818, bottom: 0x4b1552, glow: 0xe879f9, icon: "asterisk"), "merge-conflict": World(top: 0x0a0d1c, bottom: 0x3a1f5c, glow: 0xa78bfa, icon: "arrow.triangle.merge"),
        "recall-or-reject": World(top: 0x041414, bottom: 0x0b4a46, glow: 0x2dd4bf, icon: "doc.text.magnifyingglass"), "terminal-ctf": World(top: 0x030a06, bottom: 0x0c3a1e, glow: 0x4ade80, icon: "flag.fill")]
    var world: World { Self.worlds[id] ?? World(top: 0x06080d, bottom: 0x10202b, glow: 0x22d3ee, icon: "gamecontroller.fill") }
    var glow: Color { Color(hex: world.glow) }
}

struct GameHost: View {
    let id: String
    var demo = false
    @State private var m: GameModel?
    @State private var helping = false
    @Environment(\.scenePhase) private var phase
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        ZStack {
            if let m {
                LinearGradient(colors: [Color(hex: m.info.world.top), Color(hex: m.info.world.bottom)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
                if m.over && !demo { GameResult(m: m, close: { dismiss() }).transition(.opacity.combined(with: .scale(scale: 1.04))) } else {
                    VStack(spacing: 0) { bar(m); GameBoard(m: m).frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity, alignment: .top).allowsHitTesting(!demo); if demo { demoTag(m) } }
                    if m.paused { pause(m) }
                }
                #if DEBUG
                if Probe.on { Color.clear.frame(width: 2, height: 2).accessibilityElement().accessibilityIdentifier("probe").accessibilityLabel(Probe.read(m.s)).allowsHitTesting(false).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading) }
                #endif
            }
        }
        .foregroundStyle(P.snow).environment(\.colorScheme, .dark).tint(m?.info.glow).dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .animation(.snappy(duration: 0.3), value: m?.over).animation(.snappy(duration: 0.2), value: m?.paused)
        .persistentSystemOverlays(.hidden).statusBarHidden(false).defersSystemGestures(on: m?.realtime == true && !demo ? .all : [])
        .onAppear { if m == nil, let i = Site.shared.games.first(where: { $0.id == id }) { m = GameModel(i, demo: demo) } }
        .onChange(of: phase) { _, p in if p != .active, let m, !m.over { m.paused = true } }
        .onDisappear { Sound.shared.stop() }
        .sheet(isPresented: $helping) { NavigationStack { HowToScreen(id: id, inGame: true) }.environment(\.plainPage, true).presentationDetents([.large]).preferredColorScheme(.dark) }
    }
    private func head(_ m: GameModel) -> (String, String) {
        let s = m.s
        switch id {
        case "firewall-defender": return (m.score.formatted(), T("Wave") + " \(s.wave.int)")
        case "container-tetris": return (m.score.formatted(), T("Level") + " \(s.level.int)")
        case "pipeline-snake": return (m.score.formatted(), T("Length") + " \(s.snake.array.count)")
        case "oncall-hero": let t = Int((s.timeLeft.double / 1000).rounded(.up)); return ("\(t / 60):" + String(format: "%02d", t % 60), m.score.formatted() + " " + T("points"))
        case "scale-it": return (s.info.name.string, s.info.rps.int.formatted() + " " + T("requests a second"))
        case "techle": return ("Techle", T(s.daily.bool ? "Word of the day" : "Practice"))
        case "terminal-ctf": return (m.score.formatted(), T("Mission") + " " + T("\(s.mission.int + 1) of \(s.missions.int)"))
        case "packet-runner": return (m.score.formatted(), T("Best") + " " + Best.of(id).formatted())
        case "code-typer": return (m.score.formatted(), T("Points"))
        default: return (m.score.formatted(), T("\(min(s.index.int + 1, s.total.int)) of \(s.total.int)"))
        }
    }
    private func bar(_ m: GameModel) -> some View {
        let h = head(m)
        return HStack {
            round("Close", "xmark") { dismiss() }
            Spacer()
            VStack(spacing: 0) { Text(verbatim: h.0).font(.title.bold().monospacedDigit()).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText()); Text(verbatim: h.1).font(.footnote).opacity(0.85) }.accessibilityElement(children: .combine)
            Spacer()
            round("Pause", "pause.fill") { m.paused = true; Feel.tap() }
        }.padding(.horizontal, 16).padding(.top, 6).padding(.bottom, 10) // phones with a Home button have no gap under the clock
    }
    private func round(_ t: String, _ i: String, _ f: @escaping () -> Void) -> some View { Button(T(t), systemImage: i, action: f).labelStyle(IconBox(size: 44)).font(.system(size: 16, weight: .semibold)).glassEffect(.regular.interactive(), in: .circle).buttonStyle(.plain) }
    private func pause(_ m: GameModel) -> some View {
        VStack(spacing: 12) {
            Text(T("Paused")).font(.largeTitle.bold()).padding(.bottom, 8)
            Button(T("Keep playing")) { m.last = nil; m.paused = false }.buttonStyle(BigStyle(fill: m.info.glow, ink: P.night))
            Button(T("Start again")) { m.restart() }.buttonStyle(BigStyle(fill: .white.opacity(0.16), ink: .white))
            Button(T("How to play")) { helping = true }.buttonStyle(BigStyle(fill: .white.opacity(0.16), ink: .white))
            Button(T("Leave game")) { dismiss() }.frame(minHeight: 44).foregroundStyle(.white)
        }.padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).background(.ultraThinMaterial).background(P.night.opacity(0.5))
    }
    private func demoTag(_ m: GameModel) -> some View {
        HStack { Label(T("Demo"), systemImage: "play.circle.fill").font(.headline); Spacer(); Button(T("Play it yourself")) { Router.shared.cover = nil; later { Router.shared.cover = .game(id) } }.font(.headline).foregroundStyle(P.night).padding(.horizontal, 18).frame(minHeight: 44).background(m.info.glow, in: .capsule) }.padding(12).padding(.leading, 8).glassEffect(.regular, in: .capsule).padding(.horizontal, 16).padding(.vertical, 8)
    }
}

/// The clock lives here so every board gets the same time step.
struct GameBoard: View {
    let m: GameModel
    var body: some View {
        TimelineView(.animation(paused: m.paused || m.over || (!m.realtime && !m.demo))) { t in
            Group {
                switch m.info.id {
                case "packet-runner": RunnerBoard(m: m, t: t.date)
                case "firewall-defender": DefenderBoard(m: m, t: t.date)
                case "container-tetris": TetrisBoard(m: m, t: t.date)
                case "pipeline-snake": SnakeBoard(m: m, t: t.date)
                case "oncall-hero": OncallBoard(m: m, t: t.date)
                case "code-typer": TyperBoard(m: m, t: t.date)
                default: PuzzleBoard(m: m).onChange(of: t.date) { _, d in _ = m.frame(d) }
                }
            }
        }
    }
}

/// The website's arcade spotlight: a real game playing itself, moving on to the next one by itself.
struct GameSpotlight: View {
    let games: [GameInfo]
    @State private var m: GameModel?
    @State private var stopped = UIAccessibility.isReduceMotionEnabled
    @State private var seen = false
    @Environment(\.scenePhase) private var phase
    @Environment(\.dynamicTypeSize) private var type
    /// Boards are drawn at this size, then scaled to the card, so a preview looks exactly like the game.
    private static let tall: [String: CGFloat] = ["oncall-hero": 1.5, "scale-it": 1.55, "code-typer": 1.52, "terminal-ctf": 1.32, "phish-or-legit": 1.32, "merge-conflict": 1.32]
    private static func box(_ id: String) -> CGSize { let k = tall[id] ?? 1; return CGSize(width: 440 * k, height: 430 * k) }
    private var covered: Bool { Router.shared.cover != nil || Router.shared.sheet != nil || Router.shared.owner || Router.shared.tab != .arcade || !(Router.shared.paths[.arcade] ?? []).isEmpty }
    private var resting: Bool { stopped || !seen || covered || phase != .active }
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Label(T(stopped ? "Demo paused" : "Demo playing"), systemImage: "circle.fill").font(.footnote.bold()).imageScale(.small).foregroundStyle(.white).padding(.horizontal, 12).frame(minHeight: 30).background(Color(hex: stopped ? 0x475569 : 0xbe123c), in: .capsule)
                Spacer()
                Button { stopped.toggle() } label: { Label(T(stopped ? "Play demo" : "Pause demo"), systemImage: stopped ? "play.fill" : "pause.fill").font(.subheadline.weight(.semibold)).padding(.horizontal, 16).frame(minHeight: 44).background(P.soft, in: .capsule) }.buttonStyle(.plain).foregroundStyle(P.tint)
            }.padding(.horizontal, 14).padding(.vertical, 10).lineLimit(1).minimumScaleFactor(0.7).dynamicTypeSize(...DynamicTypeSize.xxLarge)
            if let m {
                Button { Router.shared.cover = .game(m.info.id) } label: {
                    let box = Self.box(m.info.id)
                    Color.clear.aspectRatio(box, contentMode: .fit).overlay {
                        GeometryReader { g in
                            ZStack {
                                LinearGradient(colors: [Color(hex: m.info.world.top), Color(hex: m.info.world.bottom)], startPoint: .top, endPoint: .bottom)
                                GameBoard(m: m).id(m.info.id)
                            }
                            .frame(width: box.width, height: box.height).clipped()
                            .scaleEffect(g.size.width / box.width, anchor: .topLeading)
                        }
                    }.clipped().foregroundStyle(P.snow).environment(\.colorScheme, .dark).tint(m.info.glow).dynamicTypeSize(.large).allowsHitTesting(false)
                        // An open foldable is far wider than tall: keep the whole preview on one screen.
                        .frame(maxWidth: 460 * box.width / box.height).frame(maxWidth: .infinity)
                        .background(LinearGradient(colors: [Color(hex: m.info.world.top), Color(hex: m.info.world.bottom)], startPoint: .top, endPoint: .bottom))
                }.buttonStyle(.plain).contentShape(.rect)
                    .accessibilityElement(children: .ignore).accessibilityLabel(T("Play") + " " + m.info.title).accessibilityAddTraits(.isButton)
                // At the largest text sizes Play goes under the name, so the name keeps the full width.
                let row = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14)) : AnyLayout(HStackLayout(spacing: 12))
                row {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(verbatim: m.info.title).font(.title2.bold())
                        Text(T(m.info.blurb)).font(.subheadline).foregroundStyle(P.sub)
                        if Best.of(m.info.id) > 0 { Text(T("Best") + " " + Best.of(m.info.id).formatted()).font(.footnote.weight(.semibold)).foregroundStyle(P.tint) }
                    }
                    if !type.isAccessibilitySize { Spacer(minLength: 0) }
                    Button { Router.shared.cover = .game(m.info.id) } label: { Text(T("Play")).font(.headline).foregroundStyle(P.on).padding(.horizontal, 22).frame(minHeight: 48).background(P.tint, in: .capsule) }.buttonStyle(PressStyle())
                }.padding(18)
                strip(m)
            }
        }
        .background(P.card).clipShape(.rect(cornerRadius: 32)).overlay(RoundedRectangle(cornerRadius: 32).strokeBorder(P.line))
        .onScrollVisibilityChange(threshold: 0.35) { seen = $0 }
        .onAppear { if m == nil, let f = games.first(where: { $0.id == UserDefaults.standard.string(forKey: "preview") }) ?? games.first { show(f) } }
        .onChange(of: resting, initial: true) { _, r in m?.paused = r; m?.last = nil; Feel.hushed = !r }
        // A played game and its preview share the same rules, so the preview starts afresh afterwards.
        .onChange(of: covered) { _, c in if !c { m?.restart(); m?.paused = resting } }
        .onDisappear { m?.paused = true; Feel.hushed = false }
        .task(id: (m?.info.id ?? "") + "\(resting)") {
            guard !resting, games.count > 1, let id = m?.info.id else { return }
            try? await Task.sleep(for: .seconds(14))
            if !Task.isCancelled, let i = games.firstIndex(where: { $0.id == id }) { withAnimation(.smooth(duration: 0.4)) { show(games[(i + 1) % games.count]) } }
        }
        .onChange(of: m?.over) { _, o in if o == true { m?.restart(); m?.paused = resting } }
    }
    private func show(_ g: GameInfo) { let n = GameModel(g, demo: true); n.paused = resting; m = n }
    private func strip(_ m: GameModel) -> some View {
        ScrollViewReader { r in
            ScrollView(.horizontal) {
                HStack(spacing: 10) {
                    ForEach(games) { g in
                        let on = g.id == m.info.id
                        Button { withAnimation(.smooth(duration: 0.3)) { show(g) } } label: {
                            GameArt(id: g.id, small: true).frame(width: 52, height: 52).clipShape(.rect(cornerRadius: 14)).padding(3).overlay(RoundedRectangle(cornerRadius: 17).strokeBorder(on ? P.tint : .clear, lineWidth: 3))
                        }.buttonStyle(PressStyle()).id(g.id).accessibilityLabel(T("Preview") + " " + g.title).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }.padding(.horizontal, 15)
            }.scrollIndicators(.hidden).padding(.bottom, 16).onChange(of: m.info.id, initial: true) { _, id in withAnimation { r.scrollTo(id, anchor: .center) } }
        }
    }
}
struct PuzzleBoard: View {
    let m: GameModel
    var body: some View {
        Group {
            switch m.info.id {
            case "scale-it": ScaleBoard(m: m)
            case "techle": TechleBoard(m: m)
            case "phish-or-legit": PhishBoard(m: m)
            case "trace-hunt": TraceBoard(m: m)
            case "query-lab": QueryBoard(m: m)
            case "least-privilege": PrivilegeBoard(m: m)
            case "regex-relay": RegexBoard(m: m)
            case "merge-conflict": MergeBoard(m: m)
            case "recall-or-reject": RecallBoard(m: m)
            default: CtfBoard(m: m)
            }
        }.allowsHitTesting(!m.demo)
    }
}

struct GameResult: View {
    let m: GameModel
    let close: () -> Void
    @State private var shown = 0
    @State private var t0 = Date.now
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        let won = m.beaten != nil, record = Site.shared.on("showArcadeRecords") ? Site.shared.records[m.info.id] : nil
        ZStack {
            if won && !calm { TimelineView(.animation) { t in Canvas { c, z in confetti(c, z, t.date.timeIntervalSince(t0)) } }.ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true) }
            VStack(spacing: 18) {
                Spacer()
                Canvas { c, z in Art.gem(c, CGPoint(x: z.width / 2, y: z.height / 2), 62, m.info.glow, happy: true) }.frame(height: 160).accessibilityHidden(true)
                Text(T(won ? "New best" : m.s.solved.bool ? "Solved" : "Good run")).font(.title2.weight(.semibold)).foregroundStyle(m.info.glow)
                Text(shown.formatted()).font(.system(size: 76, weight: .heavy).monospacedDigit()).fontWidth(.expanded).minimumScaleFactor(0.5).lineLimit(1).contentTransition(.numericText())
                HStack(spacing: 34) {
                    fact("Your best", Best.of(m.info.id)); if let record { fact("Site record", record) }
                }
                if let l = detail { Text(verbatim: l).multilineTextAlignment(.center).opacity(0.9).padding(.horizontal, 8) }
                Spacer()
                Button(T(m.info.id == "techle" ? "Practice another word" : "Play again")) { if m.info.id == "techle" { m.extra["practice"] = true }; m.restart(); if m.realtime { m.started = false } }.buttonStyle(BigStyle(fill: m.info.glow, ink: P.night))
                HStack(spacing: 10) {
                    ShareLink(item: m.s.share.text ?? "\(m.info.title): \(m.score.formatted())\n\(API.site)/#arcade") { Text(T("Share")) }.buttonStyle(BigStyle(fill: .white.opacity(0.16), ink: .white))
                    Button(T("All games"), action: close).buttonStyle(BigStyle(fill: .white.opacity(0.16), ink: .white))
                }
            }.padding(24)
        }.onAppear { withAnimation(.snappy(duration: 0.9)) { shown = m.score } }
    }
    private var detail: String? {
        let s = m.s
        switch m.info.id {
        case "techle": return s.answer.text.map { T("The word was") + " " + $0.uppercased() }
        case "code-typer": return "\(s.wpm.int) " + T("words a minute") + ", \(Int((s.accuracy.double * 100).rounded()))% " + T("accuracy")
        case "firewall-defender": return "\(s.blocked.int) " + T("attacks blocked") + ", \(s.served.int) " + T("users served")
        case "container-tetris": return "\(s.lines.int) " + T("lines cleared")
        case "pipeline-snake": return s.cause.string == "test" ? T("You hit a failing test.") : s.cause.string == "wall" ? T("You left the pipeline.") : T("You ran into your own changes.")
        case "oncall-hero": return "\(s.resolved.int) " + T("alerts fixed") + ", \(s.outages.int) " + T("outages")
        default: return nil
        }
    }
    private func fact(_ t: String, _ n: Int) -> some View { VStack(spacing: 2) { Text(n.formatted()).font(.title3.bold().monospacedDigit()); Text(T(t)).font(.footnote).opacity(0.85) }.accessibilityElement(children: .combine) }
    private func confetti(_ c: GraphicsContext, _ z: CGSize, _ t: Double) {
        for i in 0..<90 {
            let r = Art.rnd(i), q = Art.rnd(i + 300), d = t * (110 + 130 * q) - 260 * r
            guard d > 0, d < z.height + 30 else { continue }
            var g = c; g.translateBy(x: r * z.width + sin(t * 2 + q * 9) * 22, y: d - 20); g.rotate(by: .radians(t * 4 * (q - 0.5) + r * 6))
            g.fill(Path(roundedRect: CGRect(x: -5, y: -3, width: 10, height: 6 * abs(cos(t * 3 + r * 9)) + 1), cornerRadius: 1.5), with: .color(flowColors[i % flowColors.count]))
        }
    }
}

struct HowToScreen: View {
    let id: String
    var inGame = false
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        if let g = Site.shared.games.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    GameArt(id: id).frame(height: 190).clipShape(.rect(cornerRadius: 30)).accessibilityHidden(true)
                    Text(T(g.how.goal)).font(.title3.weight(.semibold))
                    if !g.how.legend.isEmpty { VStack(alignment: .leading, spacing: 12) { H2("What you will see"); ForEach(g.how.legend, id: \.self) { l in HStack(spacing: 14) { Text(verbatim: l.glyph).font(.headline).frame(width: 38, height: 38).background(P.raised, in: .rect(cornerRadius: 11)).accessibilityHidden(true); Text(T(l.label)) } } } }
                    VStack(alignment: .leading, spacing: 12) { H2("Controls"); ForEach(g.controls, id: \.self) { Label(T($0).replacing("colours", with: "colors"), systemImage: "hand.tap").labelStyle(TopLabel()) } }
                    VStack(alignment: .leading, spacing: 10) { H2("Scoring"); ForEach(g.how.scoring, id: \.self) { Label(T($0), systemImage: "star.fill").labelStyle(TopLabel()) } }
                    Label(T(g.how.tip), systemImage: "lightbulb.fill").labelStyle(TopLabel()).padding(16).frame(maxWidth: .infinity, alignment: .leading).background(P.soft, in: .rect(cornerRadius: 20))
                    if !inGame { Pair { BigButton("Play", icon: "play.fill") { Router.shared.cover = .game(id) }; BigButton("Watch a demo", soft: true) { Router.shared.cover = .demo(id) } } }
                }.padding(20)
            }.foregroundStyle(P.ink).background(P.bg).navigationTitle(g.title).navigationBarTitleDisplayMode(.inline)
                .toolbar { if inGame { ToolbarItem(placement: .confirmationAction) { Button(T("Done"), systemImage: "checkmark") { dismiss() } } } }
        } else { Gone() }
    }
}

extension GameInfo {
    /// How to play on iPhone: the app's own controls where they differ from the website's.
    var controls: [String] {
        switch id {
        case "packet-runner": ["Tap to jump. Swipe down to duck."]
        case "firewall-defender": ["Hold and drag to aim. It fires by itself. Let the green users through."]
        case "oncall-hero": ["Tap a service when it turns red. Leave the healthy ones alone."]
        case "container-tetris": ["Fill a row on any node. Tap to turn, drag to move.", "Swipe down to drop"]
        case "pipeline-snake": ["Swipe to steer. Eat green commits, avoid red tests."]
        case "trace-hunt": ["Tap the span that caused it."]
        case "query-lab": ["Choose filters until only the right rows stay lit."]
        case "least-privilege": ["Grant only what this job needs."]
        case "regex-relay": ["Match the red lines only."]
        case "merge-conflict": ["Choose the code that keeps both changes and passes the test."]
        case "recall-or-reject": ["Keep only the passages that help answer it."]
        default: how.touch.filter { $0.gesture != "button" }.map(\.action)
        }
    }
}

#if SPEEDTEST
import QuartzCore
/// Plays every game on the real phone and writes how smooth each was. Only in a test copy, never in the App Store build.
enum SpeedTest {
    private static var rules: [Double] = []
    static func took(_ s: Double) { rules.append(s * 1000) }
    final class Beat: NSObject { var gaps: [Double] = [], last = 0.0; @objc func tick(_ l: CADisplayLink) { if last > 0 { gaps.append((l.timestamp - last) * 1000) }; last = l.timestamp } }
    static func run() async {
        var out = ""; let file = URL.documentsDirectory.appending(path: "speed.txt")
        UIApplication.shared.isIdleTimerDisabled = true
        for g in Site.shared.games {
            Router.shared.cover = nil; try? await Task.sleep(for: .seconds(1)); Router.shared.cover = .demo(g.id); try? await Task.sleep(for: .seconds(2))
            rules = []; let b = Beat(), l = CADisplayLink(target: b, selector: #selector(Beat.tick)); l.preferredFrameRateRange = .init(minimum: 80, maximum: 120, preferred: 120); l.add(to: .main, forMode: .common)
            let end = Date.now + 6; while Date.now < end { try? await Task.sleep(for: .milliseconds(100)) }
            l.invalidate(); let q = b.gaps.sorted(), r = rules.sorted()
            func at(_ a: [Double], _ k: Double) -> String { a.isEmpty ? "-" : String(format: "%.1f", a[min(a.count - 1, Int(Double(a.count) * k))]) }
            out += "\(g.id): \(Int(Double(q.count) / max(0.001, q.reduce(0, +) / 1000))) fps, frame p95 \(at(q, 0.95)) ms, late \(q.filter { $0 > 20 }.count), rules p50 \(at(r, 0.5)) p95 \(at(r, 0.95)) ms x\(r.count)\n"
            try? out.write(to: file, atomically: true, encoding: .utf8)
        }
        out += "DONE\n"; try? out.write(to: file, atomically: true, encoding: .utf8); Router.shared.cover = nil
    }
}
#endif

#if DEBUG
/// For touch tests only (-probe YES): what each touch really did to the game. Never in the Release build.
enum Probe {
    static let on = UserDefaults.standard.bool(forKey: "probe")
    private static var n: [String: Int] = [:]
    static func note(_ a: String, _ o: JSON, _ s: JSON) {
        if a != "step" { n["act." + a, default: 0] += 1 }
        func up(_ k: String, _ b: Bool) { if b { n[k, default: 0] += 1 } }
        up("jumps", o.lift.double == 0 && s.lift.double > 0); up("ducks", !o.ducking.bool && s.ducking.bool)
        up("shots", s.cooldown.double > o.cooldown.double); up("turns", o.dir.exists && o.dir.string != s.dir.string)
        if s.turretX.exists { n["minX"] = min(n["minX"] ?? 999, s.turretX.int); n["maxX"] = max(n["maxX"] ?? 0, s.turretX.int) }
    }
    static func read(_ s: JSON) -> String {
        var d = s.dict.filter { !["board", "cells", "ghost", "lines", "obstacles", "packets", "beams", "info"].contains($0.key) }
        d["n"] = n; return JSON(d).encoded
    }
}
#endif
