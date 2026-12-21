import SwiftUI
import UniformTypeIdentifiers

private func go(_ r: OwnerRoute) { Router.shared.ownerPath.append(r) }

/// Saves a change at once and puts the switch back if the save fails.
@Observable final class Saver {
    var note = ""
    var good = false
    var busy = false
    func set(_ c: [String: Any]) { run("Saved.") { try await OwnerStore.shared.save(c) } }
    func run(_ ok: String, _ f: @escaping () async throws -> Void) { busy = true; note = ""; Task { do { try await f(); Feel.good(); note = ok; good = true } catch { note = error.localizedDescription; good = false; Feel.bad() }; busy = false } }
}
private struct Status: View { let v: Saver; var body: some View { if !v.note.isEmpty { Notice(v.note, good: v.good) } } }
private struct Switch: View {
    let key: String; var title: String?; var sub: String?; let v: Saver
    var body: some View { Toggler(title ?? OwnerStore.label(key), sub: sub, on: Binding { OwnerStore.shared.settings[key].bool } set: { on in
        if key.hasPrefix("requireOtp") && !on { Task { if await OwnerSession.confirm("Turn off an email code check") { v.set([key: on]) } } } else { v.set([key: on]) }
    }) }
}

struct OwnerControls: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    var body: some View {
        Screen("Controls") {
            Status(v: v)
            Card("On your site") {
                Switch(key: "enablePortfolioChat", title: "Assistant", v: v); Switch(key: "enableVoiceRealtime", title: "Live voice", v: v); Switch(key: "enableArcade", title: "Arcade", v: v)
                Switch(key: "enableBooking", title: "Book a call", v: v); Switch(key: "enableRoleFit", title: "Role fit check", v: v)
                Row("All visitor features") { go(.settings("features")) }
            }
            Card { Row("Incident mode", sub: "Shows a notice and pauses contact, CV and AI features", value: s.settings.incidentMode.bool ? "On" : "Off") { go(.incident) } }
            Card("Manage") {
                Row("Content", icon: "doc.text") { go(.content) }
                Row("Languages and translations", icon: "character.bubble", value: "\(s.settings.siteLocalesEnabled.array.count)") { go(.languages) }
                Row("Holiday themes", icon: "sparkles") { go(.festive) }
                Row("Availability and booking", icon: "calendar") { go(.settings("availability")) }
                Row("Arcade games", icon: "gamecontroller") { go(.settings("arcade")) }
                Row("Case studies", icon: "briefcase") { go(.settings("cases")) }
                Row("Assistant and voice", icon: "waveform") { go(.settings("assistant")) }
                Row("AI providers", icon: "cpu") { go(.ai) }
            }
            Card("Safety") {
                Row("Email codes and access", icon: "lock") { go(.locks) }; Row("Alerts", icon: "bell") { go(.alerts) }; Row("Helpers", icon: "person.2") { go(.delegates) }
                Row("Activity log", icon: "list.bullet.rectangle") { go(.audit) }; Row("Backup and restore", icon: "externaldrive") { go(.backup) }
            }
            Card { Row("Owner account", icon: "person.crop.circle") { go(.profile) } }
        }
    }
}

