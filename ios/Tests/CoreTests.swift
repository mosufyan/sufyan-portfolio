import Foundation
import PDFKit
import Testing
@testable import Sufyan

@Suite(.serialized) struct CoreTests {
    let core = Core.shared
    let site = Site.shared

    @Test func contentLoads() {
        #expect(site.career.count == 10)
        #expect(site.games.count == 16)
        #expect(site.certs.count > 10)
        #expect(site.awards.count == 20)
        #expect(site.recs.count == 23)
    }

    /// Every language has every app string, with the same placeholders and no blanks.
    @Test func everyLanguageIsComplete() throws {
        func load(_ l: String) throws -> [String: String] {
            let u = try #require(Bundle.main.url(forResource: "app-" + l, withExtension: "json"))
            return try JSONDecoder().decode([String: String].self, from: Data(contentsOf: u))
        }
        let keys = Set(try load("hi-IN").keys)
        for l in ["hi-IN", "te-IN", "kn-IN", "ta-IN", "ur-IN", "ar-SA"] {
            let d = try load(l)
            #expect(Set(d.keys) == keys, "\(l) has different strings")
            for (k, v) in d {
                #expect(!v.trimmingCharacters(in: .whitespaces).isEmpty, "\(l): \(k)")
                for n in 0..<3 where k.contains("{\(n)}") { #expect(v.contains("{\(n)}"), "\(l): \(k)") }
            }
        }
    }

    @Test func switchingLanguageTranslatesAndComesBack() {
        let before = Lang.shared.id
        defer { Lang.shared.set(before) }
        Lang.shared.set("ar-SA")
        #expect(T("Book a call") != "Book a call")
        #expect(T("15 more games").contains("15"))
        Lang.shared.set("en-US")
        #expect(T("Book a call") == "Book a call")
    }

    /// Every game starts, and its demo runs for a while without breaking.
    @Test func everyGameRuns() {
        for g in site.games {
            let m = GameModel(g, demo: true)
            #expect(m.s.exists, "\(g.id) did not start")
            var t = Date.now
            for _ in 0..<900 where !m.over { t += 0.1; _ = m.frame(t) }
            #expect(m.s.exists, "\(g.id) lost its state")
        }
    }

    /// The same start gives the same game, so scores are fair.
    @Test func gamesAreRepeatable() {
        for g in site.games where g.id != "techle" {
            let a = core.startGame(g.id, seed: 42, ["now": 1000]), b = core.startGame(g.id, seed: 42, ["now": 1000])
            #expect(a == b, "\(g.id)")
        }
    }

    @Test func linksOpenTheRightScreen() throws {
        let r = Router.shared
        r.open(try #require(URL(string: "sufyan://cv"))); #expect(r.tab == .work && r.paths[.work]?.last == .cv)
        r.open(try #require(URL(string: "sufyan://howto/packet-runner"))); #expect(r.tab == .arcade && r.paths[.arcade]?.last == .howTo("packet-runner"))
        r.open(try #require(URL(string: "https://mohammedsufyan.com/message"))); #expect(r.paths[.connect]?.last == .message)
        r.open("home"); let tab = r.tab
        r.open(try #require(URL(string: "https://example.com/cv"))); #expect(r.tab == tab, "Other websites must not open app screens")
    }

    /// Siri's actions, run the way Siri runs them once the phone is unlocked.
    @Test func siriActionsWork() async throws {
        _ = try await WaitingIntent().perform()
        #expect(!OwnerStore.shared.chatsUnknown)
        let away = OnlineIntent(); away.on = false
        _ = try await away.perform(); #expect(!OwnerStore.shared.online)
        let back = OnlineIntent(); back.on = true
        _ = try await back.perform(); #expect(OwnerStore.shared.online)
        let games = try await GameQuery().entities(matching: "packet")
        #expect(games.contains { $0.id == "packet-runner" })
        let play = PlayIntent(); play.game = try #require(games.first)
        _ = try await play.perform(); #expect(Router.shared.cover == .game(games[0].id))
        Router.shared.cover = nil
        Router.shared.open("home"); Router.shared.paths[.work] = []
        let place = OpenPlaceIntent(.cv)
        _ = try await place.perform()
        // The running app picks the link up by itself and opens the screen.
        for _ in 0..<40 where Router.shared.paths[.work]?.last != .cv { try await Task.sleep(for: .milliseconds(50)) }
        #expect(Router.shared.tab == .work && Router.shared.paths[.work]?.last == .cv)
    }
    @Test func changesOfUnknownRiskNeedFaceID() {
        #expect(Risk.of(JSON(["risk": "low"])) == .low)
        #expect(Risk.of(JSON(["risk": "extreme"])) == .high)
        #expect(Risk.of(JSON([:] as [String: Any])) == .high)
    }
    @Test func linksToUnknownGamesOpenNothing() {
        let r = Router.shared
        r.cover = nil
        r.open("game/no-such-game")
        #expect(r.cover == nil)
        r.open("game/packet-runner")
        #expect(r.cover == .game("packet-runner"))
        r.cover = nil
    }
    /// An answer from a closed chat, or an older one that arrives late, must not replace what is on screen.
    @Test func lateChatAnswersAreDropped() {
        func s(_ id: String, _ n: Int) -> JSON { JSON(["sessionId": id, "messages": Array(repeating: ["text": "hi"], count: n)] as [String: Any]) }
        #expect(LiveChat.fits(s("a", 3), id: "a", shown: 2))
        #expect(!LiveChat.fits(s("b", 3), id: "a", shown: 2))
        #expect(!LiveChat.fits(s("a", 1), id: "a", shown: 2))
        #expect(!LiveChat.fits(s("a", 3), id: "", shown: 0))
    }
    /// Two quick saves land in the order they were made, even when the first is slow or fails.
    @Test func ownerSavesRunInOrder() async {
        struct Failed: Error {}
        var done: [String] = []
        let one = Task { try await OwnerStore.shared.inOrder { try await Task.sleep(for: .milliseconds(80)); done.append("slow"); throw Failed() } }
        await Task.yield()
        let two = Task { try await OwnerStore.shared.inOrder { done.append("quick") } }
        let a = await one.result, b = await two.result
        #expect(done.joined(separator: ",") == "slow,quick")
        #expect((try? a.get()) == nil)
        #expect((try? b.get()) != nil)
    }

    /// A link to the owner space must stop at the lock.
    @Test func ownerLinksStayLocked() {
        let r = Router.shared
        OwnerSession.shared.lock()
        r.open("owner/message/m1")
        #expect(!r.owner)
        #expect(r.cover == .ownerDoor)
        r.cover = nil
    }

    @Test func festivalsFollowTheCalendar() {
        func on(_ y: Int, _ m: Int, _ d: Int) -> String {
            let day = Calendar(identifier: .gregorian).date(from: DateComponents(year: y, month: m, day: d, hour: 12))!
            return core.activeFestival(JSON([:] as [String: Any]), now: day).id.string
        }
        #expect(on(2026, 12, 25) == "christmas")
        #expect(on(2026, 11, 26) == "thanksgiving")
        #expect(on(2026, 11, 8) == "diwali")
        #expect(on(2026, 8, 12).isEmpty)
    }

    @Test func unsafeBookingLinksAreRefused() {
        #expect(core.call("booking", "normalizeBookingUrl", "javascript:alert(1)").string.isEmpty)
        #expect(core.call("booking", "normalizeBookingUrl", "http://example.com").string.isEmpty)
    }

    /// The owner space locks after 15 idle minutes or 8 hours, whichever comes first.
    @Test func ownerSpaceLocksOnTime() {
        let t = Date(timeIntervalSince1970: 1_000_000)
        #expect(OwnerSession.left(opened: t, touched: t, now: t) == 900)
        #expect(OwnerSession.left(opened: t, touched: t, now: t + 900) <= 0)
        #expect(OwnerSession.left(opened: t, touched: t + 28_700, now: t + 28_800) <= 0)
    }
    /// Only the real site may open screens through a web link.
    @Test func lookAlikeLinksAreIgnored() {
        let r = Router.shared; r.open("arcade"); #expect(r.tab == .arcade)
        for u in ["https://evilmohammedsufyan.com/?cv=1", "https://mohammedsufyan.com.evil.example/?cv=1", "http://www.mohammedsufyan.com/?cv=1"] { r.open(URL(string: u)!); #expect(r.tab == .arcade) }
        r.open(URL(string: "https://www.mohammedsufyan.com/?skill=Kubernetes")!); #expect(r.tab == .work); #expect(SkillsScreen.start == ["Kubernetes"]); SkillsScreen.start = []
        r.open("home")
    }
    @Test func sharedFilterLinksMatchTheWebsite() {
        #expect(ShareFilter.link(["Zero Trust", "AWS"])?.absoluteString == API.site + "/?skill=AWS&skill=Zero%20Trust")
    }
    @Test func liveStatusListLoads() { #expect(site.raw.controls.array.count >= 10) }

    /// Closing the voice screen while an answer is on its way must leave it silent.
    @Test func closingVoiceDropsTheAnswer() async {
        let v = VoiceEngine(owner: true)
        await v.press(); #expect(v.phase == .listening)
        let answer = Task { await v.release() }
        await Task.yield(); v.stop(); await answer.value
        #expect(v.phase == .idle); #expect(v.caption.isEmpty); #expect(v.heard.isEmpty)
    }
    /// A call that is closed while it connects must not come back.
    @Test func closingVoiceStopsTheCall() async {
        let v = VoiceEngine(owner: true)
        let call = Task { await v.startLive() }
        while v.phase == .idle { await Task.yield() }
        v.stop(); await call.value
        #expect(v.phase == .idle); #expect(v.heard.isEmpty)
    }

    /// Assistants only answer in languages the owner allows.
    @Test func replyLanguageFollowsTheOwner() {
        #expect(ReplyLanguage.pick(["hi-IN", "ar-SA"], ["en-US", "hi-IN"], "en-US") == "hi-IN")
        #expect(ReplyLanguage.pick(["hi-IN", "ar-SA"], ["en-US", "ar-SA"], "en-US") == "ar-SA")
        #expect(ReplyLanguage.pick([nil, "ta-IN"], ["en-US", "te-IN"], "te-IN") == "te-IN")
        #expect(ReplyLanguage.pick([nil, nil], ["en-US"], "ur-IN") == "en-US")
    }

    /// The server must accept what the app reports, unchanged.
    @Test func visitReportsFitTheServer() throws {
        let v = Visits.shared; v.reset(); #expect(v.body() == nil)
        v.read("skills", 1); v.read("skills", 4); v.arcadeOpened(); v.played("packet-runner"); v.finished("packet-runner", seconds: 42, score: 900); v.picked(["Python"])
        let got = core.call("insights", "parseInsightsBeacon", try #require(v.body()))
        #expect(got.device.string == "mobile"); #expect(got.skills.strings == ["Python"])
        let s = got.sections.array.first; #expect(s?.id.string == "skills"); #expect(s?.seconds.int == 5); #expect(s?.viewed.bool == true)
        let g = got.arcade.games.array.first; #expect(got.arcade.opens.int == 1); #expect(g?.plays.int == 1); #expect(g?.finishes.int == 1); #expect(g?.seconds.int == 42); #expect(g?.best.int == 900)
        v.reset(); #expect(v.body() == nil)
    }

    /// News sent to another part of the portfolio has to pass that part's own checks.
    @Test func newsFitsTheOtherSections() {
        let p = ["title": "Zero Trust keynote", "summary": "Spoke about governed security data at a large summit.", "date": "DEC 2026", "linkUrl": ""]
        #expect(core.call("content", "validateCertificationDraft", core.call("content", "announcementToCertificationDraft", p).dict).valid.bool)
        #expect(core.call("content", "validateAwardDraft", core.call("content", "announcementToAwardDraft", p).dict).valid.bool)
        #expect(core.call("content", "validateDisciplineDraft", ["title": p["title"]!, "status": "ANNOUNCED", "description": p["summary"]!, "technologies": ["Announced update"], "level": 90] as [String: Any]).valid.bool)
    }

    @Test func missingTranslationsAreFound() {
        let c: [String: Any] = ["announcements": [["title": "Zebra lantern harbour", "summary": "Cloud"]], "disciplines": [Any](), "experience": [Any](), "awards": [Any](), "certifications": [Any](), "recommendations": [Any](), "notices": [Any]()]
        #expect(core.call("words", "missing", "hi-IN", ["Cloud": "x"], c).strings == ["Zebra lantern harbour"])
        #expect(core.call("words", "missing", "hi-IN", ["Cloud": "x", "Zebra lantern harbour": "y"], c).strings.isEmpty)
        #expect(core.call("words", "missing", "en-GB", [String: String](), c).strings.isEmpty)
    }
    @Test func cvTotalsMatchTheWebsite() throws {
        let now = Date.now.timeIntervalSince1970 * 1000
        func r(_ a: String, _ v: String, _ c: String, _ vpn: Bool = false) -> JSON { JSON(["action": a, "formatLabel": a == "pdf" ? "Full CV" : "", "verificationStatus": v, "country": c, "isVpnSuspected": vpn, "sessionId": c, "createdAtMs": now]) }
        let l = [r("pdf", "otp_verified", "India"), r("pdf", "mx_verified", "India", true), r("rolefit", "repeat_session", "Germany"), r("booking", "", "")]
        let f = CvFacts(l)
        #expect(f.otp == 1); #expect(f.mx == 1); #expect(f.back == 1); #expect(f.phone == 1); #expect(f.vpn == 1)
        let formats: [String] = f.formats.map { $0.0 }; #expect(formats == ["Full CV"]); #expect(f.unlocks.count == 2); #expect(f.places.first?.0 == "India")
        #expect(CvFacts.daily(l, 7).count == 7); #expect(CvFacts.daily(l, 7).last?.1 == 4)
        let u = try #require(CvReport.pdf(Array(repeating: l[0], count: 40), dark: true)); #expect(CGPDFDocument(u as CFURL)?.numberOfPages == 4)
    }

    @Test func sharedCvLinkKeepsItsChoices() throws {
        let a = CvConfig(); a.preset = "custom"; a.on = ["skills", "awards"]; a.order = ["skills"] + CvConfig.firstOrder.filter { $0 != "skills" }; a.color = "rose"; a.spacing = "relaxed"; a.radars = false
        func items(_ u: URL) -> [URLQueryItem] { URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems ?? [] }
        let b = CvConfig(); b.take(items(a.link(light: true)))
        #expect(b.preset == "custom"); #expect(b.on == a.on); #expect(b.order == a.order); #expect(b.color == "rose"); #expect(b.spacing == "relaxed"); #expect(!b.radars); #expect(b.light == true)
        let c = CvConfig(); c.take(items(try #require(URL(string: API.site + "/?cv=full&theme=pink&accent=red&order=bad,skills,skills"))))
        #expect(c.preset == "full"); #expect(c.light == nil); #expect(c.color == CvConfig().color); #expect(c.order.first == "skills"); #expect(c.order.count == 7)
    }

    @Test func redirectsStayOnTheSameHost() {
        let a = URL(string: API.site + "/api/chat/status")
        #expect(a?.host() == "www.mohammedsufyan.com") // the plain address forwards, which the app refuses
        #expect(SameHost.allows(a, URL(string: API.site + "/api/chat/status/")))
        for bad in ["https://example.com/api", "http://mohammedsufyan.com/api", "https://mohammedsufyan.com.example.com/"] { #expect(!SameHost.allows(a, URL(string: bad))) }
    }

    @Test func whatsAppGetsTheWholeLink() throws {
        let link = try #require(URL(string: API.site + "/?cv=full&theme=light")), p = Parcel(subject: "CV", link: link, file: nil)
        for u in [p.whatsApp, p.whatsAppWeb] {
            let q = URLComponents(url: try #require(u), resolvingAgainstBaseURL: false)?.queryItems ?? []
            #expect(q.count == 1); #expect(q.first?.value?.hasSuffix(link.absoluteString) == true)
        }
    }

    @Test func liveNotesAreToldApartFromQuestions() {
        #expect(AssistantModel.note("@Mohammed are you free on Friday?") == "are you free on Friday?")
        #expect(AssistantModel.note("/msg hello") == "hello")
        #expect(AssistantModel.note("What has @mohammed built?") == nil)
    }

    @Test func humanCheckStaysOnItsOwnPage() {
        func ok(_ u: String, main: Bool, loaded: Bool = true) -> Bool { Turnstile.allows(URL(string: u), main: main, loaded: loaded) }
        #expect(ok(API.site, main: true, loaded: false)); #expect(!ok(API.site, main: true))
        #expect(!ok("https://evil.example/", main: true, loaded: false)); #expect(ok("https://challenges.cloudflare.com/x", main: false)); #expect(ok("about:srcdoc", main: false))
        for u in ["http://challenges.cloudflare.com/x", "https://challenges.cloudflare.com.evil.example/", "https://evil.example/", "javascript:alert(1)", "tel:123"] { #expect(!ok(u, main: false)) }
    }

    /// Owner switches: what the app saves is what the website reads, and what the app reads back.
    @Test func ownerSwitchesReachTheWebsiteAndBack() {
        let gov = { (f: String, d: Any) in Core.shared.call("gov", f, d) }
        let before = gov("sanitizePortfolioSettings", [String: Any]())
        let switches = ["requireOtpForArchitecture", "requireOtpForCaseStudies", "requireOtpForRoleFit", "requireOtpForCv", "requireOtpForBooking", "requireOtpForContact", "requireOtpForChat", "enableArcade", "enableCaseStudies", "enablePortfolioArchitecture"]
        for k in switches {
            #expect(before[k].exists, "\(k) is not a setting the website knows")
            let was = before[k].bool
            let saved = gov("sanitizePortfolioSettings", before.dict.merging([k: !was]) { _, b in b })   // portfolio_settings/global
            let shared = gov("toPublicPortfolioSettings", saved.dict)                                      // portfolio_settings/public
            let server = Core.shared.call("misc", "buildOwnerPolicySyncPayload", [Any](), saved.dict)      // what the server is told, and answers at /api/access-config
            let read = JSON(gov("mergePublicPortfolioSettings", shared.dict).dict.merging(Site.switches(server)) { _, b in b }) // what visitors get, on both
            #expect(saved[k].bool == !was, "\(k) was not saved")
            #expect(read[k].bool == !was, "\(k) did not reach visitors")
            for o in switches where o != k { #expect(read[o].bool == before[o].bool, "\(k) also changed \(o)") }
        }
    }
    @Test func aBrokenAnswerKeepsTheLocksOn() {
        #expect(Site.switches(JSON(["requireOtpForArchitecture": "false", "requireOtpForCv": NSNull()])).isEmpty)
        #expect(Site.switches(JSON(["requireOtpForArchitecture": false])) == ["requireOtpForArchitecture": false])
    }
    @Test func rememberedSwitchesNeverOpenALock() {
        let kept = Site.remembered(JSON(["requireOtpForArchitecture": false, "requireOtpForBooking": false, "enableArcade": false]))
        #expect(!kept.requireOtpForArchitecture.exists && !kept.requireOtpForBooking.exists); #expect(kept.enableArcade.exists && !kept.enableArcade.bool)
        let was = Site.shared.settings; defer { Site.shared.setSettings(was) }
        Site.shared.setSettings(kept); #expect(!Gate.shared.isOpen(.architecture) && !Gate.shared.isOpen(.booking))
    }
    @Test func announcementsFollowTheWebsitesOrder() {
        func n(_ id: String, _ at: Int = 0, _ s: String = "published") -> JSON { JSON(["id": id, "scheduledAtMs": at, "status": s]) }
        let l = Firestore.inOrder([n("new"), n("old"), n("both", 5)], due: [n("planned", 9, "scheduled"), n("both", 5, "scheduled")])
        #expect(l.map(\.id.string) == ["planned", "both", "new", "old"]); #expect(l.allSatisfy { $0.status.string == "published" })
    }
    @Test func announcementsMadeTogetherGoByMonth() {
        func n(_ d: String, _ at: String) -> JSON { JSON(["id": d, "date": d, "createdAt": at, "status": "published"]) }
        let a = "2026-11-28T09:51:07.706Z"
        #expect(Firestore.inOrder([n("DECEMBER 2026", "2026-12-19T06:15:26Z"), n("MARCH 2026", a), n("Soon", a), n("APRIL 2026", a), n("OCTOBER 2026", a)], due: []).map(\.id.string) == ["DECEMBER 2026", "OCTOBER 2026", "APRIL 2026", "MARCH 2026", "Soon"])
        #expect(Firestore.month("DECEMBER 2025") < Firestore.month("Jan 2026"))
    }
    @Test func duePostsAskForEveryConditionOfTheRule() {
        let f = JSON(Firestore.dueFilter(Date(timeIntervalSince1970: 1000))).compositeFilter.filters.array.map(\.fieldFilter)
        #expect(f.map { $0.field.fieldPath.string + " " + $0.op.string } == ["status EQUAL", "scheduledAtMs GREATER_THAN", "scheduledAtMs LESS_THAN_OR_EQUAL"])
        #expect(f.map { $0.value.stringValue.string + $0.value.integerValue.string } == ["scheduled", "0", "940000"])
    }
    @Test func turningOffACodeOpensThatSectionOnly() {
        let keep = Site.shared.settings; defer { Site.shared.setSettings(keep) }
        for a in [GateAction.architecture, .casestudies, .rolefit, .booking] {
            for on in [true, false] {
                Site.shared.setSettings(JSON(keep.dict.merging([a.setting: on]) { _, b in b }))
                #expect(Gate.shared.isOpen(a) == !on, "\(a.rawValue) with the code \(on ? "on" : "off")")
            }
        }
    }
}
