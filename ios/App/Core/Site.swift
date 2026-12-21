import SwiftUI

struct Role: Codable, Hashable { var role, period, location: String; var employmentType, domain, proofMetric, recognitionBadge: String?; var highlights, technologies: [String] }
struct Company: Codable, Hashable { var company, companyTag, tenure, location: String; var roles: [Role] }
struct Cert: Codable, Hashable, Identifiable { var id, title, issuer, issueDate: String; var expiryDate, credentialId, credentialUrl: String?; var category: String; var skills: [String] }
struct Award: Codable, Hashable, Identifiable { var id, title, organization, date, category, description: String; var associatedWith: String? }
struct Rec: Codable, Hashable, Identifiable { var id, author, role, date, relationship, relationshipType, quote: String; var featured: Bool? }
struct Discipline: Codable, Hashable, Identifiable { var id, title, status, description: String; var technologies: [String]; var level: Double }
struct Point: Codable, Hashable { var title, detail: String }
struct Stage: Codable, Hashable { var emoji, label, hint, tone: String }
struct Decision: Codable, Hashable { var choice, why, tradeoff: String }
struct CaseStudy: Codable, Hashable, Identifiable {
    var id, title, employer, period, problem, situation, approach, role, outcome: String
    var challenges, delivered: [Point]; var boundary: String; var stack, flow: [String]; var stages: [Stage]
    var flowchart, sequence, architecture: String; var scale, availability: [Point]; var failure: String
    var decisions: [Decision]; var security: [Point]; var impact: [String]
}
struct News: Codable, Hashable, Identifiable { var id, date, title, summary: String; var badge, linkUrl: String? }
struct School: Codable, Hashable { var degree, field, institution, period, grade, location, details: String }
struct Integration: Codable, Hashable, Identifiable { var id, name, category, usedFor, securesHow: String; var layer, statusKey: String? }
struct Flow: Codable, Hashable, Identifiable { var id, title, chart: String }
struct GameInfo: Codable, Hashable, Identifiable {
    struct Key: Codable, Hashable { var keys: [String]; var action: String }
    struct Touch: Codable, Hashable { var gesture, action: String }
    struct Legend: Codable, Hashable { var swatch, glyph, label: String }
    struct How: Codable, Hashable { var goal: String; var legend: [Legend]; var keyboard: [Key]; var touch: [Touch]; var scoring: [String]; var tip: String }
    var id, title, blurb, minutes: String; var cap: Int; var how: How
}

/// One role placed on the career trace.
struct CareerRole: Identifiable, Hashable {
    let id: Int; let company: String; let role: Role; let start: Int; let months: Int
    var key: String { company.contains("Cisco") ? "cisco" : company.contains("HCL") ? "hcl" : "tcs" }
    var shortCompany: String { key == "cisco" ? "Cisco Systems" : key == "hcl" ? "HCLTech" : "Tata Consultancy Services" }
    var current: Bool { role.period.localizedCaseInsensitiveContains("present") }
    /// "Aug 2026 to now", translated as one date range.
    var dates: String { plainDates(role.period) }
}

func plainDates(_ p: String) -> String {
    let range = p.components(separatedBy: " · ")[0]
    if Lang.shared.id.hasPrefix("en") { return range.replacingOccurrences(of: " — ", with: " to ").replacingOccurrences(of: "Present", with: "now") }
    return T(range)
}

/// All the portfolio's content, plus the owner's live edits when they can be reached.
@Observable final class Site {
    static let shared = Site()
    private(set) var raw: JSON
    private(set) var companies: [Company] = []
    private(set) var career: [CareerRole] = []
    private(set) var certs: [Cert] = []
    private(set) var awards: [Award] = []
    private(set) var recs: [Rec] = []
    private(set) var disciplines: [Discipline] = []
    private(set) var cases: [CaseStudy] = []
    private(set) var news: [News] = []
    private(set) var games: [GameInfo] = []
    private(set) var settings: JSON
    private(set) var festiveSettings = JSON([String: Any]())
    private(set) var records: [String: Int] = [:]
    private(set) var turnstileKey = ""
    private(set) var isLive = false
    let schools: [School]
    let flows: [Flow]
    let integrations: [Integration]
    var person: JSON { raw.person }

