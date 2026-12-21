import SwiftUI

/// The live chat keeps running while the app is open, even when its screen is closed.
@Observable final class LiveChat {
    static let shared = LiveChat()
    private(set) var session: JSON?
    private(set) var ownerOnline = false
    private(set) var lost = false
    @ObservationIgnored private var receipt = ""
    @ObservationIgnored private var poll: Task<Void, Never>?
    @ObservationIgnored private var seen = 0
    var id: String { session?.sessionId.string ?? "" }
    /// Proof that this visitor verified their email. Voice uses the same chat session.
    var head: [String: String] { ["X-Chat-Receipt": receipt] }
    func status() async { if let r = try? await API.shared.get("/api/chat/status") { ownerOnline = r.ownerOnline.bool } }
    func open(_ r: JSON) {
        receipt = r.receipt.text ?? r.sessionReceipt.string; session = r.session.exists ? r.session : r; seen = session?.messages.array.count ?? 0; lost = false; begin()
    }
    private func begin() {
        poll?.cancel()
        poll = Task { while !Task.isCancelled { try? await Task.sleep(for: .seconds(3.5)); await load() } }
    }
    private func load() async {
        guard !id.isEmpty else { return }
        do { let r = try await API.shared.get("/api/chat/live/\(id)", headers: head); take(r); lost = false } catch let e as APIError where e.status == 401 || e.status == 404 { end() } catch { if !Task.isCancelled && !id.isEmpty { lost = true } }
    }
    private func take(_ r: JSON) {
        let s = r.session.exists ? r.session : r
        // An answer that lands after the chat ended, or that is older than what is shown, changes nothing.
        guard Self.fits(s, id: id, shown: session?.messages.array.count ?? 0) else { return }
        session = s
        let all = s.messages.array
        if all.count > seen, let last = all.last, last.role.string == "owner" {
            Feel.good()
            Alerts.chatReply(last["text"].string)
        }
        seen = all.count
        if s.status.string == "closed" { poll?.cancel() }
    }
    static func fits(_ s: JSON, id: String, shown: Int) -> Bool { !id.isEmpty && s.messages.exists && (s.sessionId.text ?? id) == id && s.messages.array.count >= shown }
    func send(_ t: String) async throws { take(try await API.shared.post("/api/chat/live/\(id)/message", ["text": t], headers: head)) }
    /// A fresh conversation for someone already verified, without another code. An expired check goes back to the form.
    func startOver() async throws {
        do {
            let r = try await API.shared.post("/api/chat/live/\(id)/new", [:], headers: head)
            guard r.session.exists else { throw APIError(message: T("Something went wrong. Please try again.")) }
            if r.ownerOnline.exists { ownerOnline = r.ownerOnline.bool }
            session = r.session; seen = r.session.messages.array.count; lost = false; begin()
        } catch let e as APIError where e.status == 401 || e.status == 404 { end() }
    }
    func end() { poll?.cancel(); session = nil; receipt = "" }
}

