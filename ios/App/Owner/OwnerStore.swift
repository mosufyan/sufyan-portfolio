import SwiftUI
import WidgetKit

/// Everything the owner space shows, and every change it can make. Test builds keep changes on the phone only.
@Observable final class OwnerStore {
    static let shared = OwnerStore()
    private(set) var messages: [JSON] = []
    private(set) var downloads: [JSON] = []
    private(set) var chats: [JSON] = []
    /// The website's totals for the assistant, live chat and voice.
    private(set) var chatStats = JSON(nil)
    private(set) var audit: [JSON] = []
    private(set) var rules: [JSON] = []
    private(set) var delegates: [JSON] = []
    private(set) var posts: [JSON] = []
    private(set) var telemetry = JSON(nil)
    private(set) var settings = JSON(nil)
    private(set) var online = false
    private(set) var loaded = false
    private(set) var problem = ""
    /// The last try to read live chats failed, so an empty list says nothing.
    private(set) var chatsUnknown = false
    var lastBackup: Date? { didSet { UserDefaults.standard.set(lastBackup, forKey: "lastBackup") } }
    let bot = OwnerBot()
    @ObservationIgnored private var poll: Task<Void, Never>?
    @ObservationIgnored private var known: Set<String> = []
    private var me: OwnerSession { OwnerSession.shared }
    private init() { lastBackup = UserDefaults.standard.object(forKey: "lastBackup") as? Date }

    // What needs attention.
    var waiting: [JSON] { chats.filter { $0.status.string != "closed" && $0.messages.array.last?.role.string != "owner" } }
    var open: [JSON] { messages.filter { $0.triageStatus.string == "new" } }
    var alerts: [JSON] { Core.shared.call("tracking", "buildOwnerAlerts", ["messages": raw(messages), "downloads": raw(downloads)]).array }
    func funnel(_ days: Int) -> JSON { Core.shared.call("tracking", "computeFunnelSnapshot", raw(messages), raw(downloads), days) }
    private func raw(_ a: [JSON]) -> [Any] { a.map { $0.raw ?? [:] } }

    /// Last seven days, oldest first.
    func week(_ items: [JSON]) -> [(String, Double)] {
        let cal = Calendar.current, today = cal.startOfDay(for: .now)
        return (0..<7).reversed().map { back in
            let d = cal.date(byAdding: .day, value: -back, to: today)!, n = items.filter { cal.isDate(Self.date($0), inSameDayAs: d) }.count
            return (d.formatted(.dateTime.weekday(.abbreviated)), Double(n))
        }
    }
    static func date(_ j: JSON) -> Date {
        if j.createdAtMs.double > 0 { return Date(timeIntervalSince1970: j.createdAtMs.double / 1000) }
        return iso(j.createdAt.string) ?? .distantPast
    }
    private static func iso(_ s: String) -> Date? { (try? Date(s, strategy: .iso8601.year().month().day().time(includingFractionalSeconds: true))) ?? (try? Date(s, strategy: .iso8601)) }

    func load() async {
        problem = ""
        if API.sample { if !loaded { sample() } } else {
            let fs = Firestore.shared
            do {
                @MainActor @Sendable func rows(_ c: String, _ n: Int = 300) async throws -> [JSON] {
                    try await fs.list(c, orderBy: "createdAt desc", limit: n).map { j in var d = j.dict; d["createdAtMs"] = Self.date(j).timeIntervalSince1970 * 1000; return JSON(d) }
                }
                async let a = rows("contact_messages"), b = rows("cv_downloads"), c = rows("announcements", 100)
                (messages, downloads, posts) = try await (a, b, c)
                settings = Core.shared.call("gov", "sanitizePortfolioSettings", try await fs.document("portfolio_settings/global").raw ?? [:])
                // Only the main owner may read these, so a delegate simply sees them empty.
                audit = (try? await rows("admin_audit_logs", 150)) ?? []
                rules = (try? await rows("access_rules")) ?? []
                delegates = (try? await rows("admins")) ?? []
            } catch { problem = error.localizedDescription }
        }
        if let t = try? await me.api("GET", "/api/owner/telemetry") { telemetry = t }
        await loadChats()
        guard me.signedIn else { forget(); return } // signed out while loading
        loaded = true
        count()
        if poll == nil { poll = Task { while !Task.isCancelled { try? await Task.sleep(for: .seconds(4)); if OwnerSession.shared.unlocked { await loadChats() } } } }
    }
    func loadChats() async {
        guard let r = try? await me.api("GET", "/api/owner/chat/sessions") else { chatsUnknown = true; return }
        guard me.signedIn else { return }
        chatsUnknown = false
        if r.ownerOnline.exists { online = r.ownerOnline.bool }
        if r.stats.exists, r.stats != chatStats { chatStats = r.stats }
        let next = r.sessions.array.sorted { $0.updatedAtMs.double > $1.updatedAtMs.double }
        if next != chats { chats = next; count() }
        for c in waiting { let k = c.sessionId.string + (c.messages.array.last?.id.string ?? ""); if known.insert(k).inserted && loaded { Feel.good(); Alerts.waiting(c) } }
    }
    private func count() { let n = waiting.count + open.count; if n != AppGroup.waiting { AppGroup.waiting = n; WidgetCenter.shared.reloadTimelines(ofKind: "waiting") } }
    func forget() { AppGroup.waiting = 0; poll?.cancel(); poll = nil; messages = []; downloads = []; chats = []; chatStats = JSON(nil); audit = []; rules = []; delegates = []; posts = []; telemetry = JSON(nil); settings = JSON(nil); loaded = false; known = []; bot.clear() }