    private init() {
        let data = Core.shared.siteData()
        schools = data.education.decode([School].self) ?? []
        flows = data.flows.decode([Flow].self) ?? []
        integrations = data.integrations.decode([Integration].self) ?? []
        games = data.games.decode([GameInfo].self) ?? []
        // Until the owner's live switches load, show everything the app can do. The server still decides.
        var s = data.defaultSettings.dict
        s["enableArcade"] = true; s["enableBooking"] = true; s["enableVoiceAgent"] = true; s["enableVoiceRealtime"] = true
        settings = JSON(s)
        if Firestore.configured, !API.sample { // the last switches this phone saw
            if let t = UserDefaults.standard.string(forKey: "live.settings"), JSON(text: t).exists { settings = Self.remembered(JSON(text: t)) }
            if let t = UserDefaults.standard.string(forKey: "live.festive"), JSON(text: t).exists { festiveSettings = JSON(text: t) }
        }
        raw = data
        apply(companies: raw.experience.decode([Company].self) ?? [])
        certs = raw.certifications.decode([Cert].self) ?? []
        awards = raw.awards.decode([Award].self) ?? []
        recs = raw.recommendations.decode([Rec].self) ?? []
        disciplines = raw.disciplines.decode([Discipline].self) ?? []
        cases = raw.caseStudies.decode([CaseStudy].self) ?? []
        news = raw.announcements.decode([News].self) ?? []
    }

    private func apply(companies c: [Company]) {
        companies = c
        var out: [CareerRole] = []
        for comp in c { for r in comp.roles {
            let (s, e) = Self.months(r.period)
            out.append(CareerRole(id: out.count, company: comp.company, role: r, start: s, months: max(1, e - s + 1)))
        } }
        career = out
        let spans = out.sorted { $0.start < $1.start }.map { CareerSpan(start: $0.start, months: $0.months, company: $0.key) }
        AppGroup.defaults.set(try? JSONEncoder().encode(spans), forKey: "career")
        AppGroup.defaults.set(careerLength, forKey: "careerLabel")
    }

