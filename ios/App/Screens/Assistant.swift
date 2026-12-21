import SwiftUI

struct Bubble: Identifiable, Equatable { var id = UUID().uuidString; var mine: Bool; var text: String; var sources: [String] = []; var action: JSON?; var failed = false }

@Observable final class AssistantModel {
    static let visitor = AssistantModel()
    var items: [Bubble] = []
    var next: [String] = ["What has he built at Cisco?", "Show a chart of years at each company", "Which certificates does he hold?", "Is he open to new roles?"]
    var busy = false
    /// A question waiting for the visitor to verify their email. The website asks for the same before its assistant answers.
    var held: String?
    @ObservationIgnored private var round = 0
    func ask(_ q: String) async {
        let q = q.trimmingCharacters(in: .whitespacesAndNewlines); guard !q.isEmpty, !busy else { return }
        #if DEBUG
        if API.sample && Debug.asked && LiveChat.shared.id.isEmpty, let r = try? await API.shared.post("/api/chat/live/verify", ["code": "123456"]) { LiveChat.shared.open(r) }
        #endif
        guard !LiveChat.shared.id.isEmpty else { held = q; return }
        items.append(Bubble(mine: true, text: q)); next = []; busy = true; let mine = round
        if let note = Self.note(q), Site.shared.on("enableLiveChat") {
            do { try await LiveChat.shared.send(note); items.append(Bubble(mine: false, text: T("Message sent"))); Feel.good() } catch { items.append(Bubble(mine: false, text: error.localizedDescription, failed: true)); next = [q] }
            busy = false; return
        }
        do {
            let r = try await API.shared.post("/api/chat/ask", ["question": q, "visitorId": API.visitorID, "sessionId": LiveChat.shared.id, "locale": ReplyLanguage.visitor.id], headers: LiveChat.shared.head)
            guard mine == round else { return }
            items.append(Bubble(mine: false, text: r.answer.string, sources: r.sources.array.map { $0.text ?? $0.title.string }))
            next = r.followUps.strings.isEmpty ? r.suggestions.strings : r.followUps.strings; Feel.tap()
        } catch { guard mine == round else { return }; items.append(Bubble(mine: false, text: error.localizedDescription, failed: true)); next = [q] }
        busy = false
    }
    /// As on the website, "@mohammed" or "/msg" at the start sends the rest to them as a live note.
    static func note(_ q: String) -> String? {
        guard let p = ["@mohammed", "/msg"].first(where: { q.lowercased().hasPrefix($0) }) else { return nil }
        let t = q.dropFirst(p.count).trimmingCharacters(in: .whitespacesAndNewlines); return t.isEmpty ? q : t
    }
    func clear() { round += 1; busy = false; items = []; next = ["What has he built at Cisco?", "Which certificates does he hold?", "Is he open to new roles?"] }
}

struct AssistantScreen: View {
    @State private var m = AssistantModel.visitor
    @State private var text = ""
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Thread(items: m.items, busy: m.busy, chips: m.next, welcome: "Ask about Mohammed", intro: "Answers come from this portfolio only, with the pages they came from.", tapChip: send)
                .safeAreaBar(edge: .bottom) { Composer(text: $text, hint: "Ask a question", busy: m.busy, talk: Site.shared.on("enableVoiceAgent") ? { dismiss(); later { Router.shared.cover = .voice } } : nil) { send(text); text = "" } }
                .navigationTitle(T("Assistant")).navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(T("Close"), systemImage: "xmark") { dismiss() } }
                    ToolbarItem(placement: .primaryAction) {
                        Menu(T("More"), systemImage: "ellipsis") {
                            if Site.shared.on("enableLiveChat") { Button(T("Chat with Mohammed"), systemImage: "bubble.left.and.bubble.right") { dismiss(); later { Router.shared.cover = .liveChat } } }
                            ReplyLanguagePicker(language: .visitor).pickerStyle(.menu).disabled(m.busy)
                            Button(T("Start over"), systemImage: "arrow.counterclockwise") { m.clear() }
                        }
                    }
                }
        }.sheet(isPresented: Binding { m.held != nil } set: { if !$0 { let q = m.held; m.held = nil; if let q { if LiveChat.shared.id.isEmpty { text = q } else { send(q) } } } }) { LiveChatScreen(forVoice: true) }
            .task { if let q = Router.shared.question ?? Debug.ask { Router.shared.question = nil; send(q) } }
    }
    private func send(_ q: String) { Task { await m.ask(q) } }
}
/// Lets one full-screen cover finish closing before the next opens.
func later(_ f: @escaping () -> Void) { Task { try? await Task.sleep(for: .milliseconds(450)); f() } }