    @ObservationIgnored private var line: Task<Void, Never>?
    /// Saves run one after another, so an older one can never land on top of a newer one.
    func inOrder(_ f: @escaping () async throws -> Void) async throws {
        let before = line
        let t = Task { () -> Result<Void, Error> in await before?.value; do { try await f(); return .success(()) } catch { return .failure(error) } }
        line = Task { _ = await t.value }
        try await t.value.get()
    }

    // Messages and chats.
    func setOnline(_ on: Bool) async throws { try await me.api("POST", "/api/owner/presence", ["online": on]); online = on }
    func reply(_ m: JSON, subject: String, body: String) async throws {
        let r = try await me.api("POST", "/api/owner/reply-message", ["messageId": m.messageId.string, "toEmail": m.senderEmail.string, "toName": m.senderName.string, "subject": subject, "body": body, "originalSubject": m.subject.string])
        if !r.triageUpdated.bool { try await triage(m, ["triageStatus": "replied"]) } else { patch(m.messageId.string, ["triageStatus": "replied"]) }
        await log("owner_reply_sent", "Replied to \(m.senderEmail.string) (\(m.messageId.string))")
    }
    func triage(_ m: JSON, _ change: [String: Any]) async throws {
        let id = m.messageId.string
        var f: [String: Any] = [:]
        try await inOrder { [self] in
            let now = messages.first { $0.messageId.string == id } ?? m // an edit saved a moment ago counts
            f = Core.shared.call("contactLog", "sanitizeContactTriageUpdate", now.dict.merging(change) { _, b in b }).dict
            if f["leadNextActionDueAtMs"] is NSNull || f["leadNextActionDueAtMs"] == nil { f["leadNextActionDueAtMs"] = 0 }
            if !API.sample { try await Firestore.shared.commit("contact_messages/\(id)", f, times: ["triagedAt"], merge: true) }
            patch(id, f)
        }
        await log("triage_updated", "Triaged \(m.messageId.string) as \((f["triageStatus"] as? String ?? "").uppercased())")
    }
    private func patch(_ id: String, _ f: [String: Any]) {
        if let i = messages.firstIndex(where: { $0.messageId.string == id }) { messages[i] = JSON(messages[i].dict.merging(f) { _, b in b }) }
        count()
    }
    func deleteMessage(_ id: String) async throws { try await remove("contact_messages/\(id)"); messages.removeAll { $0.messageId.string == id }; Alerts.forget(id); count() }
    func deleteDownload(_ id: String) async throws { try await remove("cv_downloads/\(id)"); downloads.removeAll { $0.downloadId.string == id } }
    func say(_ id: String, _ t: String) async throws { try await me.api("POST", "/api/owner/chat/reply", ["sessionId": id, "text": t]); await loadChats() }
    func closeChat(_ id: String) async throws { try await me.api("POST", "/api/owner/chat/close", ["sessionId": id]); await loadChats() }
    func deleteChat(_ id: String) async throws { try await me.api("POST", "/api/owner/chat/delete", ["sessionId": id]); await loadChats() }

