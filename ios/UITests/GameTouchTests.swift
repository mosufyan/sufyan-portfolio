import XCTest

/// Real touches on all 16 games, checked against the game's own state and not only the buttons.
final class GameTouchTests: XCTestCase {
    private var app = XCUIApplication()
    override func setUp() { continueAfterFailure = false }

    private func open(_ id: String, _ extra: [String] = []) {
        app = XCUIApplication()
        app.launchArguments = ["-screen", "game/" + id, "-probe", "YES", "-live", "NO", "-festiveDismissed", "x", "-techle", "null"] + extra; app.launch()
        XCTAssertTrue(probe.waitForExistence(timeout: 20), id + " did not open")
        if ["packet-runner", "firewall-defender", "container-tetris", "pipeline-snake", "oncall-hero"].contains(id) {
            let start = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Start'")).firstMatch
            XCTAssertTrue(start.waitForExistence(timeout: 10), id + " has no start button"); start.tap()
        }
    }
    private var probe: XCUIElement { app.descendants(matching: .any)["probe"].firstMatch }
    private var state: [String: Any] { (try? JSONSerialization.jsonObject(with: Data(probe.label.utf8))) as? [String: Any] ?? [:] }
    private func n(_ k: String) -> Int { (state["n"] as? [String: Int])?[k] ?? 0 }
    private func int(_ k: String) -> Int { (state[k] as? NSNumber)?.intValue ?? 0 }
    private func rows(_ k: String) -> [[String: Any]] { state[k] as? [[String: Any]] ?? [] }
    private func eventually(_ what: String, _ ok: () -> Bool) {
        let end = Date.now + 6; while Date.now < end { if ok() { return }; Thread.sleep(forTimeInterval: 0.1) }
        XCTFail(what + " | " + probe.label.prefix(500))
    }
    private func at(_ x: Double, _ y: Double) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .init(dx: x, dy: y)) }
    private func slide(_ a: XCUICoordinate, _ b: XCUICoordinate, _ v: Double, hold: Double = 0) { a.press(forDuration: 0, thenDragTo: b, withVelocity: .init(v), thenHoldForDuration: hold) }
    private func tapText(_ t: String) { let b = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", t)).firstMatch; XCTAssertTrue(b.waitForExistence(timeout: 6), t); b.tap() }

    func testPacketRunner() {
        open("packet-runner"); at(0.5, 0.5).tap(); eventually("tap jumps") { n("jumps") == 1 }; XCTAssertEqual(n("ducks"), 0)
        open("packet-runner"); slide(at(0.5, 0.4), at(0.5, 0.62), 1400); eventually("swipe down ducks") { n("ducks") == 1 }; XCTAssertEqual(n("jumps"), 0, "a duck must not start with a hop")
        open("packet-runner"); at(0.5, 0.5).press(forDuration: 1.5); eventually("hold jumps") { n("jumps") >= 1 }; XCTAssertEqual(n("jumps"), 1, "holding must not keep hopping")
    }
    func testFirewallDefender() {
        open("firewall-defender"); at(0.15, 0.5).tap(); eventually("quick tap aims and fires") { n("shots") >= 1 && n("minX") < 235 }
        slide(at(0.2, 0.6), at(0.9, 0.6), 900, hold: 0.4); eventually("drag follows the finger") { n("maxX") > 300 }
    }
    func testContainerTetris() {
        open("container-tetris"); app.buttons["Turn"].tap(); eventually("turn") { n("act.rotate") == 1 }
        slide(at(0.6, 0.35), at(0.2, 0.35), 2500); eventually("a fast drag counts every column") { n("act.move") >= 3 }; XCTAssertEqual(n("act.hard"), 0, "a sideways drag must not drop")
        let b = n("act.move"); app.buttons["Right"].press(forDuration: 1); eventually("holding a key repeats") { n("act.move") >= b + 4 }
        slide(at(0.5, 0.3), at(0.5, 0.5), 250); eventually("a slow pull lowers") { n("act.soft") >= 2 }; XCTAssertEqual(n("act.hard"), 0, "a slow pull must not drop")
        slide(at(0.5, 0.25), at(0.5, 0.6), 3500); eventually("a flick drops") { n("act.hard") == 1 }
    }
    func testPipelineSnake() {
        open("pipeline-snake"); slide(at(0.3, 0.5), at(0.6, 0.5), 1200); eventually("a sideways swipe turns") { n("turns") >= 1 }
    }
    func testOncallHero() {
        open("oncall-hero")
        eventually("a page is answered on touch") {
            guard let i = rows("tiles").firstIndex(where: { $0["incident"] is [String: Any] }), let name = rows("tiles")[i]["service"] as? String else { return false }
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name + ",")).firstMatch.tap(); return n("act.resolve") >= 1
        }
        eventually("resolved") { int("resolved") + int("falsePages") >= 1 }
    }
    func testCodeTyper() {
        open("code-typer"); let t = String((state["text"] as? String ?? "").prefix(14)); XCTAssertEqual(t.count, 14)
        app.typeText(t); eventually("typing moves on") { int("pos") == 14 && int("correctChars") == 14 && int("keystrokes") == 14 }
        let keys = int("keystrokes"); app.buttons["("].firstMatch.tap(); eventually("a symbol key types") { int("keystrokes") == keys + 1 }
    }
    func testScaleIt() {
        open("scale-it"); tapText("Send the traffic"); eventually("runs") { (state["result"] as? [String: Any])?["passed"] as? Bool == true }
        tapText("Next level"); eventually("next level") { int("level") == 1 }
        let app0 = (state["design"] as? [String: Int])?["app"] ?? 0
        tapText("Add App"); eventually("adds") { (state["design"] as? [String: Int])?["app"] == app0 + 1 }
        tapText("Remove App"); eventually("removes") { (state["design"] as? [String: Int])?["app"] == app0 }
    }
    func testTechle() {
        open("techle"); for k in ["C", "R", "A", "N", "X", "Delete", "E", "Enter"] { app.buttons[k].firstMatch.tap() }
        eventually("a word is entered") { (state["guesses"] as? [String])?.first?.uppercased() == "CRANE" }
    }
    func testPhishOrLegit() {
        open("phish-or-legit"); slide(at(0.5, 0.4), at(0.62, 0.4), 120, hold: 0.3); Thread.sleep(forTimeInterval: 0.5); XCTAssertEqual(rows("results").count, 0, "a small nudge must not answer")
        slide(at(0.6, 0.4), at(0.3, 0.4), 2500); eventually("a flick answers") { rows("results").count == 1 }
        tapText("Next"); eventually("next card") { int("index") == 1 }; tapText("Legit"); eventually("button answers") { rows("results").count == 2 }
    }
    func testTraceHunt() { open("trace-hunt"); tapText(rows("spans").last?["service"] as? String ?? "?"); eventually("picked") { int("tries") >= 1 || state["revealed"] as? Bool == true } }
    func testQueryLab() {
        open("query-lab"); let c = app.buttons[rows("chips").first?["label"] as? String ?? "?"].firstMatch; XCTAssertTrue(c.waitForExistence(timeout: 5)); c.tap()
        eventually("chosen") { (state["selected"] as? [String])?.count == 1 }; tapText("Run the query"); eventually("ran") { int("checks") == 1 }
    }
    func testLeastPrivilege() {
        open("least-privilege"); tapText(rows("permissions").first?["label"] as? String ?? "?"); eventually("granted") { (state["granted"] as? [String])?.count == 1 }
        tapText("Grant access"); eventually("sent") { int("submits") == 1 }
    }
    func testRegexRelay() {
        open("regex-relay"); let f = app.textFields["Pattern"].firstMatch; XCTAssertTrue(f.waitForExistence(timeout: 5)); f.tap(); f.typeText("FAIL")
        eventually("pattern") { state["pattern"] as? String == "FAIL" && (state["matched"] as? [String])?.isEmpty == false }
    }
    func testMergeConflict() { open("merge-conflict"); tapText(rows("choices").first?["label"] as? String ?? "?"); eventually("picked") { int("picks") == 1 } }
    func testRecallOrReject() {
        open("recall-or-reject"); tapText(String((rows("passages").first?["text"] as? String ?? "?").prefix(20))); eventually("kept") { (state["kept"] as? [String])?.count == 1 }
        tapText("Answer with these"); eventually("sent") { int("submits") == 1 }
    }
    func testTerminalCtf() {
        open("terminal-ctf"); tapText("ls -la"); eventually("key runs") { (state["history"] as? [String])?.count == 1 }
        let f = app.textFields.firstMatch; f.tap(); f.typeText("pwd\n"); eventually("typed command runs") { (state["history"] as? [String])?.count == 2 }
    }
}