struct LiveChatScreen: View {
    /// Opened only to verify an email before a voice call: closes itself when that is done.
    var forVoice = false
    @State private var c = LiveChat.shared
    @State private var name = ""
    @State private var email = ""
    @State private var company = ""
    @State private var interest = ""
    @State private var note = ""
    @State private var token = ""
    @State private var challenge: JSON?
    @State private var error = ""
    @State private var busy = false
    @State private var text = ""
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Group { if c.session != nil { thread } else if let x = challenge { CodeEntry(email: x.maskedEmail.text ?? email, error: $error, busy: busy, token: $token, back: { challenge = nil }, resend: start, submit: verify) } else { form } }
                .navigationTitle(T("Chat with Mohammed")).navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(T("Close"), systemImage: "xmark") { dismiss() } }
                    if c.session != nil { ToolbarItem(placement: .primaryAction) { Menu(T("More"), systemImage: "ellipsis") {
                        Button(T("New chat"), systemImage: "square.and.pencil") { run { try await c.startOver(); Feel.tap() } }.disabled(busy)
                        Button(T("End chat"), systemImage: "xmark.circle", role: .destructive) { c.end(); dismiss() }
                    } } }
                }
        }.task { await c.status() }.onChange(of: c.session != nil) { _, open in if open && forVoice { dismiss() } }
    }
    private var form: some View {
        Screen("Chat with Mohammed") {
            Label(T(c.ownerOnline ? "Mohammed is online now" : "Mohammed is away. They get your message and reply by email."), systemImage: "circle.fill").font(.subheadline.weight(.medium)).foregroundStyle(c.ownerOnline ? P.good : P.sub).padding(.horizontal, 20)
            Card(footer: "We email you a code first, so only real people reach this chat.") { Field("Your name", text: $name, content: .name); Field("Your email", text: $email, content: .emailAddress); Field("Company (optional)", text: $company, content: .organizationName); Field("What is it about?", text: $interest); Field("First message", text: $note, lines: 3) }
            HumanCheck(token: $token)
            if !error.isEmpty { Notice(error) }
            BigButton("Email me a code", icon: "paperplane.fill", busy: busy) { start() }.disabled(name.count < 2 || !email.contains("@") || HumanCheck.waiting(token)).padding(.horizontal, 16)
        }
    }
    private var thread: some View {
        let m = c.session?.messages.array ?? []
        return ScrollView {
            LazyVStack(spacing: 10) { ForEach(m, id: \.id.string) { ChatBubble(m: $0, mine: "visitor") }; if c.lost { Label(T("Reconnecting"), systemImage: "wifi.slash").font(.footnote).foregroundStyle(P.sub) } }.padding(16)
        }.defaultScrollAnchor(.bottom).background { PageBack() }.scrollDismissesKeyboard(.interactively)
            .safeAreaBar(edge: .bottom) {
                if c.session?.status.string == "closed" { BigButton("Start a new chat", busy: busy) { run { try await c.startOver() } }.padding(16) } else {
                    VStack(spacing: 6) { if !error.isEmpty { Notice(error) }; Composer(text: $text, hint: "Write to Mohammed", busy: busy) { let t = text; text = ""; run { do { try await c.send(t) } catch { text = t; throw error } } } }
                }
            }
    }
    private func start() { let token = token; self.token = ""; run { let r = try await API.shared.post("/api/chat/live/start", API.context.merging(["name": name, "email": email, "company": company, "interest": interest, "openingMessage": note, "turnstileToken": token]) { _, b in b }); if r.challengeId.exists { challenge = r } else { c.open(r) } } }
    private func verify(_ code: String) { run { c.open(try await API.shared.post("/api/chat/live/verify", ["challengeId": challenge!.challengeId.string, "challengeToken": challenge!.challengeToken.string, "code": code])); challenge = nil } }
    private func run(_ f: @escaping () async throws -> Void) { busy = true; error = ""; Task { do { try await f() } catch { self.error = error.localizedDescription; Feel.bad() }; busy = false } }
}
struct ChatBubble: View {
    let m: JSON; let mine: String
    var body: some View {
        let r = m.role.string, me = r == mine
        if r == "system" { Text(T(m["text"].string)).font(.footnote).foregroundStyle(P.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.vertical, 6) } else {
            VStack(alignment: me ? .trailing : .leading, spacing: 3) {
                Text(m["text"].string).foregroundStyle(me ? P.on : P.ink).padding(.horizontal, 16).padding(.vertical, 11).background(me ? P.tint : P.card, in: .rect(cornerRadius: 22)).textSelection(.enabled)
                Text(Date(timeIntervalSince1970: m.createdAtMs.double / 1000).formatted(date: .omitted, time: .shortened) + (mine == "owner" && m.channel.string == "ptt" ? ", voice question" : mine == "owner" && m.channel.string == "s2s" ? ", live voice" : "")).font(.caption).foregroundStyle(P.sub).padding(.horizontal, 8)
            }.frame(maxWidth: .infinity, alignment: me ? .trailing : .leading).padding(me ? .leading : .trailing, 44).accessibilityElement(children: .combine)
        }
    }
}