    // Site settings. The same three places the website saves to, in the same order.
    func save(_ change: [String: Any]) async throws {
        guard settings.exists else { throw APIError(message: "Your settings have not loaded yet, so nothing was saved.") }
        func clean(_ d: [String: Any]) -> JSON { Core.shared.call("gov", "sanitizePortfolioSettings", settings.dict.merging(d) { _, b in b }) }
        let old = settings.dict.filter { change.keys.contains($0.key) }
        settings = clean(change)
        try await inOrder { [self] in
            var now = settings // everything changed so far, not only this
            do {
                guard !API.sample else { return }
                let fs = Firestore.shared
                // Start from what is saved right now, so a change made on the website a moment ago is kept.
                now = Core.shared.call("gov", "sanitizePortfolioSettings", (try await fs.document("portfolio_settings/global").dict).merging(clean(change).dict.filter { change.keys.contains($0.key) }) { _, b in b })
                settings = now
                try await fs.commit("portfolio_settings/global", now.dict.merging(["updatedByUid": me.uid]) { _, b in b }, times: ["updatedAt"], merge: false)
                try await fs.commit("portfolio_settings/public", Core.shared.call("gov", "toPublicPortfolioSettings", now.dict).dict.merging(["updatedByUid": me.uid]) { _, b in b }, times: ["updatedAt"], merge: false)
                try await sync()
            } catch { settings = clean(old); Task { await load() }; throw error } // part of it may have been saved
        }
        Site.shared.setSettings(Core.shared.call("gov", "mergePublicPortfolioSettings", settings.dict))
        await log("settings_updated", "iPhone app changed " + change.keys.sorted().map(Self.label).joined(separator: ", "))
        if let i = change["incidentMode"] as? Bool { await log("incident_mode_toggled", i ? "Incident mode ENABLED" : "Incident mode DISABLED") }
    }
    private func sync() async throws { try await me.api("POST", "/api/owner/policy-sync", Core.shared.call("misc", "buildOwnerPolicySyncPayload", raw(rules), settings.dict).dict) }
    static func label(_ key: String) -> String { Core.shared.call("gov", "portfolioSettingLabel", key).string }
    func saveFestive(_ f: JSON) async throws {
        let clean = Core.shared.call("festive", "sanitizeFestiveSettings", f.dict)
        try await inOrder { [self] in if !API.sample { try await Firestore.shared.commit("portfolio_settings/festive", clean.dict.merging(["updatedByUid": me.uid]) { _, b in b }, times: ["updatedAt"], merge: false) } }
        Site.shared.setFestive(clean); await log("settings_updated", "Festive themes saved from the iPhone app")
    }

    // Access.
    func addRule(_ d: [String: Any]) async throws {
        let c = Core.shared.call("gov", "validateAccessRuleDraft", d)
        guard c.valid.bool else { throw APIError(message: c.error.text ?? c.errors.strings.first ?? "Check the rule and try again.") }
        let id = Core.shared.call("gov", "generateRuleId").string, f = c.normalized.dict.merging(["ruleId": id, "createdByUid": me.uid]) { _, b in b }
        if !API.sample { try await Firestore.shared.commit("access_rules/\(id)", f, times: ["createdAt"], merge: false) }
        rules.insert(JSON(f.merging(["createdAtMs": Date.now.timeIntervalSince1970 * 1000]) { _, b in b }), at: 0)
        if !API.sample { try await sync() }
        await log("rule_created", "\(c.normalized.ruleType.string.uppercased()) \(c.normalized.matchType.string): \(c.normalized.value.string)")
    }
    func deleteRule(_ r: JSON) async throws {
        try await remove("access_rules/\(r.ruleId.string)"); rules.removeAll { $0.ruleId.string == r.ruleId.string }
        if !API.sample { try await sync() }
        await log("rule_deleted", "Removed \(r.ruleType.string) \(r.matchType.string) (\(r.value.string))")
    }
    func addDelegate(uid: String, email: String) async throws {
        let c = Core.shared.call("gov", "validateAdminDelegateDraft", ["uid": uid, "email": email])
        guard c.valid.bool else { throw APIError(message: c.error.text ?? "Check the details and try again.") }
        let f: [String: Any] = ["uid": c.normalized.uid.string, "email": c.normalized.email.string, "role": "admin", "createdByUid": me.uid]
        if !API.sample { try await Firestore.shared.commit("admins/\(c.normalized.uid.string)", f, times: ["createdAt"], merge: false) }
        delegates.append(JSON(f)); await log("delegate_added", "Added delegate admin \(c.normalized.email.string)")
    }
    func removeDelegate(_ d: JSON) async throws { try await remove("admins/\(d.uid.string)"); delegates.removeAll { $0.uid.string == d.uid.string }; await log("delegate_removed", "Removed delegate admin \(d.email.string)") }
    func setPermissions(_ d: JSON, _ p: [String: Any]) async throws {
        let clean = Core.shared.call("perms", "sanitizeAssistantPermissions", p).dict
        if !API.sample { try await Firestore.shared.commit("admins/\(d.uid.string)", ["assistantPermissions": clean], times: [], merge: true) }
        if let i = delegates.firstIndex(where: { $0.uid.string == d.uid.string }) { delegates[i] = JSON(d.dict.merging(["assistantPermissions": clean]) { _, b in b }) }
        await log("delegate_assistant_permissions_updated", "Updated assistant permissions for \(d.email.string)")
    }

