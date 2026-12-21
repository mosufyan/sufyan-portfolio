import SwiftUI
import WebKit

/// Sections that open after a visitor confirms their email. Receipts live in memory, like on the website.
enum GateAction: String { case pdf, print, ats, architecture, casestudies, rolefit, booking
    var group: String { [.pdf, .print, .ats].contains(self) ? "cv" : rawValue }
    var setting: String { ["cv": "requireOtpForCv", "architecture": "requireOtpForArchitecture", "casestudies": "requireOtpForCaseStudies", "rolefit": "requireOtpForRoleFit", "booking": "requireOtpForBooking"][group]! }
    var title: String { ["cv": "Confirm your email to open the CV", "architecture": "Confirm your email to open the architecture", "casestudies": "Confirm your email to open case studies", "rolefit": "Confirm your email to check a role", "booking": "Confirm your email to book a call"][group]! }
    var reasons: [String] { ["cv": ["Hiring for a role", "Recruiter review", "Networking"], "architecture": ["Technical interview", "Learning how it works", "Engineering review"], "casestudies": ["Hiring for a role", "Technical interview", "Learning how it works"], "rolefit": ["Hiring for a role", "Recruiter review"], "booking": ["Hiring for a role", "Project discussion", "Networking"]][group]! }
}

@Observable final class Gate {
    static let shared = Gate()
    private(set) var receipts: [String: String] = Gate.start
    /// Test runs can start with every section open: -gates open. Never in the Release build.
    private static var start: [String: String] {
        #if DEBUG
        if API.sample && UserDefaults.standard.string(forKey: "gates") == "open" { return Dictionary(uniqueKeysWithValues: ["cv", "architecture", "casestudies", "rolefit", "booking"].map { ($0, "sample") }) }
        #endif
        return [:]
    }
    func receipt(_ a: GateAction) -> String? { receipts[a.group] }
    func set(_ a: GateAction, _ r: String?) { receipts[a.group] = r }
    func isOpen(_ a: GateAction) -> Bool { receipts[a.group] != nil || !(Site.shared.settings[a.setting].raw as? Bool ?? true) }

    /// Report a finished export. A refused receipt closes the section again.
    func record(_ a: GateAction, label: String) async throws {
        guard let r = receipt(a) else { return }
        do { try await API.shared.post("/api/cv-event", API.context.merging(["sessionReceipt": r, "action": a.rawValue, "formatLabel": label]) { _, b in b }) }
        catch let e as APIError where e.expired { set(a, nil); throw e }
    }
}

/// Name, email, reason, then a six-digit code.
struct GateForm: View {
    let action: GateAction
    var label = ""
    var done: () -> Void = {}
    @State private var name = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var reason = ""
    @State private var challenge: JSON?
    @State private var code = ""
    @State private var error = ""
    @State private var busy = false
    @State private var token = ""
    var body: some View {
        if let challenge { CodeEntry(email: challenge.maskedEmail.text ?? email, error: $error, busy: busy, token: $token, back: { self.challenge = nil }, resend: send, submit: verify) } else { form }
    }
    private var form: some View {
        ScrollView {
            VStack(spacing: 22) {
                ZStack {
                    HexOutline().stroke(P.tint, style: StrokeStyle(lineWidth: 9, lineJoin: .round)).frame(width: 118, height: 140)
                    Image(systemName: "envelope.badge.shield.half.filled").font(.system(size: 38, weight: .medium)).foregroundStyle(P.tint)
                }.accessibilityHidden(true)
                VStack(spacing: 8) {
                    Text(T(action.title)).font(.title2.bold()).multilineTextAlignment(.center)
                    Text(T("Mohammed shares this with real people only. One code opens it until you close the app.")).foregroundStyle(P.sub).multilineTextAlignment(.center)
                }.padding(.horizontal, 24)
                Card {
                    Field("Your name", text: $name, content: .name)
                    Field("Your email", text: $email, content: .emailAddress)
                    Field("Phone (optional)", text: $phone, content: .telephoneNumber)
                    Field("Why you are asking", text: $reason)
                }
                Chips(items: action.reasons, selected: { reason == T($0) }) { reason = T($0) }.padding(.horizontal, 16)
                HumanCheck(token: $token)
                if !error.isEmpty { Notice(error) }
                BigButton("Email me a code", icon: "paperplane.fill", busy: busy) { send() }
                    .disabled(name.count < 2 || !email.contains("@") || reason.count < 3 || HumanCheck.waiting(token))
                    .padding(.horizontal, 16)
            }.padding(.vertical, 24)
        }.scrollDismissesKeyboard(.interactively).background(P.bg)
    }
    private func send() {
        let token = token; self.token = ""
        run {
            let r = try await API.shared.post("/api/cv-access", API.context.merging(["name": name, "email": email, "phone": phone, "reason": reason, "action": action.rawValue, "formatLabel": label, "turnstileToken": token]) { _, b in b })
            if r.provider.string == "filtered" { throw APIError(message: T("This email could not be confirmed. Try another one.")) }
            if r.status.string == "verified", let s = r.sessionReceipt.text { finish(s) } else { challenge = r; Feel.tap() }
        }
    }
    private func verify(_ c: String) {
        run {
            let r = try await API.shared.post("/api/cv-verify-otp", ["challengeId": challenge!.challengeId.string, "challengeToken": challenge!.challengeToken.string, "code": c])
            guard let s = r.sessionReceipt.text else { throw APIError(message: T("That code did not work. Check it and try again.")) }
            finish(s)
        }
    }
    private func finish(_ r: String) { Feel.good(); withAnimation(.snappy) { Gate.shared.set(action, r) }; done() }
    private func run(_ f: @escaping () async throws -> Void) {
        busy = true; error = ""
        Task { do { try await f() } catch { self.error = error.localizedDescription; Feel.bad() }; busy = false }
    }
}