struct Thread: View {
    let items: [Bubble]; let busy: Bool; let chips: [String]; let welcome: String; let intro: String; let tapChip: (String) -> Void
    var card: ((JSON) -> AnyView)?
    var body: some View {
        ScrollViewReader { p in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 18) {
                    if items.isEmpty {
                        VStack(alignment: .leading, spacing: 12) { BrandMark(size: 76, amber: Prefs.shared.amber); Text(T(welcome)).font(.largeTitle.bold()); Text(T(intro)).foregroundStyle(P.sub) }.padding(.top, 30)
                    }
                    ForEach(items) { b in row(b).id(b.id) }
                    if busy { Thinking().id("busy") }
                    if !busy { VStack(alignment: .leading, spacing: 8) { ForEach(chips, id: \.self) { c in Button { Feel.tap(); tapChip(c) } label: { Text(T(c)).font(.subheadline.weight(.medium)).multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 11).frame(minHeight: 44).background(P.soft, in: .rect(cornerRadius: 22)).foregroundStyle(P.tint) }.buttonStyle(.plain) } }.id("chips") }
                }.padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
            }.scrollDismissesKeyboard(.interactively).background { PageBack() }
                .onChange(of: items.count) { _, _ in withAnimation { p.scrollTo(busy ? "busy" : items.last?.id ?? "", anchor: busy ? .bottom : .top) } }
        }
    }
    @ViewBuilder private func row(_ b: Bubble) -> some View {
        if b.mine { Text(b.text).foregroundStyle(P.on).padding(.horizontal, 16).padding(.vertical, 11).background(P.tint, in: .rect(cornerRadius: 22)).frame(maxWidth: .infinity, alignment: .trailing).padding(.leading, 48) }
        else {
            VStack(alignment: .leading, spacing: 12) {
                if b.failed { Label(b.text, systemImage: "exclamationmark.circle").foregroundStyle(P.bad) } else { RichText(text: b.text) }
                if !b.sources.isEmpty { Text(T("From") + " " + b.sources.map(T).joined(separator: ", ")).font(.footnote).foregroundStyle(P.sub) }
                if let a = b.action, let card { card(a) }
            }.accessibilityElement(children: .contain)
        }
    }
}
struct Thinking: View {
    @State private var on = false
    var body: some View { HStack(spacing: 7) { ForEach(0..<3, id: \.self) { i in HexOutline().fill(P.tint).frame(width: 13, height: 16).opacity(on ? 1 : 0.25).animation(.easeInOut(duration: 0.5).repeatForever().delay(Double(i) * 0.16), value: on) } }.onAppear { on = true }.accessibilityElement().accessibilityLabel(T("Writing an answer")) }
}
struct Composer: View {
    @Binding var text: String; let hint: String; var busy = false; var talk: (() -> Void)?; let send: () -> Void
    var body: some View {
        HStack(alignment: .bottom, spacing: 6) {
            TextField(T(hint), text: $text, axis: .vertical).lineLimit(1...5).padding(.vertical, 13).padding(.leading, 18)
            Group {
            if text.isEmpty, let talk { Button(T("Talk"), systemImage: "mic", action: talk).labelStyle(IconBox(size: 48)).font(.title3) }
            else { Button(T("Send"), systemImage: "arrow.up", action: send).labelStyle(IconBox(size: 48)).font(.headline).foregroundStyle(P.on).background(P.tint, in: .circle.inset(by: 6)).disabled(busy || text.trimmingCharacters(in: .whitespaces).isEmpty) }
            }.dynamicTypeSize(...DynamicTypeSize.xxLarge) // the buttons keep their size, so the words get the room
        }.glassEffect(.regular, in: .rect(cornerRadius: 25)).padding(.horizontal, 12).padding(.bottom, 8)
    }
}

/// -ask "question" opens an assistant with that question, for test runs.
enum Debug {
    static var ask: String? {
        #if DEBUG
        defer { used = true }; return used ? nil : UserDefaults.standard.string(forKey: "ask")?.replacingOccurrences(of: "_", with: " ")
        #else
        nil
        #endif
    }
    private static var used = false
    static var asked: Bool { UserDefaults.standard.string(forKey: "ask") != nil }
}
