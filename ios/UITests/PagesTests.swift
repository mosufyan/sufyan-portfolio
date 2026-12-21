import XCTest

/// Opens every page, scrolls to its end, and saves each screenful with the words on it. Runs only when asked: TEST_RUNNER_OUT names the folder.
final class PagesTests: XCTestCase {
    static let visitor = ["home", "role/0", "role/3", "news", "settings", "language", "work", "experience", "skills", "certs", "awards", "recs", "education", "cv", "architecture", "CASES", "flow/arcade", "flow/role-fit", "flow/insights", "flow/backup", "flow/owner-assistant", "flow/s2s", "flow/ptt", "flow/otp", "flow/chat", "flow/security", "flow/system", "arcade", "howto/packet-runner", "connect", "share", "book", "message", "rolefit", "search", "terminal", "ask", "voice", "chat"]
    static let owner = ["today", "inbox", "insights", "controls", "chat/s1", "list/news"] + ["assistant", "cv", "speed", "arcade", "incident", "content", "languages", "festive", "locks", "ai", "alerts", "delegates", "audit", "backup", "profile", "settings/arcade", "settings/assistant", "settings/availability", "settings/cases", "settings/features"]

    private func words(_ s: XCUIElementSnapshot, _ o: inout [String]) {
        for t in [s.label, s.value as? String ?? "", s.placeholderValue ?? ""] where !t.isEmpty && !o.contains(t) { o.append(t) }
        for c in s.children { words(c, &o) }
    }
    func testEveryPage() throws {
        let env = ProcessInfo.processInfo.environment
        guard let out = env["OUT"] else { throw XCTSkip("Only for photo runs") }
        let cases = (env["CASES"] ?? "").split(separator: ",").map { "case/" + $0 }
        let pages = (Self.visitor + Self.owner.map { "owner/" + $0 }).flatMap { $0 == "CASES" ? cases : [$0] }
        let only = env["ONLY"].map { $0.split(separator: ",").map(String.init) }
        try FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
        var all = ""
        for p in pages where only?.contains(p) ?? true {
            let app = XCUIApplication()
            app.launchArguments = ["-screen", p, "-locale", env["LOCALE"] ?? "en-US", "-live", "NO", "-gates", "open", "-festiveDismissed", "x", "-theme", env["THEME"] ?? "light", "-amber", env["AMBER"] ?? "NO"]
            app.launch(); _ = app.buttons.firstMatch.waitForExistence(timeout: 10); Thread.sleep(forTimeInterval: p == "cv" || p == "share" ? 5 : 1.6)
            var seen: [String] = []
            for n in 0..<14 {
                var now: [String] = []; if let s = try? app.snapshot() { words(s, &now) }
                let fresh = now.filter { !seen.contains($0) }
                if n > 0 && fresh.isEmpty { break }
                seen += fresh
                let f = out + "/" + p.replacingOccurrences(of: "/", with: "_") + String(format: "-%02d.jpg", n)
                try XCUIScreen.main.screenshot().image.jpegData(compressionQuality: 0.6)?.write(to: URL(fileURLWithPath: f))
                let a = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)), b = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.16))
                a.press(forDuration: 0.02, thenDragTo: b, withVelocity: 1600, thenHoldForDuration: 0.1)
            }
            all += "## \(p)\n" + seen.joined(separator: "\n") + "\n\n"
            try all.write(toFile: out + "/words.txt", atomically: true, encoding: .utf8)
            XCTAssertEqual(app.state, .runningForeground, "\(p) closed the app")
        }
    }
}
