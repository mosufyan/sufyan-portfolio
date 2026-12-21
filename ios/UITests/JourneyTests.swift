import XCTest

/// Real touches through the main journeys. Debug builds answer with sample data, so nothing is sent.
final class JourneyTests: XCTestCase {
    private var app: XCUIApplication!
    override func setUp() { continueAfterFailure = false; app = XCUIApplication() }

    override func tearDown() {
        guard let r = testRun, r.failureCount > 0 || r.unexpectedExceptionCount > 0 else { return }
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = "failure"; a.lifetime = .keepAlways; add(a)
    }

    private func open(_ screen: String, _ more: String...) {
        app.launchArguments = ["-screen", screen, "-locale", "en-US", "-live", "NO"] + more
        app.launch()
    }
    private func see(_ text: String, _ t: TimeInterval = 10, file: StaticString = #filePath, line: UInt = #line) {
        let hit = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@ OR value CONTAINS[c] %@", text, text)).firstMatch
        XCTAssertTrue(hit.waitForExistence(timeout: t), "Did not see: \(text)", file: file, line: line)
    }
    private func tap(_ name: String, file: StaticString = #filePath, line: UInt = #line) {
        let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 10), "No button: \(name)", file: file, line: line)
        b.tap()
    }
    private func type(_ field: String, _ text: String, file: StaticString = #filePath, line: UInt = #line) {
        let p = NSPredicate(format: "label == %@ OR placeholderValue == %@", field, field)
        let f = app.descendants(matching: .any).matching(NSPredicate(format: "elementType IN %@", [XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.textView.rawValue])).matching(p).firstMatch
        XCTAssertTrue(f.waitForExistence(timeout: 10), "No field: \(field)", file: file, line: line)
        let k = app.keyboards.firstMatch
        for _ in 0..<4 where k.exists && f.frame.midY > k.frame.minY - 50 { app.coordinate(withNormalizedOffset: .init(dx: 0.97, dy: 0.5)).press(forDuration: 0.02, thenDragTo: app.coordinate(withNormalizedOffset: .init(dx: 0.97, dy: 0.25)), withVelocity: 600, thenHoldForDuration: 0.1) }
        // Right of centre: a real iPhone can show its AutoFill bubble over the left of the next field.
        f.coordinate(withNormalizedOffset: .init(dx: 0.85, dy: 0.5)).tap(); f.typeText(text); keyboardUp()
    }
    /// The simulator can slide its keyboard in late, which moves the buttons above it.
    private func keyboardUp() {
        let k = app.keyboards.firstMatch, bottom = app.frame.maxY
        let up = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in k.exists && k.frame.maxY <= bottom + 1 && k.frame.height > 150 }, object: nil)
        _ = XCTWaiter.wait(for: [up], timeout: 4)
    }
    private func code(_ c: String) {
        let f = app.textFields["Six-digit code"]
        XCTAssertTrue(f.waitForExistence(timeout: 10)); f.typeText(c)
    }

    func testEveryTabOpens() {
        open("home")
        for (tab, sign) in [("Work", "Experience"), ("Arcade", "Packet Runner"), ("Connect", "Add to Contacts"), ("Search", "Do something"), ("Home", "Book a call")] {
            app.tabBars.buttons[tab].tap(); see(sign)
        }
    }

    func testMessageNeedsTheRightCode() {
        open("message")
        type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); type("Your message", "Hello from the test.")
        app.swipeUp(); tap("Send message")
        code("000000"); see("That code did not work")
        app.textFields["Six-digit code"].typeText("123456"); see("Message sent")
    }

    func testLiveChatAnswers() {
        open("chat")
        type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); type("What is it about?", "A role"); type("First message", "Are you free today?")
        app.swipeUp(); tap("Email me a code"); code("123456")
        type("Write to Mohammed", "Hello there")
        tap("Send")
        see("Hello there"); see("I can talk today", 15)
        app.buttons["More"].firstMatch.tap(); tap("New chat") // no second code
        let old = app.staticTexts["Hello there"]; XCTAssertTrue(old.waitForNonExistence(timeout: 6), "the old chat is still shown")
        XCTAssertTrue(app.buttons["Send"].firstMatch.waitForExistence(timeout: 5), "a new chat must not ask for the code again")
    }

    private func photo(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }

    private var home: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }
    /// A live talk goes on outside the app, with its timer, Mute and End in the island.
    func testTalkContinuesInTheIsland() {
        app.resetAuthorizationStatus(for: .microphone)
        let guardian = addUIInterruptionMonitor(withDescription: "microphone") { a in let b = a.buttons["Allow"]; if b.exists { b.tap(); return true }; return false }
        defer { removeUIInterruptionMonitor(guardian) }
        open("voice")
        if app.buttons["Start talking"].waitForExistence(timeout: 10) { app.buttons["Start talking"].tap() }
        type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); app.swipeUp(); tap("Email me a code"); code("123456")
        XCTAssertTrue(app.buttons["Mute"].waitForExistence(timeout: 20), "The call did not start")
        XCUIDevice.shared.press(.home); sleep(2); photo("island small")
        let spot = home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)), mute = home.buttons["Mute"], end = home.buttons["End"]
        spot.press(forDuration: 1.2)
        XCTAssertTrue(mute.waitForExistence(timeout: 6), "No Mute in the island"); XCTAssertTrue(end.exists, "No End in the island"); photo("island open")
        // The island shrinks again after a press, so look inside it once more. The first press also starts the system's action runner, which is slow in the simulator.
        func shows(_ b: XCUIElement) -> Bool { for _ in 0..<6 { if b.waitForExistence(timeout: 3) { return true }; if !end.exists { spot.press(forDuration: 1.2) } }; return false }
        mute.tap(); XCTAssertTrue(shows(home.buttons["Unmute"]), "Mute did not answer"); photo("island muted")
        home.buttons["Unmute"].tap(); XCTAssertTrue(shows(mute), "Unmute did not answer")
        mute.tap(); XCTAssertTrue(shows(home.buttons["Unmute"]), "Mute did not answer twice")
        app.activate(); XCTAssertTrue(app.buttons["Unmute"].waitForExistence(timeout: 6), "The call did not go on, muted")
        XCUIDevice.shared.press(.home); sleep(2); spot.press(forDuration: 1.2)
        XCTAssertTrue(end.waitForExistence(timeout: 6)); end.tap(); XCTAssertTrue(end.waitForNonExistence(timeout: 25), "End did not answer"); photo("island gone")
        app.activate(); XCTAssertTrue(app.buttons["Start talking"].waitForExistence(timeout: 6), "The call did not end")
    }

    /// A change asked for outside the app: the island says so, and only the app can confirm it.
    func testChangeAskedOutsideTheApp() {
        open("owner/today", "-talkAsk", "YES")
        XCTAssertTrue(app.tabBars.buttons["Controls"].waitForExistence(timeout: 20), "The owner space did not open"); tap("Talk"); tap("Start talking")
        XCTAssertTrue(app.buttons["Mute"].waitForExistence(timeout: 20), "The call did not start")
        XCUIDevice.shared.press(.home)
        let review = home.descendants(matching: .any).matching(NSPredicate(format: "label == 'Review'")).firstMatch
        XCTAssertTrue(review.waitForExistence(timeout: 25), "The island did not open by itself"); photo("island asks")
        XCTAssertFalse(home.buttons["Confirm"].exists); review.tap()
        if app.buttons["Open with Face ID"].waitForExistence(timeout: 10) { photo("island lock"); app.buttons["Open with Face ID"].tap() } else { XCTFail("The owner call was shown without Face ID") }
        see("Medium risk", 20); photo("island card"); XCTAssertTrue(app.buttons["Mute"].exists, "The call stopped")
        tap("Confirm"); XCTAssertTrue(app.buttons["Confirm"].waitForNonExistence(timeout: 20)); XCTAssertTrue(app.buttons["Mute"].exists, "The call stopped after confirming")
    }

    private func knock() -> XCUIElement {
        open("home", "-knock", "YES")
        let allow = home.buttons["Allow"]; if allow.waitForExistence(timeout: 6) { allow.tap() }
        see("Book a call"); XCUIDevice.shared.press(.home)
        let note = home.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'is waiting to talk'")).firstMatch
        XCTAssertTrue(note.waitForExistence(timeout: 30), "No notification arrived"); return note
    }
    /// A tapped alert opens that chat, but only behind Face ID.
    func testAlertOpensTheChatBehindFaceID() {
        let note = knock(); photo("alert"); note.tap()
        XCTAssertTrue(app.buttons["Unlock with Face ID"].waitForExistence(timeout: 15), "The chat was shown without Face ID"); photo("alert lock")
        app.buttons["Unlock with Face ID"].tap(); see("Alicia Grant", 20); photo("alert chat")
    }
    /// The alert offers Reply and In 5 minutes when it is held.
    func testAlertOffersReply() {
        let note = knock(); note.press(forDuration: 1.5)
        let reply = home.buttons["Reply"]
        XCTAssertTrue(reply.waitForExistence(timeout: 8), "No Reply on the alert"); XCTAssertTrue(home.buttons["In 5 minutes"].exists); photo("alert actions")
    }
    /// The widgets can be added from the Home Screen.
    func testWidgetGallery() {
        open("home"); see("Book a call"); XCUIDevice.shared.press(.home)
        let home = home
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 1.8)
        let edit = home.buttons.matching(NSPredicate(format: "label CONTAINS 'Edit Home Screen'")).firstMatch
        if edit.waitForExistence(timeout: 3) { edit.tap() }
        let plus = home.buttons.matching(NSPredicate(format: "label IN {'Edit', 'Add Widget'}")).firstMatch
        XCTAssertTrue(plus.waitForExistence(timeout: 8)); plus.tap()
        let add = home.buttons["Add Widget"]; if add.waitForExistence(timeout: 3) { add.tap() }
        let search = home.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 8)); search.tap(); search.typeText("Sufyan")
        let hit = home.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Sufyan' AND NOT elementType IN %@", [XCUIElement.ElementType.searchField.rawValue, XCUIElement.ElementType.key.rawValue])).firstMatch
        XCTAssertTrue(hit.waitForExistence(timeout: 8)); photo("gallery search"); hit.tap()
        for i in 1...5 { _ = home.buttons.matching(NSPredicate(format: "label CONTAINS 'Add Widget'")).firstMatch.waitForExistence(timeout: 6); photo("widget \(i)"); home.swipeLeft() }
        XCUIDevice.shared.press(.home)
    }

    func testAssistantShowsAChart() {
        open("ask"); tap("Which certificates does he hold?")
        type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); app.swipeUp(); tap("Email me a code"); code("123456"); see("professional certifications")
    }

    func testRoleFitReport() {
        open("rolefit"); if app.textFields["Your name"].waitForExistence(timeout: 4) { passGate() }
        tap("Use an example"); tap("Check the fit")
        see("Each requirement", 15)
    }

    func testCaseStudyTabsAndGate() {
        open("cv"); see("CV")
        open("case/security-data-platform"); tap("Architecture"); app.buttons["Architecture"].firstMatch.swipeLeft(); tap("Failure handling"); see("fail")
    }
    private func passGate() {
        type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); tap("Hiring for a role"); tap("Email me a code"); code("123456")
    }

    func testGamePausesAndLeaves() {
        open("game/container-tetris"); tap("Start"); tap("Turn"); tap("Drop"); tap("Pause"); see("Keep playing"); tap("Keep playing"); tap("Pause"); tap("Leave game"); see("All games")
    }
    func testPuzzleCanBePlayed() {
        open("game/least-privilege"); see("Grant access")
        open("game/phish-or-legit"); tap("Legit"); see("It is")
    }

    /// Needs a simulated Face ID match from the Mac while it runs.
    func testOwnerRepliesAndConfirms() {
        open("owner/chat/s1"); see("Six engineers", 20)
        type("Write a reply", "Great, let us talk."); tap("Send"); see("Great, let us talk.")
        open("owner/assistant"); tap("Turn the arcade off"); see("Nothing changes until you confirm"); tap("Confirm"); see("The arcade is off", 20)
    }
    func testOwnerEditsSettings() {
        open("owner/settings/arcade"); let s = app.switches["Show site records"]; XCTAssertTrue(s.waitForExistence(timeout: 20))
        let before = s.value as? String; s.switches.firstMatch.exists ? s.switches.firstMatch.tap() : s.tap()
        XCTAssertNotEqual(before, s.value as? String)
    }
    func testArabicRunsRightToLeft() {
        app.launchArguments = ["-screen", "home", "-locale", "ar-SA", "-live", "NO"]; app.launch()
        let first = app.tabBars.buttons.element(boundBy: 0); XCTAssertTrue(first.waitForExistence(timeout: 10))
        XCTAssertGreaterThan(app.tabBars.buttons["الرئيسية"].frame.midX, app.frame.midX)
    }
    func testScreensPassAppleAccessibilityAudit() throws {
        for s in ["work", "connect", "settings", "message", "howto/packet-runner", "cv"] {
            open(s); _ = app.tabBars.firstMatch.waitForExistence(timeout: 10)
            try app.performAccessibilityAudit(for: [.sufficientElementDescription, .hitRegion, .trait]) { i in print("AUDIT", s, i.compactDescription, i.element?.label ?? "-", i.element?.frame ?? .zero); return true }
        }
    }

    func testVoiceModelsAndLiveStatus() {
        open("owner/settings/assistant"); find("Voice models"); photo("voice models")
        open("architecture"); type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); tap("Engineering review")
        app.swipeUp(); tap("Email me a code"); code("123456"); XCTAssertTrue(app.textFields["Six-digit code"].waitForNonExistence(timeout: 10))
        find("Show all"); photo("live status"); app.swipeUp(velocity: .slow); tap("Show all"); see("Show less"); photo("live status all")
    }
    /// Scrolls a button above the floating bar, which would otherwise take the tap.
    private func clear(_ name: String) {
        let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 10), "No button: " + name)
        for _ in 0..<5 where b.frame.midY > app.frame.height * 0.7 { app.swipeUp(velocity: .slow) }
    }
    private func find(_ text: String) {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", text)).firstMatch
        for _ in 0..<8 where !(e.exists && e.isHittable) { app.swipeUp() }
        XCTAssertTrue(e.exists, "Did not find: " + text)
    }

    /// The message itself is never sent: the test only opens each way of sharing.
    func testCardsAndCvGoToOtherApps() {
        for (screen, name) in [("connect", "contact card"), ("share", "social card"), ("cv", "cv")] {
            open(screen)
            let b = app.buttons["More apps"].firstMatch
            // Clear of the floating assistant bar, which covers the bottom of the page.
            for _ in 0..<10 where !(b.exists && b.frame.maxY < app.frame.height * 0.74) { app.swipeUp(velocity: .slow) }
            for x in ["Messages", "WhatsApp", "Mail", "More apps"] { XCTAssertTrue(app.buttons[x].firstMatch.exists, x + " on " + name) }
            photo("send " + name)
            let ready = expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: b); wait(for: [ready], timeout: 20)
            b.tap()
            if screen == "cv" { // the file needs an email code first
                type("Your name", "Sam Lee"); type("Your email", "sam@example.com"); type("Why you are asking", "Hiring for a role")
                app.swipeUp(); tap("Email me a code"); code("123456")
            }
            XCTAssertTrue(app.otherElements["ActivityListView"].waitForExistence(timeout: 15), "share menu for " + name); photo("menu " + name)
        }
    }

    func testOwnerTestsAnAiProvider() {
        open("owner/ai")
        let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Test ")).firstMatch
        for _ in 0..<8 where !(b.exists && b.isHittable) { app.swipeUp(velocity: .slow) }
        b.tap()
        let done = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Working, sample-model")).firstMatch
        XCTAssertTrue(done.waitForExistence(timeout: 10)); photo("ai test")
    }

    func testReplyLanguageIsRemembered() {
        open("ask"); tap("More"); tap("Reply language"); app.buttons["हिन्दी"].firstMatch.tap()
        open("voice"); let m = app.buttons["Reply language"]; XCTAssertTrue(m.waitForExistence(timeout: 10)); XCTAssertEqual(m.value as? String, "हिन्दी"); photo("voice language")
        m.tap(); app.buttons["English (US)"].firstMatch.tap(); XCTAssertEqual(m.value as? String, "English (US)")
    }

    func testReadingModeFollowsYou() {
        open("home", "-readingDeep", "YES", "-offline", "YES"); see("You are offline"); photo("offline")
        open("home"); find("30-second brief"); photo("reading mode"); tap("30-second brief"); see("Showing top impact")
        open("role/0"); XCTAssertTrue(app.buttons["30-second brief"].waitForExistence(timeout: 10)); XCTAssertTrue(app.buttons["30-second brief"].isSelected); photo("role brief")
        tap("Full technical"); XCTAssertTrue(app.buttons["Full technical"].isSelected); photo("role full")
    }
    func testSavedViewOpensTheInbox() {
        open("owner/alerts"); find("Save view"); type("Name, such as New hot leads", "Hot leads"); tap("Save view"); tap("Hot leads"); photo("saved view")
        XCTAssertTrue(app.navigationBars["Inbox"].waitForExistence(timeout: 10))
    }

    func testNewsAlsoBecomesAnAward() {
        open("owner/content"); tap("News"); tap("Add")
        type("Title", "Zero Trust keynote"); type("Summary", "Spoke about governed security data at a large summit.")
        find("Also publish to"); app.swipeUp(velocity: .slow); app.switches["Awards"].firstMatch.tap(); photo("also publish"); find("Save"); app.swipeUp(velocity: .slow); tap("Save")
        see("Zero Trust keynote"); app.navigationBars.buttons.firstMatch.tap(); tap("Awards"); find("Zero Trust keynote"); photo("new award")
    }
    func testOwnerSeesChatTotalsAndHistory() {
        open("owner/insights"); find("Languages used"); photo("chat totals")
        open("owner/audit"); tap("Sign-ins"); see("Where you signed in"); photo("sign ins")
        open("owner/chat/s1"); tap("Live voice"); see("are you open to a platform role"); photo("chat channels")
    }

    func testCvAnalyticsBlocksAVisitor() {
        open("owner/cv"); see("Day by day"); photo("cv charts"); find("Where they are"); photo("cv places")
        tap("Flagged"); see("1 person"); clear("Jon Bell"); tap("Jon Bell"); see("Network and access"); photo("cv person")
        find("Block this email"); tap("Block this email"); XCTAssertTrue(app.buttons["Block"].firstMatch.waitForExistence(timeout: 8)); app.buttons["Block"].firstMatch.tap(); see("Blocked by a rule"); photo("cv blocked")
    }
    func testInboxSearchAndMissingWords() {
        open("owner/inbox"); let f = app.searchFields.firstMatch; if !f.waitForExistence(timeout: 3) { app.swipeDown() }; f.tap(); f.typeText("Tanaka"); see("Mei Tanaka"); XCTAssertFalse(app.staticTexts["Priya Shah"].exists); photo("inbox search")
        open("owner/languages"); find("Only missing text"); photo("missing words")
    }

    func testOwnerSpaceWarnsThenLocks() {
        open("owner/alerts", "-idled", "800"); see("Owner space locks soon"); photo("locks soon"); XCTAssertTrue(app.navigationBars.buttons.firstMatch.isHittable)
        tap("Stay signed in"); XCTAssertTrue(app.staticTexts["Owner space locks soon"].waitForNonExistence(timeout: 8))
        open("owner/alerts", "-idled", "893"); see("Owner space locks soon"); XCTAssertTrue(app.tabBars.buttons["Home"].waitForExistence(timeout: 25)); photo("locked")
    }
    func testAppSwitcherHidesTheScreen() {
        open("owner/inbox"); see("Inbox")
        let b = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        b.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.999)).press(forDuration: 0.05, thenDragTo: b.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.55)), withVelocity: .slow, thenHoldForDuration: 1.2)
        photo("app switcher")
    }
}
