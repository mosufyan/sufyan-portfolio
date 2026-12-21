import Foundation
import JavaScriptCore

#if DEBUG
/// Replies for test builds, so trying the app never reaches real inboxes, chats or settings.
enum SampleServer {
    static var chat: [[String: Any]] = [["id": "1", "role": "system", "text": "Mohammed has been told you are here.", "createdAtMs": 1.0]]
    static var sessions: [[String: Any]] = [
        ["sessionId": "s1", "visitorName": "Alicia Grant", "visitorEmail": "alicia@example.com", "company": "Northwind", "interest": "Platform role", "status": "active", "updatedAtMs": now(-2), "messages": [
            ["id": "a", "role": "visitor", "channel": "s2s", "text": "Hi, are you open to a platform role in San Jose?", "createdAtMs": now(-6)], ["id": "b", "role": "owner", "text": "Yes. What does the team look like?", "createdAtMs": now(-4)], ["id": "c", "role": "visitor", "text": "Six engineers, mostly Python and Databricks.", "createdAtMs": now(-2)]]],
        ["sessionId": "s2", "visitorName": "Daniel Reed", "visitorEmail": "daniel@example.com", "company": "Contoso", "interest": "Document search", "status": "closed", "updatedAtMs": now(-190), "messages": [["id": "d", "role": "visitor", "text": "Thanks, that answers it.", "createdAtMs": now(-190)]]],
    ]
    static func now(_ min: Double) -> Double { (Date.now.timeIntervalSince1970 + min * 60) * 1000 }

