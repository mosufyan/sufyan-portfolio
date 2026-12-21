import ActivityKit
import AppIntents
import Foundation

/// A live voice talk with the assistant, shown on the Lock Screen and in the Dynamic Island. Nothing else uses the island.
nonisolated struct TalkAttributes: ActivityAttributes {
    /// `waiting`: a change needs the owner's OK. What it is stays off the Lock Screen.
    struct ContentState: Codable, Hashable { var muted: Bool; var waiting = false }
    var startedAt: Date
}

/// What the island's buttons do. The running call sets these; the system runs both intents inside the app.
@MainActor enum TalkLink {
    static var mute: (() async -> Void)?
    static var end: (() async -> Void)?
    /// Removes an island left behind by a call that no longer exists.
    static func clear() async { for a in Activity<TalkAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) } }
}
nonisolated struct TalkMuteIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Mute or unmute the talk"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult { if let f = await TalkLink.mute { await f() } else { await TalkLink.clear() }; return .result() }
}
nonisolated struct TalkEndIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "End the talk"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult { if let f = await TalkLink.end { await f() }; await TalkLink.clear(); return .result() }
}
