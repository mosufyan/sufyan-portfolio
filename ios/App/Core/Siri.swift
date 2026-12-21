import AppIntents
import CoreSpotlight
import SwiftUI

// iOS runs these away from the main thread unless told otherwise; the app's data must only be touched on it.
struct AskIntent: AppIntent {
    static let title: LocalizedStringResource = "Ask about Mohammed"
    static let description = IntentDescription("Answers a question about Mohammed Sufyan's work, skills and certificates.")
    @Parameter(title: "Question", requestValueDialog: "What would you like to know?") var question: String
    static var parameterSummary: some ParameterSummary { Summary("Ask \(\.$question)") }
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        guard Site.shared.on("enablePortfolioChat") else { return .result(dialog: "The assistant is turned off right now.", view: AnswerCard(q: question, a: "")) }
        guard !LiveChat.shared.id.isEmpty else {
            AppLink.request("ask/" + (question.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""))
            return .result(dialog: "Open the app and confirm your email once. Your question is waiting there.", view: AnswerCard(q: question, a: ""))
        }
        let r = try await API.shared.post("/api/chat/ask", ["question": question, "visitorId": API.visitorID, "sessionId": LiveChat.shared.id, "locale": ReplyLanguage.visitor.id], headers: LiveChat.shared.head)
        // Charts and code cannot be spoken, so Siri reads the words only.
        let words = r.answer.string.replacingOccurrences(of: "```[\\s\\S]*?```", with: "", options: .regularExpression).replacingOccurrences(of: "[*_#`]", with: "", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
        return .result(dialog: "\(words)", view: AnswerCard(q: question, a: words))
    }
}
struct AnswerCard: View {
    let q: String; let a: String
    var body: some View { VStack(alignment: .leading, spacing: 8) { HStack { BrandMark(size: 28, amber: Prefs.shared.amber); Text(q).font(.headline) }; if !a.isEmpty { Text(a).font(.callout).lineLimit(8) } }.padding().frame(maxWidth: .infinity, alignment: .leading) }
}

struct PlayIntent: AppIntent {
    static let title: LocalizedStringResource = "Play a game"
    static let description = IntentDescription("Opens one of the arcade games.")
    static let openAppWhenRun = true
    @Parameter(title: "Game") var game: GameEntity
    static var parameterSummary: some ParameterSummary { Summary("Play \(\.$game)") }
    @MainActor func perform() async throws -> some IntentResult { Router.shared.open("game/" + game.id); return .result() }
}
struct GameEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "Game" }
    static let defaultQuery = GameQuery()
    let id: String; let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct GameQuery: EntityStringQuery {
    @MainActor private func all() -> [GameEntity] { Site.shared.playable.map { GameEntity(id: $0.id, name: $0.title) } }
    @MainActor func entities(for ids: [String]) async throws -> [GameEntity] { all().filter { ids.contains($0.id) } }
    @MainActor func entities(matching s: String) async throws -> [GameEntity] { all().filter { $0.name.localizedCaseInsensitiveContains(s) } }
    @MainActor func suggestedEntities() async throws -> [GameEntity] { all() }
}