/// Six boxes fed by one hidden field, so the code from Mail fills itself in.
struct CodeEntry: View {
    let email: String
    @Binding var error: String
    var busy: Bool
    @Binding var token: String
    var back: () -> Void
    var resend: () -> Void
    var submit: (String) -> Void
    @State private var code = ""
    @FocusState private var focused: Bool
    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                VStack(spacing: 8) {
                    Text(T("Enter the code")).font(.largeTitle.bold())
                    Text(T("We sent six digits to") + " " + email).foregroundStyle(P.sub).multilineTextAlignment(.center)
                }.padding(.horizontal, 24).padding(.top, 40)
                ZStack {
                    TextField("", text: $code).textContentType(.oneTimeCode).keyboardType(.numberPad).focused($focused)
                        .foregroundStyle(.clear).tint(.clear).frame(height: 64).accessibilityLabel(T("Six-digit code"))
                    HStack(spacing: 8) {
                        ForEach(0..<6, id: \.self) { i in
                            let ch = i < code.count ? String(Array(code)[i]) : ""
                            Text(ch).font(.title.bold().monospacedDigit()).frame(maxWidth: 52).frame(height: 62)
                                .background(P.card, in: .rect(cornerRadius: 16))
                                .overlay(RoundedRectangle(cornerRadius: 16).stroke(i == code.count && focused ? P.tint : P.line, lineWidth: i == code.count && focused ? 2.5 : 1))
                        }
                    }.allowsHitTesting(false).accessibilityHidden(true)
                }.padding(.horizontal, 20).environment(\.layoutDirection, .leftToRight)
                if busy { ProgressView() }
                if !error.isEmpty { Notice(error) }
                VStack(spacing: 10) {
                    HumanCheck(token: $token)
                    Button(T("Send a new code")) { code = ""; resend() }.buttonStyle(SoftStyle()).disabled(busy || HumanCheck.waiting(token))
                    Button(T("Change details"), action: back).frame(minHeight: 44)
                }.padding(.horizontal, 16)
            }
        }
        .background(P.bg)
        .onAppear { focused = true }
        .onChange(of: code) { _, v in
            let d = String(v.filter(\.isNumber).prefix(6)); if d != v { code = d; return }
            if d.count == 6 { submit(d) }
        }
        .onChange(of: error) { _, e in if !e.isEmpty { code = "" } }
    }
}

/// Shows its content once the section is open.
struct Gated<Content: View>: View {
    let action: GateAction
    @ViewBuilder var content: Content
    var body: some View { if Gate.shared.isOpen(action) { content } else { GateForm(action: action) } }
}

/// Turnstile where the owner has it on. Each result works once, so using or losing one draws a new check.
struct HumanCheck: View {
    @Binding var token: String
    @State private var round = 0
    static var needed: Bool { !Site.shared.turnstileKey.isEmpty && !API.sample }
    static func waiting(_ t: String) -> Bool { needed && t.count < 10 }
    var body: some View {
        Group { if Self.needed { Turnstile(key: Site.shared.turnstileKey) { token = $0 }.id(round).frame(height: 72).padding(.horizontal, 16) } }
            .onChange(of: token) { old, new in if new.isEmpty && !old.isEmpty { round += 1 } }
            .task { token = ""; if !API.sample { await Site.shared.loadHumanCheck() } }
    }
}

/// Cloudflare's human check. It has to run on the website's own address.
struct Turnstile: UIViewRepresentable {
    let key: String
    let done: (String) -> Void
    func makeCoordinator() -> C { C(done) }
    /// The check may load its own page once and Cloudflare's frame. Nothing else: no links, redirects or other sites.
    static func allows(_ u: URL?, main: Bool, loaded: Bool) -> Bool {
        guard let u else { return false }
        if main { return !loaded && u.host() == URL(string: API.site)?.host() }
        return u.scheme == "about" || (u.scheme == "https" && u.host() == "challenges.cloudflare.com")
    }
    final class C: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private var loaded = false
        func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
            let main = a.targetFrame?.isMainFrame ?? true, ok = a.targetFrame != nil && Turnstile.allows(a.request.url, main: main, loaded: loaded)
            if ok && main { loaded = true }
            return ok ? .allow : .cancel
        }
        let done: (String) -> Void
        init(_ d: @escaping (String) -> Void) { done = d }
        func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { if m.frameInfo.isMainFrame { done(m.body as? String ?? "") } }
    }
    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .nonPersistent()
        c.userContentController.add(context.coordinator, name: "t")
        let w = WKWebView(frame: .zero, configuration: c)
        w.navigationDelegate = context.coordinator; w.allowsLinkPreview = false
        w.isOpaque = false; w.backgroundColor = .clear; w.scrollView.isScrollEnabled = false
        let safe = key.filter { $0.isLetter || $0.isNumber || "-_.".contains($0) }
        w.loadHTMLString("""
        <meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0;display:flex;justify-content:center}</style><div id=b></div>
        <script>function go(){const s=t=>webkit.messageHandlers.t.postMessage(t);turnstile.render('#b',{sitekey:'\(safe)',callback:s,'expired-callback':()=>s(''),'error-callback':()=>s('')})}</script>
        <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=go" async></script>
        """, baseURL: URL(string: API.site))
        return w
    }
    func updateUIView(_ v: WKWebView, context: Context) {}
}
