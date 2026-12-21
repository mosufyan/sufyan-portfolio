import SwiftUI

enum AppTab: String, Hashable { case home, work, arcade, connect, search }
enum Route: Hashable {
    case role(Int), caseStudy(String), experience, skills, certs, cert(String), awards, award(String), recs, education, news
    case cv, cvSections, cvAnalytics, architecture, flow(String), terminal, language, booking, message, roleFit, howTo(String), settings, about, share
}
enum Cover: Identifiable, Hashable {
    case assistant, voice, liveChat, game(String), demo(String), ownerDoor, ownerVoice
    var id: String { "\(self)" }
}

/// Where the person is. Deep links, Siri, widgets and notifications all come through `open`.
@Observable final class Router {
    static let shared = Router()
    var tab: AppTab = .home
    var paths: [AppTab: [Route]] = [:]
    var cover: Cover?
    var sheet: Route?
    var owner = false
    var ownerTab = "today"
    var inboxPick = "All"
    var ownerPath: [OwnerRoute] = []
    var question: String?

    /// Screens with their own input keep the bottom of the screen to themselves.
    var quiet: Bool { switch paths[tab]?.last { case .terminal, .message, .roleFit, .booking, .cv: true; default: false } }
    func path(_ t: AppTab) -> Binding<[Route]> { Binding { self.paths[t] ?? [] } set: { self.paths[t] = $0 } }
    func push(_ r: Route) { Feel.tap(); paths[tab, default: []].append(r) }
    /// One section straight to another, so Back still leads to the list.
    func swap(_ r: Route) { var p = paths[tab] ?? []; if p.isEmpty { p = [r] } else { p[p.count - 1] = r }; paths[tab] = p }
    func show(_ t: AppTab, _ r: Route...) { cover = nil; sheet = nil; owner = false; tab = t == .arcade && Site.shared.playable.isEmpty ? .home : t; paths[t] = r }
    /// Only games the owner offers open from a link.
    private func play(_ id: String, _ c: Cover) { show(.arcade); if Site.shared.playable.contains(where: { $0.id == id }) { cover = c } }
    func ask(_ q: String? = nil) { question = q; cover = .assistant }

    func open(_ url: URL) {
        guard url.scheme == "sufyan" || (url.scheme == "https" && ["mohammedsufyan.com", "www.mohammedsufyan.com"].contains(url.host()?.lowercased() ?? "")) else { return }
        let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let skills = q.filter { $0.name == "skill" }.compactMap(\.value)
        if !skills.isEmpty { SkillsScreen.start = Set(skills.prefix(6).map { String($0.prefix(80)) }); show(.work, .skills); return }
        if q.contains(where: { $0.name == "cv" }) { CvConfig.shared.take(q); show(.work, .cv); return }
        let parts = ([url.scheme == "sufyan" ? url.host() ?? "" : ""] + url.pathComponents).filter { !$0.isEmpty && $0 != "/" }
        open(parts.joined(separator: "/"))
    }
    func open(_ name: String) {
        let p = name.split(separator: "/").map(String.init), a = p.count > 1 ? p[1] : ""
        switch p.first ?? "home" {
        case "work": show(.work)
        case "arcade": show(.arcade)
        case "connect": show(.connect)
        case "search": show(.search)
        case "role": show(.home, .role(Int(a) ?? 0))
        case "case": show(.work, .caseStudy(a))
        case "experience": show(.work, .experience)
        case "skills": show(.work, .skills)
        case "certs": show(.work, .certs)
        case "cert": show(.work, .certs, .cert(a))
        case "awards": show(.work, .awards)
        case "recs": show(.work, .recs)
        case "education": show(.work, .education)
        case "news": show(.home, .news)
        case "share": show(.connect, .share)
        case "cv": show(.work, .cv)
        case "architecture": show(.work, .architecture)
        case "flow": show(.work, .architecture, .flow(a))
        case "terminal": show(.search, .terminal)
        case "settings": show(.home, .settings)
        case "language": show(.home, .settings, .language)
        case "book": show(.connect, .booking)
        case "message": show(.connect, .message)
        case "rolefit": show(.connect, .roleFit)
        case "howto": show(.arcade, .howTo(a))
        case "game": play(a, .game(a))
        case "demo": play(a, .demo(a))
        case "ask": show(.home); ask(a.removingPercentEncoding?.isEmpty == false ? a.removingPercentEncoding : nil)
        case "voice": show(.home); cover = .voice
        case "talk": break // back to the call that is already on screen
        case "chat": show(.home); cover = .liveChat
        case "owner":
            cover = nil; sheet = nil
            if OwnerSession.shared.unlocked { owner = true } else { cover = .ownerDoor }
            let t = ["today", "inbox", "insights", "controls"]
            ownerTab = t.contains(a) ? a : "today"
            let key = p.dropFirst(2).joined(separator: "/")
            ownerPath = a == "chat" ? [.chat(key)] : a == "message" ? [.message(key)] : a == "list" ? [.contentList(key)] : a == "edit" ? [.editItem(p.count > 2 ? p[2] : "", p.count > 3 ? p[3] : "")] : a == "settings" ? [.settings(key)] : OwnerRoute(named: a).map { [$0] } ?? []
            if let r = ownerPath.first { ownerTab = r.tab }
        default: show(.home)
        }
    }
}
