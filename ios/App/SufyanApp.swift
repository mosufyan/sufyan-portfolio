import CoreSpotlight
import SwiftUI

@main
struct SufyanApp: App {
    @Environment(\.scenePhase) private var phase
    init() {
        Alerts.shared.start(); OwnerFiles.clear()
        Task { if TalkLink.end == nil { await TalkLink.clear() } }
    }
    var body: some Scene {
        WindowGroup {
            RootView()
                .onOpenURL { Router.shared.open($0) }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { if let u = $0.webpageURL { Router.shared.open(u) } }
                .onContinueUserActivity(CSSearchableItemActionType) { if let l = $0.userInfo?[CSSearchableItemActivityIdentifier] as? String { Router.shared.open(l) } }
                .onReceive(NotificationCenter.default.publisher(for: AppLink.name)) { _ in if let l = AppLink.take() { Router.shared.open(l) } }
                .task {
                    #if SPEEDTEST
                    if UserDefaults.standard.bool(forKey: "speed") { await SpeedTest.run() }
                    #endif
                    #if DEBUG
                    if let s = UserDefaults.standard.string(forKey: "screen") { // -screen work, for test runs
                        if s.hasPrefix("owner") { _ = await OwnerSession.shared.unlock() }
                        Router.shared.open(s)
                    }
                    if UserDefaults.standard.bool(forKey: "knock"), await Alerts.ask() { // a visitor arrives while the app is closed, for the touch test
                        await OwnerStore.shared.loadChats(); if let c = OwnerStore.shared.waiting.first { Alerts.waiting(c, after: 15) }
                    }
                    #endif
                    if let l = AppLink.take() { Router.shared.open(l) }; await Site.shared.refresh(); Spotlight.index() }
                .task(id: phase == .active) { if phase == .active { await Site.shared.keepUp() } }
                .onChange(of: phase) { _, p in
                    let r = Router.shared
                    if p == .active { Task { await Site.shared.refreshSettings() } }
                    if p == .active { Visits.shared.start() } else if p == .background { Visits.shared.stop() }
                    if p == .active { Shield.hide() } else if r.owner || r.cover == .ownerVoice { Shield.show() }
                    if p == .background { r.owner = false; OwnerSession.shared.lock() } // a live talk goes on, behind Face ID
                }
        }
    }
}

struct RootView: View {
    @State private var router = Router.shared
    @State private var prefs = Prefs.shared
    @State private var lang = Lang.shared
    var body: some View {
        VStack(spacing: 0) { OfflineNotice(); Group { if router.owner { OwnerRoot().onAppear { Visits.shared.ownerHere() } } else { VisitorRoot() } } }
            .foregroundStyle(P.ink).tint(P.tint)
            .environment(\.layoutDirection, lang.current.rtl ? .rightToLeft : .leftToRight)
            .environment(\.locale, lang.locale)
            .preferredColorScheme(prefs.theme.scheme)
            .fullScreenCover(item: $router.cover) { c in
                CoverView(cover: c).environment(\.plainPage, true).foregroundStyle(P.ink).tint(P.tint)
                    .environment(\.layoutDirection, lang.current.rtl ? .rightToLeft : .leftToRight).environment(\.locale, lang.locale)
            }
    }
}

