import Foundation

enum OwnerRoute: Hashable {
    case message(String), chat(String), download(String), assistant, cvAnalytics, speed, arcade, incident, content, contentList(String), editItem(String, String)
    case languages, festive, locks, ai, alerts, delegates, audit, backup, profile, settings(String)
    init?(named n: String) {
        let m: [String: OwnerRoute] = ["assistant": .assistant, "cv": .cvAnalytics, "speed": .speed, "arcade": .arcade, "incident": .incident, "content": .content, "languages": .languages, "festive": .festive, "locks": .locks, "ai": .ai, "alerts": .alerts, "delegates": .delegates, "audit": .audit, "backup": .backup, "profile": .profile]
        guard let r = m[n] else { return nil }; self = r
    }
    var tab: String { switch self { case .message, .chat: "inbox"; case .cvAnalytics, .download, .speed, .arcade: "insights"; case .assistant: "today"; default: "controls" } }
}