// Owner requests. The phone must be unlocked by its owner, and every change is confirmed out loud first.
private func ownerReady() throws { guard OwnerSession.shared.signedIn else { throw APIError(message: "Open the owner space and sign in first.") } }
/// Silence is not an answer: say so when the website could not be reached.
private func reached(_ s: OwnerStore, _ rest: Bool = true) throws { guard rest && !s.chatsUnknown else { throw APIError(message: "I could not reach the website. Try again in a moment.") } }
struct WaitingIntent: AppIntent {
    static let title: LocalizedStringResource = "Who is waiting to talk"
    static let description = IntentDescription("For the owner: says who is waiting in live chat and which messages need a reply.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        try ownerReady(); let s = OwnerStore.shared; await s.load(); try reached(s, s.problem.isEmpty)
        let live = s.waiting, mail = s.open
        var says = live.isEmpty ? "Nobody is in live chat." : live.count == 1 ? "\(live[0].visitorName.string) is waiting in live chat." : "\(live.count) people are waiting in live chat."
        if !mail.isEmpty { says += mail.count == 1 ? " One message needs a reply, from \(mail[0].senderName.string)." : " \(mail.count) messages need a reply. The latest is from \(mail[0].senderName.string)." }
        return .result(dialog: "\(says)", view: WaitingCard(live: live.prefix(3).map { ($0.sessionId.string, $0.visitorName.string, $0.messages.array.last?["text"].string ?? "") }, count: mail.count))
    }
}
struct WaitingCard: View {
    let live: [(String, String, String)]; let count: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(live, id: \.0) { c in HStack(spacing: 12) { Initials(name: c.1); VStack(alignment: .leading) { Text(c.1).font(.headline); Text(c.2).font(.subheadline).foregroundStyle(.secondary).lineLimit(2) } } }
            if count > 0 { Label("\(count) to answer", systemImage: "envelope").font(.subheadline) }
            Link(destination: URL(string: "sufyan://owner/inbox")!) { Text("Open inbox").font(.headline).frame(maxWidth: .infinity, minHeight: 44).background(P.tint, in: .capsule).foregroundStyle(P.on) }
        }.padding()
    }
}
struct ReplyIntent: AppIntent {
    static let title: LocalizedStringResource = "Reply in live chat"
    static let description = IntentDescription("For the owner: replies to the person who is waiting in live chat.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Reply", requestValueDialog: "What should I say?") var text: String
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        try ownerReady(); let s = OwnerStore.shared; await s.loadChats(); try reached(s)
        guard let c = s.waiting.first else { return .result(dialog: "Nobody is waiting in live chat.") }
        try await requestConfirmation(actionName: .send, dialog: "Send “\(text)” to \(c.visitorName.string)?")
        try await s.say(c.sessionId.string, text)
        return .result(dialog: "Sent to \(c.visitorName.string).")
    }
}
struct OnlineIntent: AppIntent {
    static let title: LocalizedStringResource = "Set my online status"
    static let description = IntentDescription("For the owner: shows you as online or away in live chat.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Online") var on: Bool
    static var parameterSummary: some ParameterSummary { Summary("Set online to \(\.$on)") }
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog { try ownerReady(); try await OwnerStore.shared.setOnline(on); return .result(dialog: on ? "You are online. Visitors can start a live chat." : "You are away.") }
}
enum SiteSwitch: String, AppEnum {
    case enableArcade, enablePortfolioChat, enableVoiceRealtime, enableBooking, enableRoleFit, enableLiveChat, enableAnnouncements
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "Site feature" }
    static var caseDisplayRepresentations: [SiteSwitch: DisplayRepresentation] { [.enableArcade: "Arcade", .enablePortfolioChat: "Assistant", .enableVoiceRealtime: "Live voice", .enableBooking: "Book a call", .enableRoleFit: "Role fit check", .enableLiveChat: "Live chat", .enableAnnouncements: "News"] }
}
struct SwitchIntent: AppIntent {
    static let title: LocalizedStringResource = "Turn a site feature on or off"
    static let description = IntentDescription("For the owner: changes what visitors can use on the site.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Feature") var feature: SiteSwitch
    @Parameter(title: "On") var on: Bool
    static var parameterSummary: some ParameterSummary { Summary("Set \(\.$feature) to \(\.$on)") }
    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        try ownerReady(); let s = OwnerStore.shared; if !s.settings.exists { await s.load() }
        let n = OwnerStore.label(feature.rawValue); try await requestConfirmation(dialog: "Turn \(n) \(on ? "on" : "off") for every visitor?")
        try await s.save([feature.rawValue: on]); return .result(dialog: "\(n) is now \(on ? "on" : "off").")
    }
}

struct SufyanShortcuts: AppShortcutsProvider {
    static let shortcutTileColor: ShortcutTileColor = .blue
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskIntent(), phrases: ["Ask \(.applicationName) a question", "Ask \(.applicationName)", "Ask \(.applicationName) about his work"], shortTitle: "Ask a question", systemImageName: "sparkles")
        AppShortcut(intent: WaitingIntent(), phrases: ["Ask \(.applicationName) who is waiting to talk", "Who is waiting on \(.applicationName)", "Check my \(.applicationName) inbox"], shortTitle: "Who is waiting", systemImageName: "person.2.wave.2")
        AppShortcut(intent: ReplyIntent(), phrases: ["Reply on \(.applicationName)", "Answer the chat on \(.applicationName)"], shortTitle: "Reply in chat", systemImageName: "arrowshape.turn.up.left")
        AppShortcut(intent: OpenPlaceIntent(), phrases: ["Open \(\.$place) in \(.applicationName)", "Show \(\.$place) in \(.applicationName)"], shortTitle: "Open a screen", systemImageName: "square.grid.2x2")
        AppShortcut(intent: PlayIntent(), phrases: ["Play \(\.$game) in \(.applicationName)", "Play a game in \(.applicationName)"], shortTitle: "Play a game", systemImageName: "gamecontroller")
        AppShortcut(intent: OnlineIntent(), phrases: ["Set my status on \(.applicationName)"], shortTitle: "Online or away", systemImageName: "circle.fill")
        AppShortcut(intent: SwitchIntent(), phrases: ["Change a feature on \(.applicationName)"], shortTitle: "Site features", systemImageName: "switch.2")
    }
}

/// Case studies, certificates, skills and games show up in iPhone search.
enum Spotlight {
    static func index() {
        let s = Site.shared
        func item(_ link: String, _ title: String, _ text: String, _ words: [String] = []) -> CSSearchableItem {
            let a = CSSearchableItemAttributeSet(contentType: .content); a.title = T(title); a.contentDescription = T(text); a.keywords = words + ["Mohammed Sufyan"]
            return CSSearchableItem(uniqueIdentifier: link, domainIdentifier: "site", attributeSet: a)
        }
        let all = s.openCases.map { item("case/" + $0.id, $0.title, $0.problem, $0.stack) } + s.certs.map { item("cert/" + $0.id, $0.title, $0.issuer, $0.skills) }
            + s.disciplines.map { item("skills", $0.title, $0.description, $0.technologies) } + s.playable.map { item("game/" + $0.id, $0.title, $0.blurb) }
        let i = CSSearchableIndex.default()
        i.deleteSearchableItems(withDomainIdentifiers: ["site"]) { _ in i.indexSearchableItems(all) }
        SufyanShortcuts.updateAppShortcutParameters()
    }
}