    /// Month numbers counted from December 2013.
    static func months(_ period: String) -> (Int, Int) {
        let names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
        func index(_ s: String) -> Int {
            let p = s.trimmingCharacters(in: .whitespaces).lowercased().split(separator: " ")
            guard p.count == 2, let m = names.firstIndex(of: String(p[0].prefix(3))), let y = Int(p[1]) else {
                let c = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: .now)
                return (c.year! - 2013) * 12 + c.month! - 12
            }
            return (y - 2013) * 12 + m - 11
        }
        let sides = period.components(separatedBy: " · ")[0].components(separatedBy: "—")
        return (index(sides[0]), index(sides.last ?? ""))
    }
    /// "12 years, 10 months", from the same dates the website uses.
    var careerLength: String {
        let cal = Calendar(identifier: .gregorian)
        func d(_ y: Int, _ m: Int, _ day: Int) -> Date { cal.date(from: DateComponents(year: y, month: m, day: day))! }
        let total = [(d(2013, 12, 26), d(2019, 8, 31)), (d(2019, 9, 5), d(2026, 8, 24)), (d(2026, 8, 25), .now)]
            .reduce(0) { $0 + (cal.dateComponents([.month], from: $1.0, to: $1.1).month ?? 0) }
        return "\(total / 12) years, \(total % 12) months"
    }

    func on(_ key: String) -> Bool { settings[key].bool && !(settings.incidentMode.bool && Self.pausedInIncident.contains(key)) }
    private static let pausedInIncident: Set = ["enablePortfolioChat", "enableLiveChat", "enableVoiceAgent", "enableVoiceRealtime", "enableContactForm", "enableCvDownloads", "enableBooking", "enableRoleFit", "enableTerminal", "enableAnnouncements", "enableResumeStudio", "enableDigitalCard"]
    var playable: [GameInfo] {
        guard settings.enableArcade.bool else { return [] }
        let ids = Set(settings.arcadeGamesEnabled.strings), first = settings.arcadeFeaturedGame.string
        let list = games.filter { ids.contains($0.id) }
        return list.filter { $0.id == first } + list.filter { $0.id != first }
    }
    var openCases: [CaseStudy] {
        guard on("enableCaseStudies") else { return [] }
        let ids = Set(settings.caseStudiesEnabled.strings)
        return cases.filter { ids.contains($0.id) }
    }
    var festival: JSON {
        Self.forcedFestival ?? Core.shared.activeFestival(festiveSettings)
    }
    private static let forcedFestival: JSON? = UserDefaults.standard.string(forKey: "festival").flatMap { id in
        Core.shared.festivalWindows().first { $0.id.string == id }.map { f in
            var d = f.dict; d["banner"] = true; d["title"] = f.title.string.replacingOccurrences(of: "{year}", with: "2027"); return JSON(d) }
    }

    /// The server's live word on which sections ask for an email code. The website reads the same address, and it needs no Firebase setup.
    func loadHumanCheck() async {
        guard let a = try? await API.shared.get("/api/access-config") else { return }
        turnstileKey = a.turnstileSiteKey.string
        if !API.sample { access = Self.switches(a); let s = withAccess(settings); if s != settings { settings = s } }
    }
    @ObservationIgnored private var access: [String: Bool] = [:]
    /// Only real yes or no answers count, so a missing or broken one leaves the lock on.
    static func switches(_ a: JSON) -> [String: Bool] {
        Dictionary(uniqueKeysWithValues: ["requireOtpForArchitecture", "requireOtpForCaseStudies", "requireOtpForRoleFit", "requireOtpForCv", "requireOtpForChat", "requireOtpForContact", "enablePortfolioArchitecture", "enableCaseStudies"]
            .compactMap { k in (a[k].raw as? Bool).map { (k, $0) } })
    }
    /// Switches kept from the last visit, with every email-code lock on: only a fresh answer may open one.
    static func remembered(_ s: JSON) -> JSON { JSON(s.dict.filter { !$0.key.hasPrefix("requireOtp") }) }
    private func withAccess(_ s: JSON) -> JSON { JSON(s.dict.merging(access) { _, b in b }) }
    /// Pull the owner's latest edits. Failures keep what is already on the phone.
    func refresh() async {
        if let r = try? await API.shared.get("/api/arcade/records") {
            records = Core.shared.call("misc", "parseArcadeRecords", r.raw ?? [:]).dict.compactMapValues { ($0 as? NSNumber)?.intValue }
        }
        await refreshSettings()
        guard Firestore.configured, !API.sample else { return }
        let fs = Firestore.shared
        if let docs = try? await fs.published("announcements") {
            let shown = docs.filter { Core.shared.call("ann", "isAnnouncementPubliclyVisible", $0.raw ?? [:]).bool }
            if let n = JSON(shown.map { $0.raw ?? [:] }).decode([News].self), !n.isEmpty { news = n }
        }
        await refreshContent()
    }

    /// The switches and themes shared with the website. Kept on the phone, so the next launch starts from them.
    func refreshSettings() async {
        await loadHumanCheck()
        guard Firestore.configured, !API.sample else { return }
        let fs = Firestore.shared
        if let s = try? await fs.document("portfolio_settings/public") {
            let new = withAccess(Core.shared.call("gov", "mergePublicPortfolioSettings", s.raw ?? [:])); isLive = true
            if new != settings { settings = new }
            UserDefaults.standard.set(new.encoded, forKey: "live.settings")
        }
        if let f = try? await fs.document("portfolio_settings/festive") { if f != festiveSettings { festiveSettings = f }; UserDefaults.standard.set(f.encoded, forKey: "live.festive") }
    }
    /// While the app is open, a change made on the website shows here within half a minute.
    func keepUp() async {
        var n = 0
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(30)); if Task.isCancelled { return }
            n += 1; if n % 10 == 0 { await refresh() } else { await refreshSettings() }
        }
    }

    func refreshContent() async {
        func rows(_ col: String, kept: Bool = false) async throws -> [JSON] {
            if API.sample { return (trial[col] ?? [:]).values.map { JSON($0) } }
            return kept ? try await Firestore.shared.kept(col) : try await Firestore.shared.list(col)
        }
        guard let hideDocs = try? await rows("portfolio_seed_hides") else { return }
        let hides = Core.shared.call("cloud", "seedHidesFromDocs", hideDocs.map { $0.raw ?? [:] })
        func merged<T: Decodable>(_ col: String, _ from: String, _ merge: String, _ t: T.Type) async -> [T]? {
            guard let docs = try? await rows(col, kept: true) else { return nil }
            let cloud = docs.map { Core.shared.call("cloud", from, $0.id.string, $0.raw ?? [:]).raw ?? [:] }
            return Core.shared.call("merge", merge, cloud, hides[col].raw ?? []).decode([T].self)
        }
        if let c = await merged("portfolio_certifications", "cloudCertificationFromDoc", "mergeCertifications", Cert.self) { certs = c }
        if let a = await merged("portfolio_awards", "cloudAwardFromDoc", "mergeAwards", Award.self) { awards = a }
        if let r = await merged("portfolio_recommendations", "cloudRecommendationFromDoc", "mergeRecommendations", Rec.self) { recs = r }
        if let d = await merged("portfolio_disciplines", "cloudDisciplineFromDoc", "mergeDisciplines", Discipline.self) { disciplines = d }
        if let docs = try? await rows("portfolio_experience") {
            let cloud = Core.shared.call("cloud", "cloudExperienceFromDocs", docs.map { ["id": $0.id.string, "data": $0.raw ?? [:]] })
            if let c = Core.shared.call("merge", "applyExperienceOverrides", raw.experience.raw ?? [], cloud.raw ?? [:]).decode([Company].self) { apply(companies: c) }
        }
    }

    /// Sample data only: the owner's edits, kept until the app closes, so trying them looks like the real thing.
    @ObservationIgnored private var trial: [String: [String: [String: Any]]] = [:]
    func tryOut(_ col: String, _ id: String, _ d: [String: Any]?) async { trial[col, default: [:]][id] = d.map { $0.merging(["id": id]) { a, _ in a } }; await refreshContent() }

    /// Owner edits show at once on this phone.
    func setSettings(_ s: JSON) { settings = s }
    func setFestive(_ s: JSON) { festiveSettings = s }
}