    // Content.
    /// Copies the built-in news into the live list, so it stays when the first own post is added.
    func importStarters() async throws {
        for s in Site.shared.raw.announcements.array {
            let c = Core.shared.call("ann", "validateAnnouncementDraft", s.raw ?? [:]); guard c.valid.bool, let id = s.id.text else { continue }
            var f = c.normalized.dict; if !(f["scheduledAtMs"] is NSNumber) { f["scheduledAtMs"] = 0 }
            if !API.sample { try await Firestore.shared.commit("announcements/\(id)", f.merging(["authorUid": me.uid]) { _, b in b }, times: ["createdAt", "updatedAt"], merge: false) }
            f["id"] = id; if !posts.contains(where: { $0.id.string == id }) { posts.append(JSON(f)) }
        }
        await log("announcement_mutated", "Imported starter milestones into Cloud database"); await Site.shared.refresh()
    }
    /// Adds the same news to other parts of the portfolio, with the website's own drafts.
    func alsoPublish(_ d: [String: Any], to places: Set<String>, company: String, id: String?) async throws {
        guard !places.isEmpty else { return }
        let n = Core.shared.call("ann", "validateAnnouncementDraft", d).normalized
        var p: [String: Any] = ["title": n.title.string, "summary": n.summary.string, "date": n.date.string, "linkUrl": n.linkUrl.string]; if let id { p["announcementId"] = id }
        if places.contains("certs") { try await saveItem(.certs, Core.shared.call("content", "announcementToCertificationDraft", p).dict, id: nil) }
        if places.contains("awards") { try await saveItem(.awards, Core.shared.call("content", "announcementToAwardDraft", p).dict, id: nil) }
        if places.contains("skills") { try await saveItem(.skills, ["title": String(n.title.string.prefix(120)), "status": "ANNOUNCED", "description": String(n.summary.string.prefix(400)), "technologies": ["Announced update"], "level": 90], id: nil) }
        if places.contains("experience"), let c = ContentKind.experience.items.first(where: { $0.id == company })?.raw {
            var roles = c.roles.array.map(\.dict); guard !roles.isEmpty else { return }
            let line = n.summary.string
            roles[0]["highlights"] = Array(([line] + c.roles.array[0].highlights.strings.filter { $0 != line }).prefix(12))
            try await saveItem(.experience, ["companyKey": company, "companyTag": c.companyTag.string, "tenure": c.tenure.string, "location": c.location.string, "roles": roles], id: company)
        }
    }
    func savePost(_ d: [String: Any], id: String?, keepStarters: Bool = false) async throws {
        let c = Core.shared.call("ann", "validateAnnouncementDraft", d)
        guard c.valid.exists ? c.valid.bool : c.errors.array.isEmpty else { throw APIError(message: c.errors.strings.first ?? "Check the post and try again.") }
        if id == nil && posts.isEmpty && keepStarters { try await importStarters() }
        var f = c.normalized.dict; if !(f["scheduledAtMs"] is NSNumber) { f["scheduledAtMs"] = 0 }
        let key = id ?? Core.shared.call("content", "generatePortfolioEntityId", "news").string
        if !API.sample {
            if id != nil { try await Firestore.shared.commit("announcements/\(key)", f, times: ["updatedAt"], merge: true) }
            else { try await Firestore.shared.commit("announcements/\(key)", f.merging(["authorUid": me.uid]) { _, b in b }, times: ["createdAt", "updatedAt"], merge: false) }
        }
        f["id"] = key
        if let i = posts.firstIndex(where: { $0.id.string == key }) { posts[i] = JSON(posts[i].dict.merging(f) { _, b in b }) } else { posts.insert(JSON(f), at: 0) }
        await log("announcement_mutated", "Saved announcement: \(c.normalized.title.string.prefix(120))"); await Site.shared.refresh()
    }
    func deletePost(_ id: String) async throws { try await remove("announcements/\(id)"); posts.removeAll { $0.id.string == id }; await log("announcement_mutated", "Deleted announcement \(id)") }
    /// Save a certificate, award, recommendation, skill group or company through the website's own checks.
    func saveItem(_ k: ContentKind, _ d: [String: Any], id: String?) async throws {
        let c = Core.shared.call("content", k.validate, d)
        guard c.valid.bool else { throw APIError(message: c.errors.strings.first ?? "Check the details and try again.") }
        let key = k == .experience ? c.normalized.companyKey.string : id ?? Core.shared.call("content", "generatePortfolioEntityId", k.prefix).string
        var f = k.record.isEmpty ? c.normalized.dict : Core.shared.call("content", k.record, key, c.normalized.dict).dict
        f["deleted"] = false
        if k != .experience { f["id"] = key }
        if !API.sample {
            let fs = Firestore.shared, path = "\(k.collection)/\(key)"
            if k != .experience { try? await fs.delete("portfolio_seed_hides/\(k.collection)__\(key)") }
            do { try await fs.commit(path, f, times: ["updatedAt"], merge: true) } catch let e as APIError where e.status == 404 || e.status == 400 || e.status == 409 {
                try await fs.commit(path, f.merging(["authorUid": me.uid]) { _, b in b }, times: ["createdAt", "updatedAt"], merge: false)
            }
            await Site.shared.refreshContent()
        } else { if k != .experience { await Site.shared.tryOut("portfolio_seed_hides", "\(k.collection)__\(key)", nil) }; await Site.shared.tryOut(k.collection, key, f) }
        await log("cms_mutated", "Saved \(k.title.lowercased()) \(key)")
    }
    func deleteItem(_ k: ContentKind, id: String) async throws {
        if !API.sample {
            let fs = Firestore.shared
            let seeded = Site.shared.raw[k.seed].array.contains { $0.id.string == id }
            if seeded {
                try await fs.commit("portfolio_seed_hides/\(k.collection)__\(id)", ["collection": k.collection, "entityId": id, "authorUid": me.uid], times: ["createdAt", "updatedAt"], merge: false)
            }
            if seeded { try? await fs.delete("\(k.collection)/\(id)") } else { try await fs.delete("\(k.collection)/\(id)") }
            await Site.shared.refreshContent()
        } else { await Site.shared.tryOut(k.collection, id, nil); await Site.shared.tryOut("portfolio_seed_hides", "\(k.collection)__\(id)", ["collection": k.collection, "entityId": id]) }
        await log("cms_mutated", "Removed \(k.title.lowercased()) \(id)")
    }