struct OwnerSettingsGroup: View {
    let group: String
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var booking = ""
    @State private var status = ""
    var body: some View {
        let t = ["features": "Visitor features", "availability": "Availability and booking", "arcade": "Arcade games", "cases": "Case studies", "assistant": "Assistant and voice"][group] ?? "Settings"
        Screen(t) {
            Status(v: v)
            switch group {
            case "features":
                Card("Talk and contact") { ForEach(["enableContactForm", "enableLiveChat", "enablePortfolioChat", "enableVoiceAgent", "enableVoiceRealtime", "enableBooking", "enableRoleFit"], id: \.self) { Switch(key: $0, v: v) } }
                Card("Content") { ForEach(["enableCvDownloads", "enableResumeStudio", "enableCaseStudies", "enablePortfolioArchitecture", "enableAnnouncements", "showAnnouncementsBadge", "enableDigitalCard", "enableArcade", "enableTerminal"], id: \.self) { Switch(key: $0, v: v) } }
                Card("Website only", footer: "These change the website, not this app.") { ForEach(["enableCommandPalette", "enablePwaInstall", "enableSkillFilter", "enableReadingModes", "enableScrollHud", "enableSiteTelemetry"], id: \.self) { Switch(key: $0, v: v) } }
            case "availability":
                Card("What visitors see") { HStack { Text("Status"); Spacer(); Picker("Status", selection: Binding { s.settings.availabilityStatus.string } set: { v.set(["availabilityStatus": $0]) }) { Text("Open to roles").tag("open"); Text("Advice only").tag("advisory"); Text("Not available").tag("unavailable") }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52); Field("Short note (optional)", text: $status, lines: 2) }
                Card("Book a call", footer: "Use a scheduling link from Google Calendar, Calendly, Cal.com or a similar service.") { Switch(key: "enableBooking", title: "Show the button", v: v); Field("Scheduling link", text: $booking, content: .URL); Switch(key: "requireOtpForBooking", title: "Ask for an email code first", v: v) }
                BigButton("Save", busy: v.busy) {
                    let link = booking.trimmingCharacters(in: .whitespaces)
                    if !link.isEmpty && Core.shared.call("booking", "normalizeBookingUrl", link).string.isEmpty { v.note = "That link is not from a supported scheduling service."; v.good = false; Feel.bad() } else { v.set(["availabilityText": status, "bookingUrl": link]) }
                }.padding(.horizontal, 16).onAppear { booking = s.settings.bookingUrl.string; status = s.settings.availabilityText.string }
            case "arcade":
                Card { Switch(key: "enableArcade", title: "Arcade", v: v); Switch(key: "showArcadeRecords", title: "Show site records", v: v); HStack { Text("Listed first"); Spacer(); Picker("Listed first", selection: Binding { s.settings.arcadeFeaturedGame.string } set: { v.set(["arcadeFeaturedGame": $0]) }) { Text("Usual order").tag(""); ForEach(Site.shared.games) { Text($0.title).tag($0.id) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52) }
                Card("Games visitors can play") { ForEach(Site.shared.games) { g in member("arcadeGamesEnabled", g.id, g.title) } }
            case "cases":
                Card { Switch(key: "enableCaseStudies", title: "Case studies", v: v); Switch(key: "requireOtpForCaseStudies", title: "Ask for an email code first", v: v) }
                Card("Shown to visitors") { ForEach(Site.shared.cases) { c in member("caseStudiesEnabled", c.id, c.title) } }
            default:
                Card("Visitors") { ForEach(["enablePortfolioChat", "enableChatLlm", "enableVoiceAgent", "enableVoiceRealtime", "chatShowSuggestions", "chatOfferLiveAgent"], id: \.self) { Switch(key: $0, v: v) } }
                Card("Limits for each visitor", footer: "These keep AI and voice costs down.") { ForEach([("chatMaxQuestionsPerVisitor", "Questions", 1, 200), ("chatMaxLlmPerVisitor", "AI answers", 0, 100), ("chatMaxLiveSessionsPerVisitor", "Live chats", 0, 50), ("chatMaxVoiceTurnsPerVisitor", "Voice questions", 0, 50), ("chatMaxVoiceRealtimeSessionsPerVisitor", "Live voice calls", 0, 20), ("chatMaxVoiceRealtimeMinutesPerVisitor", "Live voice minutes", 0, 120), ("chatRateWindowHours", "Start over after (hours)", 1, 168)], id: \.0) { k in
                    Stepper(value: Binding { s.settings[k.0].int } set: { v.set([k.0: $0]) }, in: k.2...k.3) { HStack { Text(k.1); Spacer(); Text("\(s.settings[k.0].int)").foregroundStyle(P.sub).monospacedDigit() } }.padding(.horizontal, 16).frame(minHeight: 54) } }
                Card("Voice models", footer: "Leave a box empty to use the built-in choice.") {
                    ForEach([("voiceSttModel", "Hold to talk: transcription", "grok-voice-transcribe-2.0"), ("voiceTtsVoiceId", "Voice", "eve"), ("voiceRealtimeModel", "Live voice", "grok-voice-3.0")], id: \.0) { k in
                        Wording(title: k.1, hint: k.2, text: s.settings[k.0].string) { v.set([k.0: $0.trimmingCharacters(in: .whitespaces)]) }
                    }
                }
                Card("You and your helpers") { Switch(key: "enableOwnerAssistant", v: v); Switch(key: "enableOwnerAssistantForDelegates", v: v) }
                Card("Languages the assistant speaks") { ForEach(Lang.shared.all) { l in member("chatVoiceLocalesEnabled", l.id, l.label, locked: l.id == "en-US") }; HStack { Text("Starts in"); Spacer(); Picker("Starts in", selection: Binding { s.settings.chatVoiceLocaleDefault.string } set: { v.set(["chatVoiceLocaleDefault": $0]) }) { ForEach(Lang.shared.all.filter { s.settings.chatVoiceLocalesEnabled.strings.contains($0.id) }) { Text($0.label).tag($0.id) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52) }
            }
        }
    }
    private func member(_ key: String, _ id: String, _ name: String, locked: Bool = false) -> some View {
        Toggler(name, on: Binding { s.settings[key].strings.contains(id) } set: { on in let now = s.settings[key].strings; v.set([key: on ? now + [id] : now.filter { $0 != id }]) }).disabled(locked)
    }
}

struct OwnerIncident: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var a = ""
    @State private var b = ""
    var body: some View {
        Screen("Incident mode", intro: "Use this if something is wrong. Visitors see your notice, and contact, CV downloads, chat and voice pause.") {
            Status(v: v)
            Card { Toggler("Incident mode", on: Binding { s.settings.incidentMode.bool } set: { on in Task { if await OwnerSession.confirm(on ? "Turn incident mode on" : "Turn incident mode off") { v.set(["incidentMode": on]) } } }); Field("Notice", text: $a, lines: 3) }
            Card("Planned work", footer: "A calmer notice for planned changes. Everything keeps working.") { Switch(key: "maintenanceMode", title: "Show a maintenance notice", v: v); Field("Notice", text: $b, lines: 3) }
            BigButton("Save notices", busy: v.busy) { v.set(["incidentMessage": a, "maintenanceMessage": b]) }.padding(.horizontal, 16)
        }.onAppear { a = s.settings.incidentMessage.string; b = s.settings.maintenanceMessage.string }
    }
}

struct OwnerContent: View {
    var body: some View {
        Screen("Content", intro: "Changes show on the website and in this app.") {
            Card { Row("News", icon: "newspaper", value: "\(OwnerStore.shared.posts.count)") { go(.contentList("news")) }; ForEach(ContentKind.allCases, id: \.self) { k in Row(k.title, icon: ["certs": "rosette", "awards": "trophy", "recs": "quote.bubble", "skills": "square.grid.2x2", "experience": "briefcase"][k.rawValue], value: "\(k.items.count)") { go(.contentList(k.rawValue)) } } }
            Card { Row("Case studies", icon: "doc.richtext") { go(.settings("cases")) } }
        }
    }
}
struct OwnerContentList: View {
    let kind: String
    @State private var find = ""
    var body: some View {
        let k = ContentKind(rawValue: kind), all: [(id: String, title: String, sub: String)] = k?.items.map { ($0.id, $0.title, $0.sub) } ?? OwnerStore.shared.posts.map { ($0.id.string, $0.title.string, $0.date.string + ($0.status.string == "published" ? "" : ", " + $0.status.string)) }
        let list = find.isEmpty ? all : all.filter { ($0.title + $0.sub).localizedCaseInsensitiveContains(find) }
        Screen(k?.title ?? "News") { if k == nil && OwnerStore.shared.posts.isEmpty { StarterNews() } else { Card { ForEach(list, id: \.id) { i in Row(i.title, sub: i.sub) { go(.editItem(kind, i.id)) } } } } }
            .searchable(text: $find, prompt: "Find").toolbar { if k != .experience { Button("Add", systemImage: "plus") { go(.editItem(kind, "")) } } }
    }
}
/// Until the owner adds news, visitors see the built-in items.
struct StarterNews: View {
    @State private var v = Saver()
    var body: some View {
        Status(v: v)
        Card("Built-in news", footer: "Visitors see these until you add your own. Bring them in to edit them.") { ForEach(Site.shared.raw.announcements.array, id: \.id.string) { Row($0.title.string, sub: $0.date.string) } }
        BigButton("Bring in the built-in news", icon: "square.and.arrow.down", busy: v.busy) { v.run("The built-in news is yours to edit now.") { try await OwnerStore.shared.importStarters() } }.padding(.horizontal, 16)
    }
}
struct OwnerEdit: View {
    let kind: String; let id: String
    @State private var f: [String: String] = [:]
    @State private var roles: [JSON] = []
    @State private var featured = false
    @State private var category = "cloud"
    @State private var also: Set<String> = []
    @State private var company = "cisco"
    @State private var keep = true
    @State private var v = Saver()
    @State private var ask = false
    @Environment(\.dismiss) private var dismiss
    private var k: ContentKind? { ContentKind(rawValue: kind) }
    private var fields: [(String, String, Int)] { k?.fields ?? [("title", "Title", 1), ("date", "Date", 1), ("summary", "Summary", 4), ("linkUrl", "Link (optional)", 1)] }
    var body: some View {
        Screen(id.isEmpty ? "New item" : "Edit") {
            Status(v: v)
            Card { ForEach(fields, id: \.0) { x in Field(x.1, text: Binding { f[x.0] ?? "" } set: { f[x.0] = $0 }, content: x.0.lowercased().hasSuffix("url") ? .URL : nil, lines: x.2) } }
            if k == .certs { Card { pick("Area", ["ai": "AI", "cloud": "Cloud", "data": "Data"]) } }
            if k == .recs { Card { pick("Who they are", ["manager": "Manager", "direct_report": "Reported to him", "peer": "Colleague"]); Toggler("Show first", on: $featured) } }
            if k == nil { Card { pick("Status", ["published": "Published", "draft": "Draft", "scheduled": "Scheduled"]); HStack { Text("Label"); Spacer(); Picker("Label", selection: Binding { f["badge"] ?? "" } set: { f["badge"] = $0 }) { ForEach(Site.shared.raw.announcementBadges.array.map { $0.text ?? $0.id.string }, id: \.self) { Text($0).tag($0) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52); if category == "scheduled" { DatePicker("Goes live", selection: Binding { Date(timeIntervalSince1970: (Double(f["scheduledAtMs"] ?? "") ?? Date.now.timeIntervalSince1970 * 1000 + 864e5) / 1000) } set: { f["scheduledAtMs"] = "\($0.timeIntervalSince1970 * 1000)" }).padding(.horizontal, 16).frame(minHeight: 52) } } }
            if k == nil {
                if id.isEmpty && OwnerStore.shared.posts.isEmpty { Card(footer: "The built-in news disappears once you add your own, unless you keep it.") { Toggler("Keep the starter news", on: $keep) } }
                Card("Also publish to", footer: "Adds it there as well. You can edit it later under Content.") {
                    ForEach([("certs", "Certifications"), ("awards", "Awards"), ("skills", "Skill groups"), ("experience", "Experience")], id: \.0) { x in Toggler(x.1, on: Binding { also.contains(x.0) } set: { if $0 { also.insert(x.0) } else { also.remove(x.0) } }) }
                    if also.contains("experience") { HStack { Text("Latest role at"); Spacer(); Picker("Latest role at", selection: $company) { ForEach(ContentKind.experience.items, id: \.id) { Text($0.title).tag($0.id) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52) }
                }
            }
            if k == .experience { ForEach(Array(roles.enumerated()), id: \.offset) { i, _ in role(i) } }
            BigButton("Save", busy: v.busy, action: save).padding(.horizontal, 16)
            if !id.isEmpty && k != .experience { Card { Row("Delete", icon: "trash", chevron: false, color: P.bad) { ask = true } } }
        }.navigationBarTitleDisplayMode(.inline).onAppear(perform: load)
            .confirmationDialog("Delete “\(f["title"] ?? f["author"] ?? "this item")”?", isPresented: $ask, titleVisibility: .visible) { Button("Delete", role: .destructive) { v.run("Deleted.") { if let k { try await OwnerStore.shared.deleteItem(k, id: id) } else { try await OwnerStore.shared.deletePost(id) }; dismiss() } } } message: { Text("It disappears from the website and the app.") }
    }
    private func pick(_ t: String, _ o: [String: String]) -> some View { HStack { Text(t); Spacer(); Picker(t, selection: $category) { ForEach(o.sorted { $0.value < $1.value }, id: \.key) { Text($0.value).tag($0.key) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52) }
    private func role(_ i: Int) -> some View {
        func b(_ key: String, list: Bool = false) -> Binding<String> { Binding { list ? roles[i][key].strings.joined(separator: "\n") : roles[i][key].string } set: { n in var d = roles[i].dict; d[key] = list ? n.components(separatedBy: "\n") as Any : n; roles[i] = JSON(d) } }
        return Card(roles[i].role.string) { Field("Role", text: b("role")); Field("Dates", text: b("period")); Field("Location", text: b("location")); Field("Main result (optional)", text: b("proofMetric")); Field("Highlights, one per line", text: b("highlights", list: true), lines: 5); Field("Technologies, one per line", text: b("technologies", list: true), lines: 3) }
    }
    private func load() {
        guard f.isEmpty else { return }
        let r = k.flatMap { k in k.items.first { $0.id == id }?.raw } ?? OwnerStore.shared.posts.first { $0.id.string == id } ?? JSON([String: Any]())
        for x in fields { f[x.0] = r[x.0].array.isEmpty ? r[x.0].string : r[x.0].strings.joined(separator: "\n") }
        f["badge"] = r.badge.text ?? Site.shared.raw.announcementBadges.array.first.map { $0.text ?? $0.id.string } ?? ""; f["scheduledAtMs"] = r.scheduledAtMs.double > 0 ? r.scheduledAtMs.string : ""
        category = k == .certs ? r.category.text ?? "cloud" : k == .recs ? r.relationshipType.text ?? "peer" : r.status.text ?? "published"
        featured = r.featured.bool; roles = r.roles.array
        if f["date"]?.isEmpty == true { f["date"] = Date.now.formatted(.dateTime.month(.abbreviated).year().locale(Locale(identifier: "en-US"))).uppercased() }
        if k == .skills && id.isEmpty { f["level"] = "90" }
    }
    private func save() {
        var d: [String: Any] = f
        for x in ["skills", "technologies"] where f[x] != nil { d[x] = f[x]!.components(separatedBy: "\n").filter { !$0.isEmpty } }
        switch k { case .certs: d["category"] = category; case .recs: d["relationshipType"] = category; d["featured"] = featured; case .skills: d["level"] = Double(f["level"] ?? "") ?? 90
        case .experience: d["companyKey"] = id; d["roles"] = roles.map { r in var x = r.dict; for l in ["highlights", "technologies"] { x[l] = r[l].strings.filter { !$0.isEmpty } }; return x }
        case nil: d["status"] = category; d["scheduledAtMs"] = category == "scheduled" ? (Double(f["scheduledAtMs"] ?? "") ?? Date.now.timeIntervalSince1970 * 1000 + 864e5) : 0; default: break }
        v.run("Saved.") { if let k { try await OwnerStore.shared.saveItem(k, d, id: id.isEmpty ? nil : id) } else { let o = OwnerStore.shared; try await o.savePost(d, id: id.isEmpty ? nil : id, keepStarters: keep); try await o.alsoPublish(d, to: also, company: company, id: id.isEmpty ? nil : id); also = [] }; if id.isEmpty { dismiss() } }
    }
}

struct OwnerLanguages: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var locale = "hi-IN"
    @State private var find = ""
    @State private var words: [String: String] = [:]
    @State private var edits: [String: String] = [:]
    @State private var missing: [String] = []
    @State private var only = false
    @State private var sure = false
    /// Everything visitors read that the owner can change, as the website lists it.
    private var content: [String: Any] {
        func raw(_ k: ContentKind) -> [Any] { k.items.map { $0.raw.raw ?? [:] } }
        let x = Site.shared.settings
        return ["announcements": Site.shared.news.map { ["title": $0.title, "summary": $0.summary] }, "disciplines": raw(.skills), "experience": raw(.experience), "awards": raw(.awards), "certifications": raw(.certs), "recommendations": raw(.recs), "notices": [x.availabilityText.string, x.maintenanceMessage.string, x.incidentMessage.string]]
    }
    private func count() { missing = Core.shared.call("words", "missing", locale, words, content).strings }
    private func translate() {
        let all = missing
        v.run("Translated. Review the new text below.") {
            for b in Core.shared.call("words", "batches", all).array { let r = try await OwnerSession.shared.api("POST", "/api/owner/i18n/translate", ["locale": locale, "strings": b.strings]); for (k, t) in r.translations.dict { if let t = t as? String, !t.isEmpty { words[k] = t } } }
            count()
        }
    }
    var body: some View {
        let hits = only ? missing : find.count < 2 ? [] : Array(words.keys.filter { $0.localizedCaseInsensitiveContains(find) || (words[$0] ?? "").localizedCaseInsensitiveContains(find) }.sorted().prefix(25))
        Screen("Languages") {
            Status(v: v)
            Card("Visitors can choose") { ForEach(Lang.shared.all) { l in Toggler(l.label, sub: l.nativeLabel, on: Binding { s.settings.siteLocalesEnabled.strings.contains(l.id) } set: { on in let now = s.settings.siteLocalesEnabled.strings; v.set(["siteLocalesEnabled": on ? now + [l.id] : now.filter { $0 != l.id }]) }).disabled(l.id == "en-US") } }
            Card("Correct a translation", footer: "Leave the box empty and save to bring back the built-in text.") {
                HStack { Text("Language"); Spacer(); Picker("Language", selection: $locale) { ForEach(Lang.shared.all.filter { $0.id != "en-US" }) { Text($0.label).tag($0.id) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52)
                if !only { Field("Find English or translated text", text: $find) }
                Toggler("Only missing text", sub: missing.isEmpty ? "Everything visitors read is translated." : "\(missing.count) texts are still in English", on: $only)
            }
            if !missing.isEmpty { BigButton("Translate \(missing.count) missing texts", icon: "sparkles", busy: v.busy, soft: true) { sure = true }.padding(.horizontal, 16).confirmationDialog("Translate \(missing.count) texts now?", isPresented: $sure, titleVisibility: .visible) { Button("Translate") { translate() } } message: { Text("This uses your site's AI provider, which may cost a little.") } }
            ForEach(hits, id: \.self) { e in Card { Text(e).font(.subheadline).foregroundStyle(P.sub).frame(maxWidth: .infinity, alignment: .leading).padding(16); Field("Translation", text: Binding { edits[e] ?? words[e] ?? "" } set: { edits[e] = $0 }, lines: 2); Row("Save", icon: "checkmark", chevron: false) { guard let t = edits[e] else { return }; v.run("Saved. Visitors see it the next time they open the site.") { try await OwnerSession.shared.api("POST", "/api/owner/i18n/override", ["locale": locale, "source": e, "translation": t]); if !t.isEmpty { words[e] = t }; count() } } } }
            if find.count >= 2 && hits.isEmpty { Text("No text matches that.").foregroundStyle(P.sub).padding(.horizontal, 20) }
        }.task(id: locale) { edits = [:]; words = Bundle.main.url(forResource: "dict-" + locale, withExtension: "json").flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode([String: String].self, from: $0) } ?? [:]
            if !API.sample, let d = try? await Firestore.shared.document("site_translations/" + locale) { for (_, x) in d.entries.dict { let j = JSON(x); if let a = j.s.text, let b = j.t.text { words[a] = b } } }
            count() }
    }
}

struct OwnerFestive: View {
    @State private var v = Saver()
    @State private var preview: JSON?
    @State private var f = Core.shared.call("festive", "sanitizeFestiveSettings", Site.shared.festiveSettings.dict)
    var body: some View {
        Screen("Holiday themes", intro: "Each festival turns itself on around its date. You can force one on or keep it off.") {
            Status(v: v)
            Card { Toggler("Holiday themes", on: Binding { f.enabled.bool } set: { on in put { $0["enabled"] = on } }) }
            ForEach(Core.shared.festivalWindows().sorted { $0.start.double < $1.start.double }, id: \.id.string) { w in
                let id = w.id.string, x = f.festivals[id]
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 10) {
                        let c = w.colors.strings.map { Color(css: $0) }
                        Text(w.emoji.string).frame(width: 36, height: 36).background(LinearGradient(colors: [c.first ?? P.tint, c.last ?? P.tint], startPoint: .topLeading, endPoint: .bottomTrailing), in: .circle).accessibilityHidden(true)
                        Text(w.name.string).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                        Spacer()
                        Button("Preview") { var d = w.dict; if let t = x.title.text { d["title"] = t; d["subtitle"] = x.subtitle.string }; preview = JSON(d) }.frame(minHeight: 44).accessibilityLabel("Preview " + w.name.string)
                    }.padding(.horizontal, 20)
                    Card {
                        Picker("When", selection: Binding { x.mode.string } set: { m in set(id, "mode", m) }) { Text("Automatic").tag("auto"); Text("On").tag("on"); Text("Off").tag("off") }.pickerStyle(.segmented).padding(12)
                        if w.start.double > 0 { Row("Next", value: Date(timeIntervalSince1970: w.start.double / 1000).formatted(.dateTime.month(.abbreviated).day().year())) }
                        Toggler("Show a greeting", on: Binding { x.banner.bool } set: { set(id, "banner", $0) })
                        Wording(title: "Greeting", hint: w.title.string, text: x.title.string) { set(id, "title", $0) }
                        Wording(title: "Second line", hint: w.subtitle.string, text: x.subtitle.string) { set(id, "subtitle", $0) }
                    }
                }
            }
        }.fullScreenCover(isPresented: showing) { if let preview { FestivePreview(fest: preview).foregroundStyle(P.ink).tint(P.tint) } }
    }
    private var showing: Binding<Bool> { Binding { preview != nil } set: { if !$0 { preview = nil } } }
    private func set(_ id: String, _ k: String, _ val: Any) {
        put { d in var all = d["festivals"] as? [String: Any] ?? [:]
            if k == "mode", val as? String == "on" { for (o, x) in all where o != id { var y = x as? [String: Any] ?? [:]; if y["mode"] as? String == "on" { y["mode"] = "auto"; all[o] = y } } }
            var one = all[id] as? [String: Any] ?? [:]; one[k] = val; all[id] = one; d["festivals"] = all }
    }
    private func put(_ c: (inout [String: Any]) -> Void) { var d = f.dict; c(&d); f = JSON(d); let n = f; v.run("Saved.") { try await OwnerStore.shared.saveFestive(n) } }
}
private struct Wording: View {
    let title: String; let hint: String; let text: String; let save: (String) -> Void
    @State private var t = ""
    @FocusState private var on: Bool
    var body: some View { VStack(alignment: .leading, spacing: 3) { Text(title).font(.footnote).foregroundStyle(P.sub); TextField(hint, text: $t).focused($on) }.padding(.horizontal, 16).padding(.vertical, 11).onAppear { t = text }.onChange(of: text) { _, n in if !on { t = n } }.onChange(of: on) { _, f in if !f && t != text { save(t) } }.onDisappear { if on && t != text { save(t) } } }
}

struct OwnerLocks: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var type = "block"
    @State private var match = "email"
    @State private var value = ""
    @State private var note = ""
    @State private var gone: JSON?
    var body: some View {
        Screen("Email codes and access") {
            Status(v: v)
            Card("Ask for an email code before", footer: "Turning a check off asks for Face ID first.") { ForEach([("requireOtpForContact", "Messages"), ("requireOtpForChat", "Live chat"), ("requireOtpForCv", "CV downloads"), ("requireOtpForBooking", "Booking a call"), ("requireOtpForArchitecture", "The architecture map"), ("requireOtpForCaseStudies", "Case studies"), ("requireOtpForRoleFit", "Role fit check")], id: \.0) { Switch(key: $0.0, title: $0.1, v: v) } }
            Card("Access rules") { if s.rules.isEmpty { Row("No rules yet") }; ForEach(s.rules, id: \.ruleId.string) { r in Row(r.value.string, sub: r.note.string, icon: r.ruleType.string == "block" ? "nosign" : "checkmark.shield", value: r.ruleType.string == "block" ? "Blocked" : "Allowed", chevron: false) { gone = r } } }
            Card("Add a rule") {
                Picker("Rule", selection: $type) { Text("Block").tag("block"); Text("Always allow").tag("allow") }.pickerStyle(.segmented).padding(12)
                Picker("Match", selection: $match) { Text("Email").tag("email"); Text("Domain").tag("domain"); Text("IP address").tag("ip") }.pickerStyle(.segmented).padding(12)
                Field(match == "email" ? "Email" : match == "domain" ? "Domain" : "IP address", text: $value, content: .URL); Field("Note (optional)", text: $note)
            }
            BigButton("Add rule", busy: v.busy) { v.run("Rule added.") { try await s.addRule(["ruleType": type, "matchType": match, "value": value, "note": note]); value = ""; note = "" } }.disabled(value.count < 2).padding(.horizontal, 16)
        }.confirmationDialog("Remove the rule for \(gone?.value.string ?? "")?", isPresented: Binding { gone != nil } set: { if !$0 { gone = nil } }, titleVisibility: .visible) { if let g = gone { Button("Remove rule", role: .destructive) { v.run("Rule removed.") { try await s.deleteRule(g) } } } }
    }
}

struct OwnerAi: View {
    @State private var v = Saver()
    @State private var d = JSON(nil)
    @State private var tests: [String: String] = [:]
    @State private var testing = ""
    private static let hints = ["visitorChat": "Rewords answers the site has already found. A small, fast model is enough.", "ownerAssistant": "Uses tools and proposes changes. Pick a strong model.", "siteTranslation": "Translates site content into the enabled languages."]
    var body: some View {
        let c = d.config, l = Site.shared.raw.aiLabels
        Screen("AI providers", intro: "If one stops answering, the other takes over. Keys stay on the server and are never shown here.") {
            Status(v: v)
            if d.exists {
                Card("Status") { ForEach(d.providers.array, id: \.id.string) { p in let ok = p.state.string == "ok"; Row(l.providers[p.id.string].string, sub: p.reason.text.map { l.failures[$0].string }, icon: ok ? "checkmark.circle.fill" : "exclamationmark.circle", value: !p.keySet.bool ? "No key" : ok ? "Working" : p.state.string == "off" ? "Off" : p.state.string == "paused" ? "Paused" : "Not used yet", color: ok ? P.good : nil) } }
                Card("Backup") { Toggler("Switch over when one fails", on: bind("failover")); Toggler("Use Claude", on: bind("claudeEnabled")); Stepper(value: Binding { c.backupDailyCap.int } set: { put("backupDailyCap", $0) }, in: 0...1000, step: 10) { HStack { Text("Backup answers a day"); Spacer(); Text("\(d.backupUsedToday.int) of \(c.backupDailyCap.int)").foregroundStyle(P.sub).monospacedDigit() } }.padding(.horizontal, 16).frame(minHeight: 54) }
                ForEach(["visitorChat", "ownerAssistant", "siteTranslation"], id: \.self) { t in
                    Card(l.tasks[t].string, footer: Self.hints[t]) {
                        HStack { Text("Tries first"); Spacer(); Picker("Tries first", selection: Binding { c.tasks[t].primary.string } set: { task(t, "primary", $0) }) { ForEach(["grok", "claude"], id: \.self) { Text(l.providers[$0].string).tag($0) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52)
                        Wording(title: "Grok model", hint: "Built-in choice", text: c.tasks[t].grokModel.string) { task(t, "grokModel", $0) }
                        Wording(title: "Claude model", hint: "Built-in choice", text: c.tasks[t].claudeModel.string) { task(t, "claudeModel", $0) }
                        Stepper(value: Binding { c.tasks[t].timeoutSec.int } set: { task(t, "timeoutSec", $0) }, in: 0...120, step: 5) { HStack { Text("Wait time"); Spacer(); Text(c.tasks[t].timeoutSec.int == 0 ? "Built-in" : "\(c.tasks[t].timeoutSec.int) seconds").foregroundStyle(P.sub) } }.padding(.horizontal, 16).frame(minHeight: 54)
                        ForEach(["grok", "claude"], id: \.self) { p in
                            let key = p + ":" + t, name = l.providers[p].string
                            Row("Test " + name, sub: testing == key ? "Testing…" : tests[key] ?? "Sends one short question", icon: "bolt") { test(p, t) }.disabled(!testing.isEmpty)
                        }
                    }
                }
            } else if v.note.isEmpty { ProgressView().frame(maxWidth: .infinity) }
        }.task { do { d = try await OwnerSession.shared.api("GET", "/api/owner/ai-providers") } catch { v.note = error.localizedDescription } }
    }
    private func test(_ p: String, _ t: String) {
        let key = p + ":" + t; testing = key
        Task {
            do {
                let r = try await OwnerSession.shared.api("POST", "/api/owner/ai-providers/test", ["provider": p, "task": t, "config": d.config.dict]), x = r.result
                tests[key] = x.ok.bool ? "Working, \(x.model.string), \(String(format: "%.1f", x.latencyMs.double / 1000)) seconds" : "Failed: \(x.kind.string == "not_configured" ? "no key on the server" : Site.shared.raw.aiLabels.failures[x.kind.string].text ?? "no answer")"
                if r.providers.exists { d = JSON(d.dict.merging(["providers": r.providers.raw ?? []]) { _, b in b }) }
                x.ok.bool ? Feel.good() : Feel.bad()
            } catch { tests[key] = error.localizedDescription; Feel.bad() }
            testing = ""
        }
    }
    private func bind(_ k: String) -> Binding<Bool> { Binding { d.config[k].bool } set: { put(k, $0) } }
    private func task(_ t: String, _ k: String, _ x: Any) { var all = d.config.tasks.dict, one = all[t] as? [String: Any] ?? [:]; one[k] = x; all[t] = one; put("tasks", all) }
    private func put(_ k: String, _ x: Any) {
        let clean = Core.shared.call("ai", "sanitizeAiProviderConfig", d.config.dict.merging([k: x]) { _, b in b })
        let old = d.config[k].raw
        d = JSON(d.dict.merging(["config": clean.dict]) { _, b in b }) // shown at once, so quick taps add up
        v.run("Saved.") { try await OwnerStore.shared.inOrder {
            let sent = d.config
            do { let r = try await OwnerSession.shared.api("POST", "/api/owner/ai-providers", ["config": sent.dict]); if r.config.exists, d.config == sent { d = JSON(d.dict.merging(r.dict) { _, b in b }) } }
            catch { if let old { d = JSON(d.dict.merging(["config": d.config.dict.merging([k: old]) { _, b in b }]) { _, b in b }) }; throw error }
        } }
    }
}

/// Named shortcuts to the new messages, kept on this phone as the website keeps them in the browser.
struct SavedInboxViews: View {
    @AppStorage("ownerViews") private var stored = ""
    @State private var name = ""
    private var names: [String] { stored.isEmpty ? [] : stored.components(separatedBy: "\n") }
    var body: some View {
        Card("Saved views", footer: "Each one opens your new messages.") {
            HStack {
                TextField("Name, such as New hot leads", text: $name).submitLabel(.done).onSubmit(save)
                Button("Save view", action: save).font(.headline).foregroundStyle(P.tint).frame(minHeight: 44).disabled(clean.isEmpty)
            }.padding(.horizontal, 16).frame(minHeight: 56)
            ForEach(names, id: \.self) { n in
                HStack(spacing: 0) {
                    Row(n, icon: "line.3.horizontal.decrease.circle") { Router.shared.inboxPick = "Messages"; Router.shared.ownerPath = []; Router.shared.ownerTab = "inbox" }
                    Button("Remove \(n)", systemImage: "trash") { stored = names.filter { $0 != n }.joined(separator: "\n") }.labelStyle(IconBox(size: 44)).foregroundStyle(P.sub).padding(.trailing, 8)
                }
            }
        }
    }
    private var clean: String { String(name.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces).prefix(60)) }
    private func save() { let n = clean; guard !n.isEmpty else { return }; stored = ([n] + names.filter { $0 != n }).prefix(20).joined(separator: "\n"); name = ""; Feel.tap() }
}

struct OwnerAlertSettings: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var phone = false
    var body: some View {
        Screen("Alerts") {
            Status(v: v)
            Card("On this phone", footer: "While the app is open, this phone tells you when somebody starts a live chat. Alerts with the app closed arrive by email.") { Toggler("Notifications", on: Binding { phone } set: { on in if on { Task { phone = await Alerts.ask(); if !phone, let u = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(u) } } } else if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }) }
            Card("By email") { ForEach([("alertEmailEnabled", "Email me"), ("alertEmailUrgent", "Urgent, right away"), ("alertEmailWarning", "Warnings, right away"), ("alertEmailDigest", "Everything else, in a summary")], id: \.0) { Switch(key: $0.0, title: $0.1, v: v) } }
            Card { Switch(key: "notifyOnNewInquiry", title: "Tag new messages as alerts", v: v) }
            Card("How important is it?") { ForEach([("alertClassNewInquiry", "new_inquiry"), ("alertClassLiveChat", "live_chat"), ("alertClassRiskDownload", "risk_download"), ("alertClassUnusualTraffic", "unusual_traffic"), ("alertClassChatLimit", "chat_limit"), ("alertClassOverdueCrm", "overdue_crm")], id: \.0) { k in let n = Site.shared.raw.alertLabels[k.1].string
                HStack { Text(n); Spacer(); Picker(n, selection: Binding { s.settings[k.0].string } set: { v.set([k.0: $0]) }) { Text("Urgent").tag("urgent"); Text("Warning").tag("warning"); Text("Summary").tag("digest"); Text("Off").tag("off") }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 56) } }
            SavedInboxViews()
            BigButton("Email me a summary now", icon: "envelope", busy: v.busy, soft: true) { v.run("Summary sent.") { let body = Core.shared.call("tracking", "buildDigestText", ["funnel": s.funnel(7).dict, "alerts": s.alerts.map { $0.raw ?? [:] }, "telemetry": s.telemetry.dict]).string; try await OwnerSession.shared.api("POST", "/api/owner/digest-email", ["subject": "Portfolio owner digest", "body": body, "theme": "light", "accent": Prefs.shared.amber ? "amber" : "cyan"]) } }.padding(.horizontal, 16)
        }.task { phone = await Alerts.allowed() }
    }
}

struct OwnerDelegates: View {
    @State private var v = Saver()
    @State private var s = OwnerStore.shared
    @State private var uid = ""
    @State private var email = ""
    @State private var gone: JSON?
    var body: some View {
        let areas = Site.shared.raw.assistantAreas
        Screen("Helpers", intro: "People who can use the owner space. Only you can add or remove them.") {
            Status(v: v)
            ForEach(s.delegates, id: \.uid.string) { d in
                Card(d.email.string) {
                    ForEach(areas.keys, id: \.self) { a in let p = d.assistantPermissions[a]
                        HStack { Text(areas[a].string); Spacer(); Picker(areas[a].string, selection: Binding { p.write.bool ? "write" : p.read.bool ? "read" : "none" } set: { n in var all = d.assistantPermissions.dict; all[a] = ["read": n != "none", "write": n == "write"]; v.run("Saved.") { try await s.setPermissions(d, all) } }) { Text("No access").tag("none"); Text("Can see").tag("read"); Text("Can change").tag("write") }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52)
                    }
                    Row("Remove helper", icon: "person.badge.minus", chevron: false, color: P.bad) { gone = d }
                }
            }
            Card("Add a helper", footer: "They sign in to the website once, then send you the user ID shown there.") { Field("Their email", text: $email, content: .emailAddress); Field("Their user ID", text: $uid, content: .username) }
            BigButton("Add helper", busy: v.busy) { Task { if await OwnerSession.confirm("Give someone access to the owner space") { v.run("Helper added.") { try await s.addDelegate(uid: uid, email: email); uid = ""; email = "" } } } }.disabled(uid.isEmpty || !email.contains("@")).padding(.horizontal, 16)
        }.confirmationDialog("Remove \(gone?.email.string ?? "")?", isPresented: Binding { gone != nil } set: { if !$0 { gone = nil } }, titleVisibility: .visible) { if let g = gone { Button("Remove helper", role: .destructive) { v.run("Helper removed.") { try await s.removeDelegate(g) } } } } message: { Text("They lose access to the owner space right away.") }
    }
}

struct OwnerAudit: View {
    @State private var s = OwnerStore.shared
    @State private var find = ""
    @State private var pick = "All"
    private static let kinds = ["All": "all", "Sign-ins": "auth", "Settings": "ops", "Replies and posts": "outreach"]
    var body: some View {
        let kept = Core.shared.call("tracking", "filterActivityTimeline", s.audit.map { $0.raw ?? [:] }, Self.kinds[pick] ?? "all").array
        let l = find.isEmpty ? kept : kept.filter { ($0.summary.string + $0.actorEmail.string + $0.eventType.string).localizedCaseInsensitiveContains(find) }
        Screen("Activity log", intro: "Every change made in the owner space, here or on the website.") {
            Chips(items: ["All", "Sign-ins", "Settings", "Replies and posts"], selected: { $0 == pick }) { pick = $0 }.padding(.horizontal, 20)
            if pick == "Sign-ins" {
                let seen = s.audit.filter { $0.eventType.string == "owner_login" }.prefix(6)
                if !seen.isEmpty { Card("Where you signed in") { ForEach(Array(seen), id: \.auditId.string) { a in Row(a.hostname.string == "iphone-app" ? "iPhone app" : a.hostname.text ?? "Unknown place", sub: [a.userAgent.text ?? "Unknown device", a.timezone.string].filter { !$0.isEmpty }.joined(separator: "\n"), value: ago(a.createdAtMs.double)) } } }
            }
            if pick == "All" && find.isEmpty && !flagged.isEmpty {
                Card("Flagged visitors", footer: "A possible VPN, or a risk the website noticed.") { ForEach(flagged, id: \.createdAtMs.double) { x in Row(x.visitorEmail.text ?? x.senderEmail.text ?? "No email", sub: [x.downloadId.exists ? "CV download" : "Message", [x.city.string, x.country.string].filter { !$0.isEmpty }.joined(separator: ", "), x.ipAddress.string, x.riskReasons.text ?? x.riskLevel.string].filter { !$0.isEmpty }.joined(separator: "\n"), icon: "exclamationmark.triangle", value: ago(x.createdAtMs.double)) } }
            }
            if l.isEmpty { Text("Nothing to show.").foregroundStyle(P.sub).padding(.horizontal, 20) } else { Card { ForEach(l, id: \.auditId.string) { a in Row(a.summary.string, sub: a.actorEmail.string, value: ago(a.createdAtMs.double)) } } }
        }.searchable(text: $find, prompt: "Find")
    }
    private var flagged: [JSON] { Array((s.downloads + s.messages).filter { $0.isVpnSuspected.bool || !["", "low"].contains($0.riskLevel.string) }.sorted { $0.createdAtMs.double > $1.createdAtMs.double }.prefix(6)) }
}

struct OwnerBackup: View {
    @State private var v = Saver()
    @State private var file: URL?
    @State private var picking = false
    @State private var held: Any?
    @State private var plan = JSON(nil)
    var body: some View {
        Screen("Backup and restore", intro: "A backup holds your content, settings, holiday themes and access rules. Messages and chats are not included.") {
            Status(v: v)
            BigButton("Save a backup", icon: "arrow.down.doc", busy: v.busy) { v.run("Backup ready.") { let r = try await OwnerSession.shared.api("GET", "/api/owner/backup"); let u = OwnerFiles.folder.appending(path: "portfolio-backup-\(Date.now.formatted(.iso8601.year().month().day())).json"); try Data(r.encoded.utf8).write(to: u, options: [.atomic, .completeFileProtection]); OwnerStore.shared.lastBackup = .now; file = u } }.padding(.horizontal, 16)
            BigButton("Choose a backup to restore", icon: "doc", soft: true) { picking = true }.padding(.horizontal, 16)
            if plan.exists {
                let x = plan.summary
                Card("What would change", footer: x.invalidCount.int > 0 ? "\(x.invalidCount.int) items are not valid and will be skipped." : nil) {
                    ForEach(x.cms.keys, id: \.self) { k in let c = x.cms[k]; Row(["credentials": "Certifications", "recognition": "Awards"][k] ?? k.capitalized, value: c.create.int + c.update.int == 0 ? "No change" : "\(c.create.int) new, \(c.update.int) changed") }
                    Row("Settings", sub: x.settingsChanged.strings.map(OwnerStore.label).joined(separator: ", "), value: "\(x.settingsChanged.array.count)")
                }
                BigButton(x.changes.int == 0 ? "Nothing to restore" : "Restore \(x.changes.int) changes", busy: v.busy) { Task { if await OwnerSession.confirm("Restore this backup to your live site") { v.run("Restored.") { try await OwnerSession.shared.api("POST", "/api/owner/backup/restore", ["backup": held ?? [:], "apply": true]); plan = JSON(nil); await OwnerStore.shared.load() } } } }.disabled(x.changes.int == 0).padding(.horizontal, 16)
            }
        }
        .sheet(isPresented: Binding { file != nil } set: { if !$0 { file = nil } }) { if let file { ShareSheet(items: [file]) } }
        .fileImporter(isPresented: $picking, allowedContentTypes: [.json]) { r in
            guard case .success(let u) = r, u.startAccessingSecurityScopedResource() else { return }
            defer { u.stopAccessingSecurityScopedResource() }
            guard let d = try? Data(contentsOf: u), d.count < 2_097_152, let j = try? JSONSerialization.jsonObject(with: d) else { v.note = "That file is not a backup."; v.good = false; return }
            held = j; v.run("Checked. Nothing has changed yet.") { plan = try await OwnerSession.shared.api("POST", "/api/owner/backup/restore", ["backup": j, "apply": false]) }
        }
    }
}

struct OwnerProfile: View {
    @State private var ok: Bool?
    @State private var ask = false
    var body: some View {
        Screen("Owner account") {
            Card { Row(API.sample ? "Sample data" : Keychain.get("email") ?? "Owner", sub: API.sample ? "This test build never touches your real site" : "Signed in with Google", icon: "person.crop.circle"); Row("Website server", icon: "server.rack", value: ok == nil ? "Checking" : ok! ? "Working" : "Not reachable") }
            Card(footer: "The owner space locks when you leave the app, and opens again with Face ID.") { Row("Lock now", icon: "lock", chevron: false) { OwnerSession.shared.lock(); withAnimation { Router.shared.owner = false } }; Row("Sign out", icon: "rectangle.portrait.and.arrow.right", chevron: false, color: P.bad) { ask = true } }
        }.task { ok = (try? await API.shared.get("/api/access-config")) != nil }
            .confirmationDialog("Sign out of the owner space?", isPresented: $ask, titleVisibility: .visible) { Button("Sign out", role: .destructive) { Task { await OwnerSession.shared.signOut(); withAnimation { Router.shared.owner = false } } } }
    }
}
