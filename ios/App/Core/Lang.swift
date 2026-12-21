import SwiftUI
import WidgetKit

struct SiteLocale: Codable, Hashable, Identifiable {
    let id, label, nativeLabel, ownerName: String
    let rtl: Bool
}

/// The app's language. Uses the website's dictionaries plus a small one for app-only words.
@Observable final class Lang {
    static let shared = Lang()
    let all: [SiteLocale] = Core.shared.siteData().locales.decode([SiteLocale].self) ?? []
    private(set) var id = "en-US"
    @ObservationIgnored private var cache: [String: String] = [:]

    private init() {
        let saved = UserDefaults.standard.string(forKey: "locale")
        let wanted = saved.map { [$0] } ?? Locale.preferredLanguages
        for w in wanted {
            if let hit = all.first(where: { $0.id.lowercased() == w.lowercased() }) ?? all.first(where: { $0.id.prefix(2) == w.prefix(2) }) {
                load(hit.id); return
            }
        }
    }

    var current: SiteLocale { all.first { $0.id == id } ?? all[0] }
    var locale: Locale { Locale(identifier: id) }

    func set(_ new: String) {
        UserDefaults.standard.set(new, forKey: "locale")
        UserDefaults.standard.set([new], forKey: "AppleLanguages") // system sheets and widgets follow
        load(new)
    }

    private func load(_ new: String) {
        var entries: [String: String] = [:]
        for file in ["dict-\(new)", "app-\(new)"] {
            if let u = Bundle.main.url(forResource: file, withExtension: "json"), let d = try? Data(contentsOf: u),
               let m = try? JSONDecoder().decode([String: String].self, from: d) { entries.merge(m) { _, b in b } }
        }
        Core.shared.loadDictionary(new, JSON(entries).encoded)
        cache = [:]
        id = new
        AppGroup.defaults.set(Dictionary(uniqueKeysWithValues: WidgetWords.all.map { ($0, t($0)) }), forKey: "words")
        WidgetCenter.shared.reloadAllTimelines()
    }

    func t(_ s: String) -> String {
        if id == "en-US" { return s }
        if let hit = cache[s] { return hit }
        let out = Core.shared.tr(s)
        cache[s] = out
        return out
    }
}

/// Translate an English string into the chosen language.
/// The owner space stays in English, like the website's console.
func T(_ s: String) -> String { Router.shared.owner ? s : Lang.shared.t(s) }
