import AppIntents
import Foundation

/// The places Siri, Shortcuts, Control Center and the Action button can open. Shared so a control can open the app directly.
nonisolated enum AppPlace: String, AppEnum {
    case ask, voice, chat, message, book, cv, work, arcade, architecture, rolefit
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "Screen" }
    static var caseDisplayRepresentations: [AppPlace: DisplayRepresentation] {
        [.ask: "Assistant", .voice: "Voice", .chat: "Live chat", .message: "Message", .book: "Book a call", .cv: "CV", .work: "Work", .arcade: "Arcade", .architecture: "Architecture", .rolefit: "Role fit check"]
    }
}
nonisolated struct OpenPlaceIntent: AppIntent {
    static let title: LocalizedStringResource = "Open a screen"
    static let description = IntentDescription("Opens a part of Mohammed Sufyan's portfolio.")
    static let openAppWhenRun = true
    @Parameter(title: "Screen") var place: AppPlace
    init() {}
    init(_ p: AppPlace) { place = p }
    static var parameterSummary: some ParameterSummary { Summary("Open \(\.$place)") }
    func perform() async throws -> some IntentResult { AppLink.request(place.rawValue); return .result() }
}
nonisolated enum AppLink {
    static let name = Notification.Name("open-link")
    static func request(_ s: String) {
        AppGroup.defaults.set(s, forKey: "open")
        Task { @MainActor in NotificationCenter.default.post(name: name, object: nil) }
    }
    static func take() -> String? { defer { AppGroup.defaults.removeObject(forKey: "open") }; return AppGroup.defaults.string(forKey: "open") }
}
/// Words the widgets show. The app saves them in the chosen language.
nonisolated enum WidgetWords {
    static let all = ["in software and data security", "Nobody is waiting for a reply", "person waiting for a reply", "people waiting for a reply", "Play Packet Runner", "Your best", "Talking with the assistant", "Needs your OK", "Nothing changes until you confirm in the app.", "Review", "Muted", "Mute", "Unmute", "End", "Career", "Inbox", "Arcade", "Open chat"]
    static func t(_ s: String) -> String { AppGroup.defaults.dictionary(forKey: "words")?[s] as? String ?? s }
}