    private func remove(_ path: String) async throws { if !API.sample { try await Firestore.shared.delete(path) } }
    /// Sign-ins and sign-outs go in the same history the website keeps.
    func recordSession(_ began: Bool) async { await log(began ? "owner_login" : "owner_logout", began ? "Owner space sign-in from the iPhone app" : "Owner space sign-out from the iPhone app") }
    private func log(_ type: String, _ summary: String) async {
        let p = Core.shared.call("gov", "sanitizeAdminAuditPayload", ["eventType": type, "actorEmail": API.sample ? "owner@example.com" : Keychain.get("email") ?? "", "actorUid": me.uid.isEmpty ? "sample" : me.uid, "summary": summary, "userAgent": "Sufyan iPhone app", "timezone": TimeZone.current.identifier, "hostname": "iphone-app"])
        guard let id = p.auditId.text else { return }
        if !API.sample { do { try await Firestore.shared.commit("admin_audit_logs/\(id)", p.dict, times: ["createdAt"], merge: false) } catch { return } } // show only what was recorded
        audit.insert(JSON(p.dict.merging(["createdAtMs": Date.now.timeIntervalSince1970 * 1000]) { _, b in b }), at: 0)
    }

    private func sample() {
        #if DEBUG
        func ago(_ h: Double) -> Double { (Date.now.timeIntervalSince1970 - h * 3600) * 1000 }
        func msg(_ id: String, _ n: String, _ s: String, _ b: String, _ h: Double, _ st: String = "new", _ x: [String: Any] = [:]) -> JSON {
            JSON(["messageId": id, "senderName": n, "senderEmail": String(n.lowercased().split(separator: " ")[0]) + "@example.com", "senderPhone": "", "subject": s, "message": b, "country": "United States", "city": "San Jose", "riskLevel": "low", "riskReasons": "", "referrer": "linkedin.com", "isVpnSuspected": false, "triageStatus": st, "ownerNote": "", "createdAtMs": ago(h)].merging(x) { _, b in b })
        }
        messages = [msg("m1", "Priya Shah", "A call this week", "Hello Mohammed, I lead a data platform team and liked your case study on vulnerability orchestration. Could we speak this week?", 2, "new", ["leadPriority": "hot", "leadCompany": "Northwind"]),
                    msg("m2", "Daniel Reed", "Document search project", "How did you keep the document search in step with new files? We are planning something similar.", 5),
                    msg("m3", "Mei Tanaka", "Speaking in March", "Would you speak about security data platforms at our meetup?", 30), msg("m4", "Omar Haddad", "Thanks", "Thanks, that answers it.", 76, "replied")]
        let who = ["Priya Shah", "Alicia Grant", "Jon Bell", "Mei Tanaka", "Sara Lind"], mail = ["priya", "alicia", "jon", "mei", "sara"]
        let kinds = ["pdf", "pdf", "architecture"], formats = ["Summary CV", "Full CV", "Architecture map"], lands = [("United States", "San Jose"), ("India", "Hyderabad"), ("Germany", "Berlin")]
        downloads = (0..<18).map { (i: Int) -> JSON in
            let odd = i == 7, hours = Double(i * i) * 0.5 + 1
            var d: [String: Any] = ["downloadId": "d\(i)", "visitorName": who[i % 5], "visitorEmail": mail[i % 5] + "@example.com", "reason": i % 2 == 0 ? "Hiring for a role" : "Recruiter review"]
            d["action"] = kinds[i % 3]; d["formatLabel"] = formats[i % 3]; d["verificationStatus"] = "otp_verified"; d["country"] = lands[i % 3].0; d["city"] = lands[i % 3].1
            d["riskLevel"] = odd ? "high" : "low"; d["riskReasons"] = odd ? "Timezone does not match" : ""; d["isVpnSuspected"] = odd; d["createdAtMs"] = ago(hours); d["sessionId"] = "v\(i % 9)"; d["isSubsequent"] = i % 4 == 3; d["ipAddress"] = "203.0.113.\(i + 1)"; d["isp"] = "Example Telecom"; d["timezone"] = "America/Los_Angeles"; d["clientTimezone"] = odd ? "Asia/Kolkata" : "America/Los_Angeles"; d["timezoneMismatch"] = odd
            return JSON(d)
        }
        settings = Core.shared.call("gov", "sanitizePortfolioSettings", Site.shared.settings.dict.merging(["enableOwnerAssistant": true, "enableChatLlm": true]) { _, b in b })
        posts = Site.shared.news.map { JSON(["id": $0.id, "date": $0.date, "title": $0.title, "summary": $0.summary, "badge": $0.badge ?? "", "linkUrl": $0.linkUrl ?? "", "status": "published", "scheduledAtMs": 0]) }
        rules = [JSON(["ruleId": "r1", "ruleType": "block", "matchType": "domain", "value": "spam.example", "note": "Automated messages", "createdAtMs": ago(200)])]
        delegates = [JSON(["uid": "u-sample", "email": "helper@example.com", "role": "admin", "assistantPermissions": ["messages": ["read": true, "write": false]]])]
        audit = [("owner_login", "Owner console sign-in"), ("settings_updated", "Site settings saved"), ("owner_reply_sent", "Replied to omar@example.com")].enumerated().map { JSON(["auditId": "a\($0.offset)", "eventType": $0.element.0, "summary": $0.element.1, "actorEmail": "owner@example.com", "createdAtMs": ago(Double($0.offset) * 7 + 1)]) }
        #endif
    }
}