    static func reply(_ method: String, _ path: String, _ body: JSON) async throws -> JSON {
        try? await Task.sleep(for: .milliseconds(250))
        let p = path.split(separator: "?").first.map(String.init) ?? path
        switch p {
        case "/api/status": return JSON(["ok": true, "controls": ["turnstile": true, "redis": true, "adminWrites": true, "mail": true, "sentry": false, "slackAlerts": true, "sessionSecret": true, "appCheck": true, "cloudflareEdge": true]])
        case "/api/access-config": return JSON(["turnstileSiteKey": ""])
        case "/api/arcade/records": return JSON(["records": ["packet-runner": 4820, "container-tetris": 12400, "pipeline-snake": 640, "techle": 600]])
        case "/api/cv-access", "/api/contact": return JSON(["ok": true, "status": "otp_required", "challengeId": "sample", "challengeToken": "sample", "maskedEmail": body.email.string.prefix(2) + "•••@" + (body.email.string.split(separator: "@").last ?? "")])
        case "/api/cv-verify-otp", "/api/contact-verify-otp", "/api/chat/live/verify":
            guard body.code.string != "000000" else { throw APIError(message: T("That code did not work. Check it and try again."), status: 400) }
            return JSON(["ok": true, "sessionReceipt": "sample", "receipt": "sample", "sessionId": "sample", "session": live])
        case "/api/booking-link": return JSON(["url": "https://example.com/"])
        case "/api/role-fit": return JSON(["score": 88, "verdict": "strong", "summary": "Security data platforms, Python and Databricks line up with current work. Go is not shown.", "requirements": [
            ["requirement": "Python services", "status": "met", "evidence": "Builds Python services and pipelines at Cisco and HCLTech."], ["requirement": "Databricks pipelines", "status": "met", "evidence": "Project Atlas data platform, plus two Databricks accreditations."],
            ["requirement": "Kubernetes and AWS", "status": "met", "evidence": "Ran multi-cloud vulnerability scanning; AWS certified."], ["requirement": "Terraform", "status": "partial", "evidence": "Infrastructure as code is listed, without a project named."], ["requirement": "Go", "status": "gap", "evidence": "Not covered in the published portfolio."]]])
        case "/api/chat/status": return JSON(["ownerOnline": true, "liveChat": true])
        case "/api/chat/live/start": chat = Array(chat.prefix(1)) + (body.openingMessage.string.isEmpty ? [] : [["id": "first", "role": "visitor", "text": body.openingMessage.string, "createdAtMs": now(0)]]); return JSON(["status": "otp_required", "challengeId": "sample", "challengeToken": "sample", "maskedEmail": body.email.string])
        case "/api/chat/live/sample/message":
            chat.append(["id": UUID().uuidString, "role": "visitor", "text": body["text"].string, "createdAtMs": now(0)])
            Task { try? await Task.sleep(for: .seconds(2)); chat.append(["id": UUID().uuidString, "role": "owner", "text": "Thanks for writing. I can talk today after 2.", "createdAtMs": now(0)]) }
            return JSON(["session": live])
        case "/api/chat/live/sample/new": chat = Array(chat.prefix(1)); return JSON(["session": live])
        case "/api/chat/live/sample": return JSON(["session": live])
        case "/api/chat/ask", "/api/chat/voice/turn": return answer(body.question.text ?? "How long has he worked with Kubernetes?")
        default: return owner(method, p, body)
        }
    }
    private static var live: [String: Any] { ["sessionId": "sample", "status": "active", "visitorName": "You", "messages": chat] }
    private static func answer(_ q: String) -> JSON {
        let r = JSON(text: answers?.objectForKeyedSubscript("visitorAnswer").call(withArguments: [q])?.toString() ?? "null")
        return JSON(["answer": r.answer.string, "transcript": q, "sources": r.sources.strings, "followUps": r.followUps.strings, "offerLiveAgent": r.offerLiveAgent.bool, "ownerOnline": true])
    }
    /// The website's own answer engine, bundled for test builds only. It needs no network.
    private static let answers: JSContext? = {
        guard let u = Bundle.main.url(forResource: "answers-debug", withExtension: "js"), let s = try? String(contentsOf: u, encoding: .utf8), let c = JSContext() else { return nil }
        c.evaluateScript("var process={env:{}},setInterval=()=>0,setTimeout=()=>0,clearInterval=()=>{},clearTimeout=()=>{},console={log(){},warn(){},error(){},info(){}};"); c.evaluateScript(s); return c
    }()
    static var ai: [String: Any] = ["failover": true, "claudeEnabled": true, "backupDailyCap": 50, "tasks": ["visitorChat": ["primary": "grok", "grokModel": "", "claudeModel": "", "timeoutSec": 0], "ownerAssistant": ["primary": "grok", "grokModel": "", "claudeModel": "", "timeoutSec": 0], "siteTranslation": ["primary": "claude", "grokModel": "", "claudeModel": "", "timeoutSec": 0]]]
    private static func owner(_ m: String, _ p: String, _ b: JSON) -> JSON {
        switch p {
        case "/api/owner/chat/sessions": return JSON(["sessions": sessions, "ownerOnline": true, "stats": ["botQuestions": 214, "liveRequests": 19, "liveSessions": 12, "openSessions": 1, "voiceTurns": 46, "voiceRealtimeSessions": 8, "voiceRealtimeMinutes": 40, "localeUsage": ["en-US": 171, "hi-IN": 28, "ar-SA": 15], "usage": ["voiceTurns": 5, "voiceRealtimeSessions": 2]]])
        case "/api/owner/chat/reply":
            if let i = sessions.firstIndex(where: { $0["sessionId"] as? String == b.sessionId.string }) { sessions[i]["messages"] = (sessions[i]["messages"] as? [Any] ?? []) + [["id": UUID().uuidString, "role": "owner", "text": b["text"].string, "createdAtMs": now(0)]]; return JSON(["session": sessions[i]]) }
        case "/api/owner/chat/close": if let i = sessions.firstIndex(where: { $0["sessionId"] as? String == b.sessionId.string }) { sessions[i]["status"] = "closed" }
        case "/api/owner/chat/delete": sessions.removeAll { $0["sessionId"] as? String == b.sessionId.string }
        case "/api/owner/assistant/ask", "/api/owner/assistant/voice/turn":
            let l = b.message.string.lowercased()
            if l.contains("email code") { return JSON(["reply": "I can stop asking for an email code before the CV. Nothing changes until you confirm.", "pendingAction": ["actionId": "act2", "op": "settings.patch", "summary": "Turn off the CV email code", "risk": "high", "before": ["requireOtpForCv": true], "after": ["requireOtpForCv": false]]]) }
            if l.contains("availab") { return JSON(["reply": "Here is the new availability line. Nothing changes until you confirm.", "pendingAction": ["actionId": "act3", "op": "settings.patch", "summary": "Change the availability line", "risk": "low", "before": ["availabilityText": "Open to conversations"], "after": ["availabilityText": "Open to senior platform roles"]]]) }
            if l.contains("arcade off") || l.contains("pause") || l.contains("turn off") { return JSON(["reply": "I can turn the arcade off for visitors. Nothing changes until you confirm.", "pendingAction": ["actionId": "act1", "op": "settings.patch", "summary": "Turn the arcade off", "risk": "medium", "before": ["enableArcade": true], "after": ["enableArcade": false]], "followUps": ["What changed this week?"]]) }
            let spoken = b.message.text ?? "Give me a dashboard of this week"
            let r = JSON(text: answers?.objectForKeyedSubscript("ownerAnswer").call(withArguments: [spoken, telemetry.encoded])?.toString() ?? "null")
            return JSON(["reply": r.reply.string, "transcript": spoken, "followUps": ["Show the sign-in flow diagram", "Show the inquiry funnel", "Turn the arcade off"]])
        case "/api/owner/assistant/confirm": return JSON(["reply": "Done. The arcade is off for visitors.", "ok": true])
        case "/api/owner/assistant/cancel": return JSON(["reply": "Cancelled. Nothing changed.", "ok": true])
        case "/api/owner/telemetry": return telemetry
        case "/api/owner/ai-providers/test": return JSON(["result": ["ok": b.provider.string == "grok", "model": "sample-model", "latencyMs": 840, "kind": "timeout"]])
        case "/api/owner/ai-providers":
            if m == "POST" { ai = b.config.dict }
            return JSON(["config": ai, "providers": [["id": "grok", "keySet": true, "state": "ok", "lastOkAtMs": now(-12)], ["id": "claude", "keySet": true, "state": "ok", "lastOkAtMs": now(-95)]], "lastSwitch": NSNull(), "backupUsedToday": 3])
        case "/api/owner/backup": return JSON(["format": "sample", "createdAt": Date.now.ISO8601Format(), "collections": [String: Any]()])
        case "/api/owner/backup/restore": return JSON(["ok": true, "applied": b.apply.bool, "backupCreatedAtIso": Date.now.ISO8601Format(), "summary": ["changes": 3, "invalidCount": 0, "settingsChanged": ["enableArcade"], "cms": ["announcements": ["create": 0, "update": 2, "unchanged": 8], "recognition": ["create": 0, "update": 0, "unchanged": 24]]]])
        default: break
        }
        return JSON(["ok": true])
    }
    private static var telemetry: JSON {
        let labels = ["overview", "experience", "case-studies", "skills", "certifications", "contact"], secs = [38, 64, 92, 41, 22, 30]
        return JSON(["pageviews": 1284, "pageviewUnique": 862, "ogShares": 73, "bookingClicks": 11, "bookingUnique": 9, "architectureViews": 46, "architectureUnique": 38, "pwaInstalls": 6, "vcfDownloads": 19, "vcfUnique": 17, "qrDownloads": 8, "qrUnique": 8, "socialCardDownloads": 4,
            "insights": ["vitals": [["metric": "LCP", "device": "mobile", "p75": 2000, "rating": "good", "goodPct": 86, "poorPct": 3, "samples": 412], ["metric": "INP", "device": "mobile", "p75": 150, "rating": "good", "goodPct": 92, "poorPct": 1, "samples": 388], ["metric": "CLS", "device": "mobile", "p75": 0.05, "rating": "good", "goodPct": 95, "poorPct": 1, "samples": 412], ["metric": "FCP", "device": "mobile", "p75": 1400, "rating": "good", "goodPct": 88, "poorPct": 4, "samples": 412], ["metric": "TTFB", "device": "mobile", "p75": 1200, "rating": "needs-improvement", "goodPct": 61, "poorPct": 9, "samples": 412]],
                "sections": zip(labels, secs).map { ["id": $0, "label": $0.replacingOccurrences(of: "-", with: " ").capitalized, "views": 600 - $1, "avgSeconds": $1] as [String: Any] }, "scrollDepth": [["milestone": 25, "pageviews": 980], ["milestone": 50, "pageviews": 710], ["milestone": 75, "pageviews": 470], ["milestone": 100, "pageviews": 298]],
                "topSkills": [["skill": "Databricks", "count": 41], ["skill": "Kubernetes", "count": 33], ["skill": "Python", "count": 29]], "roleFitRuns": 14,
                "arcade": ["opens": 212, "plays": 344, "players": 127, "games": [["id": "packet-runner", "label": "Packet Runner", "players": 61, "plays": 118, "finishes": 96, "avgSeconds": 74, "topScore": 4820], ["id": "container-tetris", "label": "Container Tetris", "players": 40, "plays": 81, "finishes": 60, "avgSeconds": 190, "topScore": 12400], ["id": "techle", "label": "Techle", "players": 38, "plays": 52, "finishes": 49, "avgSeconds": 96, "topScore": 600]]]] as [String: Any]])
    }
}
#else
enum SampleServer { static func reply(_ m: String, _ p: String, _ b: JSON) async throws -> JSON { throw APIError(message: "") } }
#endif