struct VisitorRoot: View {
    @State private var router = Router.shared
    @State private var site = Site.shared
    var body: some View {
        TabView(selection: $router.tab) {
            Tab(T("Home"), systemImage: "house", value: AppTab.home) { stack(.home) { HomeScreen() } }
            Tab(T("Work"), systemImage: "briefcase", value: AppTab.work) { stack(.work) { WorkScreen() } }
            if !site.playable.isEmpty { Tab(T("Arcade"), systemImage: "gamecontroller", value: AppTab.arcade) { stack(.arcade) { ArcadeScreen() } } }
            Tab(T("Connect"), systemImage: "person.text.rectangle", value: AppTab.connect) { stack(.connect) { ConnectScreen() } }
            Tab(value: AppTab.search, role: .search) { stack(.search) { SearchScreen() } }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .onChange(of: router.tab) { _, t in Feel.tick(); if t == .arcade { Visits.shared.arcadeOpened() } }
        .modifier(BottomBar(on: site.on("enablePortfolioChat") && !router.quiet) { AskBar(text: "Ask about Mohammed", ask: { router.ask() }, talk: site.on("enableVoiceAgent") ? { router.cover = .voice } : nil) })
    }
    private func stack<C: View>(_ t: AppTab, @ViewBuilder _ c: () -> C) -> some View {
        NavigationStack(path: router.path(t)) { c().navigationDestination(for: Route.self) { Destination(route: $0).modifier(GrowPage(route: $0)) } }.modifier(GrowSpace())
    }
}

/// Each tab has its own space, so a page grows out of a card on the same tab.
struct GrowSpace: ViewModifier {
    @Namespace private var space
    func body(content: Content) -> some View { content.environment(\.growSpace, space) }
}

/// The glass bar above the tabs. Newer systems can take it away completely on form screens.
struct BottomBar<Bar: View>: ViewModifier {
    let on: Bool
    @ViewBuilder let bar: () -> Bar
    func body(content: Content) -> some View {
        if #available(iOS 26.1, *) { content.tabViewBottomAccessory(isEnabled: on) { bar() } } else { content.tabViewBottomAccessory { if on { bar() } } }
    }
}

struct AskBar: View {
    let text: String; let ask: () -> Void; let talk: (() -> Void)?
    var body: some View {
        HStack(spacing: 0) {
            Button(action: ask) {
                HStack(spacing: 10) { BrandMark(size: 28, amber: Prefs.shared.amber); Text(T(text)).foregroundStyle(P.ink).lineLimit(1); Spacer(minLength: 0) }.contentShape(.rect)
            }
            if let talk { Button(T("Talk"), systemImage: "mic", action: talk).labelStyle(IconBox(size: 44)).font(.system(size: 18, weight: .medium)).foregroundStyle(P.tint) }
        }.padding(.leading, 14).padding(.trailing, 4).buttonStyle(.plain).dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

/// Links, Siri and widgets can ask for something the owner has switched off.
struct TurnedOff: View {
    var close = false
    var body: some View {
        VStack(spacing: 18) {
            Image(systemName: "moon.zzz").font(.system(size: 44, weight: .medium)).foregroundStyle(P.tint).accessibilityHidden(true)
            Text(T("This is turned off right now")).font(.title2.bold()).multilineTextAlignment(.center)
            if close { Button(T("Close")) { Router.shared.cover = nil }.buttonStyle(SoftStyle()).fixedSize() }
        }.padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).background { PageBack() }
    }
}
extension Cover {
    var feature: String? { switch self { case .assistant: "enablePortfolioChat"; case .voice: "enableVoiceAgent"; case .liveChat: "enableLiveChat"; default: nil } }
}
extension Route {
    var feature: String? {
        switch self { case .news: "enableAnnouncements"; case .cv, .cvSections, .cvAnalytics: "enableResumeStudio"; case .architecture, .flow: "enablePortfolioArchitecture"; case .terminal: "enableTerminal"
        case .booking: "enableBooking"; case .message: "enableContactForm"; case .roleFit: "enableRoleFit"; case .share: "enableDigitalCard"; case .caseStudy: "enableCaseStudies"; default: nil }
    }
}

struct CoverView: View {
    let cover: Cover
    var body: some View { if let f = cover.feature, !Site.shared.on(f) { TurnedOff(close: true) } else { page } }
    @ViewBuilder private var page: some View {
        switch cover {
        case .assistant: AssistantScreen()
        case .voice: VoiceScreen(owner: false)
        case .liveChat: LiveChatScreen()
        case .game(let id): GameHost(id: id)
        case .demo(let id): GameHost(id: id, demo: true)
        case .ownerDoor: OwnerDoor()
        case .ownerVoice: VoiceScreen(owner: true)
        }
    }
}

struct Destination: View {
    let route: Route
    var body: some View { if let f = route.feature, !Site.shared.on(f) { TurnedOff() } else { page } }
    @ViewBuilder private var page: some View {
        switch route {
        case .role(let i): RoleScreen(index: i)
        case .caseStudy(let id): CaseScreen(id: id)
        case .experience: ExperienceScreen()
        case .skills: SkillsScreen()
        case .certs: CertsScreen()
        case .cert(let id): CertScreen(id: id)
        case .awards: AwardsScreen()
        case .award(let id): AwardScreen(id: id)
        case .recs: RecsScreen()
        case .education: EducationScreen()
        case .news: NewsScreen()
        case .cv, .cvSections, .cvAnalytics: CvScreen()
        case .architecture: ArchitectureScreen()
        case .flow(let id): FlowScreen(id: id)
        case .terminal: TerminalScreen()
        case .language: LanguageScreen()
        case .booking: BookingScreen()
        case .message: MessageScreen()
        case .roleFit: RoleFitScreen()
        case .howTo(let id): HowToScreen(id: id)
        case .share: ShareScreen()
        case .settings, .about: SettingsScreen()
        }
    }
}