enum ContentKind: String, CaseIterable {
    case certs, awards, recs, skills, experience
    var title: String { ["certs": "Certifications", "awards": "Awards", "recs": "Recommendations", "skills": "Skill groups", "experience": "Experience"][rawValue]! }
    var collection: String { "portfolio_" + ["certs": "certifications", "awards": "awards", "recs": "recommendations", "skills": "disciplines", "experience": "experience"][rawValue]! }
    var seed: String { ["certs": "certifications", "awards": "awards", "recs": "recommendations", "skills": "disciplines", "experience": "experience"][rawValue]! }
    var prefix: String { ["certs": "cert", "awards": "award", "recs": "rec", "skills": "disc", "experience": "exp"][rawValue]! }
    var validate: String { ["certs": "validateCertificationDraft", "awards": "validateAwardDraft", "recs": "validateRecommendationDraft", "skills": "validateDisciplineDraft", "experience": "validateCompanyExperienceDraft"][rawValue]! }
    var record: String { ["certs": "certificationDraftToRecord", "awards": "awardDraftToRecord", "recs": "recommendationDraftToRecord"][rawValue] ?? "" }
    /// (field, label, lines). Lists are edited one per line.
    var fields: [(String, String, Int)] {
        switch self {
        case .certs: [("title", "Title", 1), ("issuer", "Issued by", 1), ("issueDate", "Issue date, like NOV 2026", 1), ("expiryDate", "Expiry date (optional)", 1), ("credentialId", "Credential ID (optional)", 1), ("credentialUrl", "Link (optional)", 1), ("skills", "Skills, one per line", 3)]
        case .awards: [("title", "Title", 1), ("organization", "Organization", 1), ("date", "Date", 1), ("category", "Category", 1), ("associatedWith", "Where he worked (optional)", 1), ("description", "Description", 4)]
        case .recs: [("author", "Name", 1), ("role", "Role", 1), ("date", "Date", 1), ("relationship", "How they know him", 1), ("quote", "Recommendation", 6)]
        case .skills: [("title", "Title", 1), ("status", "Label", 1), ("description", "Description", 3), ("technologies", "Technologies, one per line", 5), ("level", "Strength, 1 to 100", 1)]
        case .experience: [("companyTag", "Company label", 1), ("tenure", "Time there", 1), ("location", "Location", 1)]
        }
    }
    var items: [(id: String, title: String, sub: String, raw: JSON)] {
        func j<V: Encodable>(_ v: V) -> JSON { JSON(text: String(decoding: (try? JSONEncoder().encode(v)) ?? Data(), as: UTF8.self)) }
        let s = Site.shared
        return switch self {
        case .certs: s.certs.map { ($0.id, $0.title, $0.issuer, j($0)) }
        case .awards: s.awards.map { ($0.id, $0.title, $0.organization, j($0)) }
        case .recs: s.recs.map { ($0.id, $0.author, $0.role, j($0)) }
        case .skills: s.disciplines.map { ($0.id, $0.title, $0.technologies.prefix(4).joined(separator: ", "), j($0)) }
        case .experience: s.companies.map { c in (c.company.contains("Cisco") ? "cisco" : c.company.contains("HCL") ? "hcl" : "tcs", c.company, "\(c.roles.count) roles", j(c)) }
        }
    }
}

