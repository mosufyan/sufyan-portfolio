import SwiftUI

/// The language an assistant answers in. The owner decides which ones are offered, as on the website.
@Observable final class ReplyLanguage {
    static let visitor = ReplyLanguage(owner: false), mine = ReplyLanguage(owner: true)
    private let owner: Bool
    private var picked: String?
    private var key: String { owner ? "ownerReplyLanguage" : "replyLanguage" }
    private init(owner: Bool) { self.owner = owner; picked = UserDefaults.standard.string(forKey: owner ? "ownerReplyLanguage" : "replyLanguage") }
    private var settings: JSON { let s = owner ? OwnerStore.shared.settings : Site.shared.settings; return s.chatVoiceLocalesEnabled.exists ? s : Site.shared.settings }
    private var enabled: [String] { Core.shared.call("voice", "sanitizeEnabledVoiceLocales", settings.chatVoiceLocalesEnabled.strings).strings }
    var all: [JSON] { Core.shared.call("voice", "listPublicVoiceLocales", enabled).array }
    /// The person's choice if it is still offered. Visitors otherwise get the app's language, then the owner's default.
    var id: String { Self.pick([picked, owner ? nil : Lang.shared.id], enabled, settings.chatVoiceLocaleDefault.string) }
    static func pick(_ wanted: [String?], _ enabled: [String], _ fallback: String) -> String {
        if let hit = wanted.compactMap({ $0 }).first(where: enabled.contains) { return hit }
        return Core.shared.call("voice", "sanitizeVoiceLocaleDefault", fallback, enabled).string
    }
    var name: String { all.first { $0.id.string == id }?.nativeLabel.string ?? "English (US)" }
    func set(_ new: String) { picked = new; UserDefaults.standard.set(new, forKey: key) }
}

struct ReplyLanguagePicker: View {
    let language: ReplyLanguage
    var body: some View {
        if language.all.count > 1 {
            Picker(T("Reply language"), systemImage: "globe", selection: Binding { language.id } set: { language.set($0); Feel.tap() }) {
                ForEach(language.all, id: \.id.string) { Text($0.nativeLabel.string).tag($0.id.string) }
            }
        }
    }
}
