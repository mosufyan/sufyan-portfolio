import Network
import SwiftUI

/// The website's anonymous counts for the owner's insights: pages, time per section and arcade play.
/// No id is sent. Test builds, and phones the owner has signed in on, are never counted.
final class Visits {
    static let shared = Visits()
    private let d = UserDefaults.standard
    private var claimed: Set<String> = [], seconds: [String: Int] = [:], total: [String: Int] = [:], fresh: Set<String> = []
    private var games: [String: [String: Int]] = [:], opens = 0, newPlayers = 0, skills: [String] = [], lastSkills: Set<String> = []
    private var clock: Task<Void, Never>?
    private var counted = false
    private var allowed: Bool {
        #if DEBUG
        false
        #else
        Site.shared.on("enableSiteTelemetry") && !d.bool(forKey: "ownerDevice")
        #endif
    }
    func ownerHere() { d.set(true, forKey: "ownerDevice") }

    /// Each phone is "first" once per action, and only after the server accepted it.
    func count(_ path: String, _ type: String) {
        guard allowed else { return }
        let first = !(d.stringArray(forKey: "countedActions2") ?? []).contains(type) && claimed.insert(type).inserted
        var body: [String: Any] = ["type": type]
        if first { body["first"] = true }
        if path.contains("engagement"), let r = LiveChat.shared.head["X-Chat-Receipt"] { body["receipt"] = r }
        Task {
            do { _ = try await API.shared.post(path, body); if first { d.set((d.stringArray(forKey: "countedActions2") ?? []) + [type], forKey: "countedActions2") } }
            catch { if first { claimed.remove(type) } }
        }
    }
    func start() {
        if !counted { counted = true; count("/api/telemetry/event", "pageview") }
        guard clock == nil else { return }
        clock = Task { while !Task.isCancelled { try? await Task.sleep(for: .seconds(1)); if !Task.isCancelled { tick() } } }
    }
    func stop() {
        clock?.cancel(); clock = nil
        guard let b = body() else { return }
        reset()
        guard allowed else { return }
        // iOS closes an app that overstays, so the time is given back when it runs out.
        var id = UIBackgroundTaskIdentifier.invalid
        func finish() { if id != .invalid { UIApplication.shared.endBackgroundTask(id); id = .invalid } }
        id = UIApplication.shared.beginBackgroundTask { finish() }
        Task { _ = try? await API.shared.post("/api/telemetry/insights", b); finish() }
    }
    private func tick() {
        let r = Router.shared
        guard !r.owner, r.cover == nil, let s = Self.section(r.tab, r.paths[r.tab]?.last) else { return }
        read(s, 1)
    }
    func read(_ s: String, _ n: Int) {
        let before = total[s] ?? 0
        seconds[s, default: 0] += n; total[s] = before + n
        if before < 2 && before + n >= 2 { fresh.insert(s) }
    }
    static func section(_ t: AppTab, _ r: Route?) -> String? {
        switch r {
        case .experience, .role: "experience"
        case .caseStudy: "case-studies"
        case .skills: "skills"
        case .certs, .cert: "certifications"
        case .awards, .award, .recs: "honors"
        case .education: "education"
        case .booking, .message, .roleFit, .share: "contact"
        case nil: t == .home ? "overview" : t == .connect ? "contact" : nil
        default: nil
        }
    }
    func picked(_ s: Set<String>) { guard !s.isEmpty, s != lastSkills else { return }; lastSkills = s; skills = Array(s.sorted().prefix(6)) }
    func arcadeOpened() { opens += 1 }
    func played(_ id: String) {
        let old = d.stringArray(forKey: "playedGames") ?? []
        games[id, default: [:]]["plays", default: 0] += 1
        if !old.contains(id) { games[id]?["newPlayers"] = 1; if old.isEmpty { newPlayers = 1 }; d.set(old + [id], forKey: "playedGames") }
    }
    func finished(_ id: String, seconds: Int, score: Int) {
        var g = games[id] ?? [:]
        g["finishes", default: 0] += 1; g["seconds", default: 0] += max(0, seconds); g["best"] = max(g["best"] ?? 0, score)
        games[id] = g
    }
    /// What is new since the last report, in the website's own format.
    func body() -> [String: Any]? {
        let parts = Set(seconds.keys).union(fresh).sorted().map { ["id": $0, "seconds": seconds[$0] ?? 0, "viewed": fresh.contains($0)] as [String: Any] }
        guard !parts.isEmpty || !skills.isEmpty || opens > 0 || !games.isEmpty else { return nil }
        var b: [String: Any] = ["device": "mobile", "vitals": [Any](), "sections": parts, "skills": skills]
        if opens > 0 || !games.isEmpty {
            b["arcade"] = ["opens": opens, "newPlayers": newPlayers, "games": games.keys.sorted().map { id in
                var g: [String: Any] = ["id": id]; for k in ["plays", "finishes", "seconds", "newPlayers", "best"] { g[k] = games[id]?[k] ?? 0 }; return g
            }] as [String: Any]
        }
        return b
    }
    func reset() { seconds = [:]; fresh = []; games = [:]; opens = 0; newPlayers = 0; skills = [] }
}

/// Tells people when the phone is offline. The portfolio itself is stored in the app.
@Observable final class Online {
    static let shared = Online()
    private(set) var ok = true
    @ObservationIgnored private let monitor = NWPathMonitor()
    private init() {
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "offline") { ok = false; return }
        #endif
        monitor.pathUpdateHandler = { [weak self] p in let up = p.status != .unsatisfied; Task { @MainActor in self?.ok = up } }
        monitor.start(queue: .global(qos: .utility))
    }
}
struct OfflineNotice: View {
    var body: some View {
        if !Online.shared.ok {
            Label(T("You are offline. This is the saved copy."), systemImage: "wifi.slash").font(.footnote.weight(.medium)).foregroundStyle(Color(hex: 0xfff3d1))
                .padding(.horizontal, 16).padding(.vertical, 9).frame(maxWidth: .infinity).background(Color(hex: 0x4a2f05))
        }
    }
}