/// The owner's assistant. It can change the site, but only after a tap on Confirm.
@Observable final class OwnerBot {
    var items: [Bubble] = []
    var busy = false
    var next = OwnerBot.start
    /// How each proposed change ended, so a finished one never asks again.
    var settled: [String: (text: String, failed: Bool)] = [:]
    @ObservationIgnored private var round = 0
    static let start = ["What changed this week?", "Who is waiting for a reply?", "Show page views by day", "Turn the arcade off"]
    func ask(_ q: String) async {
        let q = q.trimmingCharacters(in: .whitespacesAndNewlines); guard !q.isEmpty, !busy else { return }
        let history = items.suffix(10).map { ["role": $0.mine ? "user" : "assistant", "content": $0.text] }
        items.append(Bubble(mine: true, text: q)); next = []; busy = true; let mine = round
        do {
            let r = try await OwnerSession.shared.api("POST", "/api/owner/assistant/ask", ["message": q, "locale": ReplyLanguage.mine.id, "history": history])
            guard mine == round else { return }
            items.append(Bubble(mine: false, text: r.reply.string, action: r.pendingAction.actionId.exists ? r.pendingAction : nil)); next = r.followUps.strings; Feel.tap()
        } catch { guard mine == round else { return }; items.append(Bubble(mine: false, text: error.localizedDescription, failed: true)); next = [q] }
        busy = false
    }
    /// Words from a voice call join the written thread.
    func heard(_ text: String, mine: Bool) { items.append(Bubble(mine: mine, text: text)) }
    func clear() { round += 1; busy = false; items = []; settled = [:]; next = Self.start }
}

/// The website's risk colors: green for low, amber for medium, red for high.
enum Risk: String {
    case low, medium, high
    /// A change without a known level counts as high risk, so it asks for Face ID.
    static func of(_ a: JSON) -> Risk { Risk(rawValue: a.risk.string) ?? .high }
    var label: String { switch self { case .low: "Low risk"; case .medium: "Medium risk"; case .high: "High risk" } }
    var icon: String { switch self { case .low: "checkmark.shield.fill"; case .medium: "exclamationmark.triangle.fill"; case .high: "exclamationmark.shield.fill" } }
    var fill: Color { switch self { case .low: Color(hex: 0x047857); case .medium: Color(hex: 0xfbbf24); case .high: Color(hex: 0xbe123c) } }
    var ink: Color { self == .medium ? Color(hex: 0x020617) : .white }
    func back(_ light: Bool) -> Color { switch self { case .low: Color(hex: light ? 0xecfdf5 : 0x06150f); case .medium: Color(hex: light ? 0xfffbeb : 0x171006); case .high: Color(hex: light ? 0xfff1f2 : 0x1a0a10) } }
}

/// What the assistant is about to change, in plain words, colored by risk. Nothing happens until Confirm.
struct ActionCard: View {
    let action: JSON; let done: (String) -> Void
    @State private var busy = false
    @State private var result = ""
    @State private var failed = false
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let v = Core.shared.call("actions", "describeOwnerAction", ["op": action.op.string, "summary": action.summary.string, "before": action.before.raw ?? NSNull(), "after": action.after.raw ?? NSNull()])
        let risk = Risk.of(action), light = scheme == .light
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Label(result.isEmpty ? risk.label : failed ? "Not changed" : "Finished", systemImage: result.isEmpty ? risk.icon : failed ? "xmark.circle.fill" : "checkmark.circle.fill").font(.subheadline.bold())
                Spacer()
                if result.isEmpty { Text(busy ? "Working" : "Waiting for you").font(.footnote.weight(.medium)) }
            }.foregroundStyle(risk.ink).padding(.horizontal, 18).padding(.vertical, 11).background(risk.fill)
            VStack(alignment: .leading, spacing: 14) {
                if !result.isEmpty { Text(result).foregroundStyle(failed ? P.bad : P.ink) } else {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(v.title.text ?? action.summary.string).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                        if let i = v.impact.text { Text(i).font(.subheadline).foregroundStyle(P.sub) }
                    }
                    ForEach(Array(v.rows.array.enumerated()), id: \.offset) { _, r in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(r.label.string).font(.subheadline).foregroundStyle(P.sub)
                            ViewThatFits(in: .horizontal) { HStack(spacing: 8) { values(r, light, false) }; VStack(alignment: .leading, spacing: 8) { values(r, light, true) } }
                        }.padding(12).frame(maxWidth: .infinity, alignment: .leading).background(light ? .white : .white.opacity(0.05), in: .rect(cornerRadius: 14)).accessibilityElement(children: .combine)
                    }
                    Pair {
                        Button { go(false) } label: { Text("Cancel").font(.headline).foregroundStyle(P.ink).frame(maxWidth: .infinity, minHeight: 52).background(light ? Color.white : Color(hex: 0x0f172a), in: .capsule).overlay(Capsule().strokeBorder(Color(hex: light ? 0xcbd5e1 : 0x475569))).contentShape(.capsule) }.buttonStyle(PressStyle())
                        Button { go(true) } label: { Text(risk == .high ? "Confirm with Face ID" : "Confirm").font(.headline).foregroundStyle(risk.ink).padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 52).background(risk.fill, in: .capsule).contentShape(.capsule) }.buttonStyle(PressStyle())
                    }.disabled(busy).opacity(busy ? 0.6 : 1)
                }
            }.padding(18)
        }.frame(maxWidth: .infinity, alignment: .leading).background(risk.back(light)).clipShape(.rect(cornerRadius: 26)).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(risk.fill, lineWidth: 2)).foregroundStyle(P.ink)
            .accessibilityElement(children: .contain).accessibilityLabel(risk.label)
            .onAppear { if let o = OwnerStore.shared.bot.settled[action.actionId.string] { result = o.text; failed = o.failed }; if result.isEmpty { risk == .low ? Feel.tick() : Feel.bad() } }
    }
    @ViewBuilder private func values(_ r: JSON, _ light: Bool, _ down: Bool) -> some View {
        if let b = r.before.text { tag(b, light ? 0x334155 : 0xcbd5e1, light ? 0xe2e8f0 : 0x1e293b) }
        if r.before.text != nil, r.after.text != nil { Image(systemName: down ? "arrow.down" : "arrow.right").font(.footnote.bold()).foregroundStyle(P.sub).accessibilityLabel("changes to") }
        if let a = r.after.text {
            switch r.state.string {
            case "on": tag(a, light ? 0xffffff : 0x020617, light ? 0x047857 : 0x6ee7b7)
            case "off": tag(a, light ? 0xffffff : 0x020617, light ? 0xbe123c : 0xfda4af)
            default: tag(a, light ? 0x082f49 : 0xe0f2fe, light ? 0xe0f2fe : 0x082f49)
            }
        }
    }
    private func tag(_ t: String, _ ink: UInt32, _ back: UInt32) -> some View { Text(t).font(.subheadline.weight(.semibold)).foregroundStyle(Color(hex: ink)).padding(.horizontal, 10).padding(.vertical, 5).background(Color(hex: back), in: .rect(cornerRadius: 9)) }
    private func go(_ yes: Bool) {
        busy = true
        Task {
            defer { busy = false }
            if yes && Risk.of(action) == .high { guard await OwnerSession.confirm("Confirm this change") else { return } }
            do {
                let r = try await OwnerSession.shared.api("POST", "/api/owner/assistant/" + (yes ? "confirm" : "cancel"), ["actionId": action.actionId.string])
                result = r.reply.text ?? (yes ? "Done." : "Cancelled. Nothing was changed."); OwnerStore.shared.bot.settled[action.actionId.string] = (result, false); Feel.good(); if yes { await OwnerStore.shared.load() }
                try? await Task.sleep(for: .seconds(1.2)); done(result)
            } catch { result = error.localizedDescription; failed = true; OwnerStore.shared.bot.settled[action.actionId.string] = (result, true); Feel.bad() }
        }
    }
}
