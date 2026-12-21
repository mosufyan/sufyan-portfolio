import AuthenticationServices
import LocalAuthentication
import SwiftUI

struct OwnerDoor: View {
    @State private var busy = false
    @State private var error = ""
    @State private var me = OwnerSession.shared
    @Environment(\.dismiss) private var dismiss
    private let face = { let c = LAContext(); _ = c.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil); return c.biometryType }()
    var body: some View {
        let key = face == .touchID ? "touchid" : face == .none ? "lock.fill" : "faceid"
        VStack(spacing: 0) {
            HStack { Button(T("Close"), systemImage: "xmark") { dismiss() }.labelStyle(IconBox(size: 44)).glassEffect(.regular.interactive(), in: .circle); Spacer() }
            Spacer()
            ZStack { HexOutline().stroke(P.glow, style: .init(lineWidth: 9, lineJoin: .round)); Image(systemName: key).font(.system(size: 62, weight: .light)).foregroundStyle(P.glow).symbolEffect(.pulse, isActive: busy) }.frame(width: 190, height: 220).accessibilityHidden(true)
            Text(T("Owner space")).font(.title.bold()).padding(.top, 34)
            Text(T(me.signedIn ? "Only you can open this. It locks again when you leave the app." : "Sign in with the Google account that owns this site.")).foregroundStyle(Color(hex: 0xb4c0d0)).multilineTextAlignment(.center).padding(.top, 8).padding(.horizontal, 20)
            if !error.isEmpty { Text(error).foregroundStyle(Color(hex: 0xfda4af)).multilineTextAlignment(.center).padding(.top, 18) }
            Spacer()
            if me.signedIn {
                Button { open() } label: { Label(T(face == .touchID ? "Unlock with Touch ID" : face == .none ? "Unlock" : "Unlock with Face ID"), systemImage: key) }.buttonStyle(BigStyle(fill: P.glow, ink: P.night))
                Button(T("Sign in another way")) { google() }.foregroundStyle(P.glow).frame(minHeight: 50)
            } else { Button(T("Sign in with Google")) { google() }.buttonStyle(BigStyle(fill: P.glow, ink: P.night)).padding(.bottom, 24) }
        }.padding(.horizontal, 16).padding(.bottom, 8).foregroundStyle(P.snow).frame(maxWidth: .infinity, maxHeight: .infinity).background(P.night.ignoresSafeArea()).environment(\.colorScheme, .dark).disabled(busy)
            .task { if me.signedIn && !API.sample { open() } }
    }
    private func enter() { dismiss(); later { withAnimation { Router.shared.owner = true } } }
    private func open() { busy = true; error = ""; Task { if await me.unlock() { Feel.good(); enter() }; busy = false } }
    private func google() { busy = true; error = ""; Task { do { try await me.signIn(); Feel.good(); enter() } catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin { } catch { self.error = error.localizedDescription; Feel.bad() }; busy = false } }
}

struct OwnerRoot: View {
    @State private var r = Router.shared
    @State private var store = OwnerStore.shared
    var body: some View {
        TabView(selection: Binding { r.ownerTab } set: { t in if t == "close" { withAnimation { r.owner = false } } else { if t != r.ownerTab { r.ownerPath = [] }; r.ownerTab = t } }) {
            Tab("Today", systemImage: "tray", value: "today") { stack("today") { OwnerToday() } }
            Tab("Inbox", systemImage: "bubble.left", value: "inbox") { stack("inbox") { OwnerInbox() } }.badge(store.waiting.count + store.open.count)
            Tab("Insights", systemImage: "chart.bar", value: "insights") { stack("insights") { OwnerInsights() } }
            Tab("Controls", systemImage: "switch.2", value: "controls") { stack("controls") { OwnerControls() } }
            Tab("Close", systemImage: "xmark", value: "close", role: .search) { Color.clear }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .modifier(BottomBar(on: quietless) { AskBar(text: "Ask or tell your assistant", ask: { r.ownerPath = [.assistant] }, talk: { r.cover = .ownerVoice }) })
        .environment(\.layoutDirection, .leftToRight).environment(\.locale, Locale(identifier: "en-US"))
        .modifier(OwnerGuard())
        .task { await store.load() }
    }
    private var quietless: Bool { switch r.ownerPath.last { case .assistant, .message, .chat, .editItem: false; default: store.settings.enableOwnerAssistant.bool || API.sample } }
    private func stack<C: View>(_ t: String, @ViewBuilder _ c: () -> C) -> some View {
        NavigationStack(path: Binding { r.ownerTab == t ? r.ownerPath : [] } set: { if r.ownerTab == t { r.ownerPath = $0 } }) { c().navigationDestination(for: OwnerRoute.self) { OwnerDestination(route: $0) } }
    }
}
private func go(_ r: OwnerRoute) { Router.shared.ownerPath.append(r) }
func ago(_ ms: Double) -> String {
    let d = Date(timeIntervalSince1970: ms / 1000), c = Calendar.current
    return c.isDateInToday(d) ? d.formatted(date: .omitted, time: .shortened) : c.isDateInYesterday(d) ? "Yesterday" : d > .now.addingTimeInterval(-6 * 86400) ? d.formatted(.dateTime.weekday(.wide)) : d.formatted(.dateTime.month(.abbreviated).day())
}

struct OwnerDestination: View {
    let route: OwnerRoute
    var body: some View {
        switch route {
        case .message(let id): OwnerMessage(id: id)
        case .chat(let id): OwnerChat(id: id)
        case .assistant: OwnerAssistant()
        case .cvAnalytics: OwnerCv()
        case .download(let id): OwnerDownload(id: id)
        case .speed: OwnerSpeed()
        case .arcade: OwnerArcade()
        case .incident: OwnerIncident()
        case .content: OwnerContent()
        case .contentList(let k): OwnerContentList(kind: k)
        case .editItem(let k, let id): OwnerEdit(kind: k, id: id)
        case .languages: OwnerLanguages()
        case .festive: OwnerFestive()
        case .locks: OwnerLocks()
        case .ai: OwnerAi()
        case .alerts: OwnerAlertSettings()
        case .delegates: OwnerDelegates()
        case .audit: OwnerAudit()
        case .backup: OwnerBackup()
        case .profile: OwnerProfile()
        case .settings(let s): OwnerSettingsGroup(group: s)
        }
    }
}

struct OwnerToday: View {
    @State private var s = OwnerStore.shared
    var body: some View {
        Screen("Today") {
            if !s.problem.isEmpty { Notice(s.problem) }
            if let c = s.waiting.first {
                VStack(alignment: .leading, spacing: 12) {
                    Text(c.visitorName.string + " is waiting to talk").font(.title3.bold())
                    Text("“" + (c.messages.array.last?["text"].string ?? "") + "”").lineLimit(3)
                    Button("Join the chat") { go(.chat(c.sessionId.string)) }.font(.headline).foregroundStyle(P.glow).padding(.horizontal, 22).frame(minHeight: 46).background(P.night, in: .capsule).buttonStyle(.plain)
                }.foregroundStyle(P.night).padding(20).frame(maxWidth: .infinity, alignment: .leading).background(P.glow, in: .rect(cornerRadius: 28)).padding(.horizontal, 16).accessibilityElement(children: .contain)
            }
            Card("Messages to answer") {
                if s.open.isEmpty { Row(s.loaded ? "Nobody is waiting for a reply" : "Loading", icon: "checkmark") }
                ForEach(s.open.prefix(3), id: \.messageId.string) { m in Row(m.senderName.string, sub: m.subject.string) { go(.message(m.messageId.string)) } }
                Row("All messages", value: "\(s.messages.count)") { Router.shared.ownerTab = "inbox" }
            }
            if !s.alerts.isEmpty { Card("Worth a look") { ForEach(s.alerts, id: \.id.string) { a in Row(a.title.string, sub: a.detail.string, icon: a.severity.string == "critical" ? "exclamationmark.triangle.fill" : "bell", color: a.severity.string == "critical" ? P.bad : nil) { if a.hrefSection.string == "downloads" { go(.cvAnalytics) } else { Router.shared.ownerTab = "inbox" } } } } }
            Card("Your site") {
                Row(s.settings.incidentMode.bool ? "Incident mode is on" : "Site is open to visitors", icon: s.settings.incidentMode.bool ? "exclamationmark.octagon" : "checkmark.circle", color: s.settings.incidentMode.bool ? P.bad : nil) { go(.incident) }
                Row("Last backup on this phone", icon: "externaldrive", value: s.lastBackup?.formatted(.dateTime.month(.abbreviated).day()) ?? "None yet") { go(.backup) }
                Row("CV downloads", icon: "doc.text", value: "\(s.downloads.count)") { go(.cvAnalytics) }
                Row("Visitors", icon: "person.2", value: s.telemetry.pageviewUnique.int.formatted()) { Router.shared.ownerTab = "insights" }
            }
        }.refreshable { await s.load() }.navigationTitle("Today")
    }
}

struct OwnerInbox: View {
    @State private var s = OwnerStore.shared
    private var pick: String { get { Router.shared.inboxPick } nonmutating set { Router.shared.inboxPick = newValue } }
    @State private var error = ""
    @State private var confirm: (name: String, act: () async throws -> Void)?
    @State private var find = ""
    @State private var status = ""
    @State private var only = ""
    @State private var file: URL?
    var body: some View {
        let live = s.chats.filter { (status + only).isEmpty && CvFacts.matches($0, find, ["visitorName", "visitorEmail"]) }.filter { pick == "Done" ? $0.status.string == "closed" : pick != "Messages" && $0.status.string != "closed" }
        let mail = s.messages.filter { m in
            (only != "phone" || m.senderPhone.text != nil) && (only != "flagged" || m.isVpnSuspected.bool) && (status.isEmpty || m.triageStatus.string == status)
                && CvFacts.matches(m, find, ["senderName", "senderEmail", "senderPhone", "subject", "message", "ownerNote", "ipAddress", "country", "city", "isp", "messageId"])
        }.filter { !status.isEmpty || (pick == "Done" ? $0.triageStatus.string != "new" && $0.triageStatus.string != "shortlisted" : pick != "Live" && ["new", "shortlisted"].contains($0.triageStatus.string)) }
        List {
            Section { Chips(items: ["All", "Live", "Messages", "Done"], selected: { $0 == pick }) { pick = $0 } }.listRowBackground(Color.clear).listRowInsets(.init(top: 0, leading: 4, bottom: 4, trailing: 0))
            if !error.isEmpty { Text(error).foregroundStyle(P.bad) }
            Section {
                ForEach(live, id: \.sessionId.string) { c in
                    let id = c.sessionId.string
                    line(c.visitorName.string, c.messages.array.last?["text"].string ?? "", c.status.string == "closed" ? ago(c.updatedAtMs.double) : "Live", c.status.string != "closed") { go(.chat(id)) }
                        .swipeActions { Button("Delete", systemImage: "trash", role: .destructive) { confirm = ("this chat with " + c.visitorName.string, { try await s.deleteChat(id) }) }; if c.status.string != "closed" { Button("Close", systemImage: "checkmark") { run { try await s.closeChat(id) } }.tint(P.tint) } }
                }
                ForEach(mail, id: \.messageId.string) { m in
                    let id = m.messageId.string
                    line(m.senderName.string, m.subject.string, ago(m.createdAtMs.double), m.triageStatus.string == "new") { go(.message(id)) }
                        .swipeActions { Button("Delete", systemImage: "trash", role: .destructive) { confirm = ("the message from " + m.senderName.string, { try await s.deleteMessage(id) }) }; if m.triageStatus.string == "new" { Button("Done", systemImage: "checkmark") { run { try await s.triage(m, ["triageStatus": "archived"]) } }.tint(P.tint) } }
                }
                if live.isEmpty && mail.isEmpty { ContentUnavailableView(pick == "Done" ? "Nothing here yet" : "All caught up", systemImage: "checkmark.circle", description: Text(pick == "Done" ? "Closed chats and answered messages land here." : "New messages and live chats show up here.")) }
            } footer: { Text("Swipe a row to close or delete it. Deleting always asks first.") }.listRowBackground(P.card)
            Section { Toggle(isOn: Binding { s.online } set: { v in run { try await s.setOnline(v) } }) { VStack(alignment: .leading) { Text("I am online"); Text("Visitors can start a live chat with you").font(.subheadline).foregroundStyle(P.sub) } }.tint(P.tint) }.listRowBackground(P.card)
        }.scrollContentBackground(.hidden).background(P.bg).navigationTitle("Inbox").refreshable { await s.load() }
            .searchable(text: $find, prompt: "Name, email, words or place")
            .toolbar { Menu("Filter and export", systemImage: (status + only).isEmpty ? "line.3.horizontal.decrease" : "line.3.horizontal.decrease.circle.fill") {
                Picker("Status", selection: $status) { Text("Any status").tag(""); Text("New").tag("new"); Text("Replied").tag("replied"); Text("Shortlisted").tag("shortlisted"); Text("Done").tag("archived") }
                Picker("Who", selection: $only) { Text("Everyone").tag(""); Text("Left a phone number").tag("phone"); Text("Possible VPN").tag("flagged") }
                Button("Export messages", systemImage: "square.and.arrow.up") { file = CvFacts.save("transmitted-messages-analytics", "contactLog", "buildCsvFromContactLogs", mail) }
            } }
            .sheet(isPresented: Binding { file != nil } set: { if !$0 { file = nil } }) { if let file { ShareSheet(items: [file]) } }
            .confirmationDialog("Delete " + (confirm?.name ?? "") + "?", isPresented: Binding { confirm != nil } set: { if !$0 { confirm = nil } }, titleVisibility: .visible) { Button("Delete", role: .destructive) { if let c = confirm { run(c.act) } } } message: { Text("This cannot be undone.") }
    }
    private func line(_ n: String, _ t: String, _ when: String, _ hot: Bool, _ f: @escaping () -> Void) -> some View {
        Button(action: f) { HStack(spacing: 14) { Initials(name: n); VStack(alignment: .leading, spacing: 2) { HStack { Text(n).font(.headline); Spacer(); Text(when).font(.subheadline).foregroundStyle(when == "Live" ? P.good : P.sub) }; Text(t).font(.subheadline).foregroundStyle(hot ? P.ink : P.sub).lineLimit(2) } }.padding(.vertical, 4).contentShape(.rect) }.buttonStyle(.plain)
    }
    private func run(_ f: @escaping () async throws -> Void) { error = ""; Task { do { try await f(); Feel.good() } catch { self.error = error.localizedDescription; Feel.bad() } } }
}

struct OwnerMessage: View {
    let id: String
    @State private var s = OwnerStore.shared
    @State private var subject = ""
    @State private var text = ""
    @State private var note = ""
    @State private var busy = false
    @State private var drafting = false
    @State private var sure = false
    @State private var ask = false
    @State private var msg: (String, Bool)?
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        if let m = s.messages.first(where: { $0.messageId.string == id }) {
            Screen(m.senderName.string) {
                Card {
                    Row(m.senderEmail.string, sub: "Tap to copy", icon: "envelope") { PrivateCopy.set(m.senderEmail.string); Feel.good(); msg = ("Email copied.", true) }
                    if let p = m.senderPhone.text { Row(p, icon: "phone") { if let u = URL(string: "tel:" + p.filter { $0.isNumber || $0 == "+" }) { UIApplication.shared.open(u) } } }
                    Row("From " + [m.city.string, m.country.string].filter { !$0.isEmpty }.joined(separator: ", "), sub: [m.referrer.string, m.isVpnSuspected.bool ? "May be using a VPN" : "", m.riskReasons.string].filter { !$0.isEmpty }.joined(separator: ". "), icon: m.riskLevel.string == "high" ? "exclamationmark.triangle" : "mappin.and.ellipse", color: m.riskLevel.string == "high" ? P.bad : nil)
                }
                VStack(alignment: .leading, spacing: 8) { Text(m.subject.string).font(.title3.bold()); Text(m.message.string).textSelection(.enabled); Text(ago(m.createdAtMs.double)).font(.footnote).foregroundStyle(P.sub) }.padding(.horizontal, 20)
                if let x = msg { Notice(x.0, good: x.1) }
                Card("Your reply") { Field("Subject", text: $subject); Field("Reply", text: $text, lines: 5) }
                VStack(spacing: 10) {
                    BigButton("Send reply", icon: "arrow.up", busy: busy) { sure = true }.disabled(text.count < 3 || subject.count < 3)
                    Pair { BigButton("Draft it for me", icon: "sparkles", busy: drafting, soft: true) { draft(m) }; BigButton("Mark as done", soft: true) { run("Marked as done.") { try await s.triage(m, ["triageStatus": "archived"]) } } }
                }.padding(.horizontal, 16)
                Card("Keep track") {
                    choice("Status", m, "triageStatus", ["new", "replied", "shortlisted", "archived"])
                    choice("Priority", m, "leadPriority", ["", "hot", "warm", "cold"])
                    choice("Found through", m, "leadSource", ["", "linkedin", "referral", "organic", "other"])
                    choice("Outcome", m, "leadOutcome", ["", "open", "interview", "offer", "closed_won", "closed_lost"])
                    LeadField(title: "Company", key: "leadCompany", m: m); LeadField(title: "Role", key: "leadRole", m: m); LeadField(title: "Next step", key: "leadNextAction", m: m); LeadField(title: "Private note", key: "ownerNote", m: m)
                    HStack { Text("Follow up on"); Spacer(); if m.leadNextActionDueAtMs.double > 0 { DatePicker("Follow up on", selection: Binding { Date(timeIntervalSince1970: m.leadNextActionDueAtMs.double / 1000) } set: { d in due(m, d) }, displayedComponents: .date).labelsHidden(); Button("Clear", systemImage: "xmark.circle.fill") { due(m, nil) }.labelStyle(IconBox(size: 44)).foregroundStyle(P.sub) } else { Button("Pick a day") { due(m, .now.addingTimeInterval(2 * 86400)) }.frame(minHeight: 44) } }.padding(.horizontal, 16).frame(minHeight: 52)
                }
                NetworkCard(row: m, email: m.senderEmail.string, from: "message \(id)")
                Card { Row("Delete this message", icon: "trash", chevron: false, color: P.bad) { ask = true } }
            }.navigationBarTitleDisplayMode(.inline).onAppear { if subject.isEmpty { subject = m.subject.string.lowercased().hasPrefix("re:") ? m.subject.string : "Re: " + m.subject.string } }
                .confirmationDialog("Send this reply to \(m.senderEmail.string)?", isPresented: $sure, titleVisibility: .visible) { Button("Send reply") { run("Reply sent to " + m.senderName.string + ".") { try await s.reply(m, subject: subject, body: text); text = "" } } }
                .confirmationDialog("Delete the message from \(m.senderName.string)?", isPresented: $ask, titleVisibility: .visible) { Button("Delete", role: .destructive) { Task { do { try await s.deleteMessage(id); dismiss() } catch { msg = (error.localizedDescription, false) } } } } message: { Text("This cannot be undone.") }
        } else { ContentUnavailableView("Message not found", systemImage: "envelope", description: Text("It may have been deleted.")).frame(maxWidth: .infinity, maxHeight: .infinity).background(P.bg) }
    }
    private func choice(_ t: String, _ m: JSON, _ k: String, _ o: [String]) -> some View {
        HStack { Text(t); Spacer(); Picker(t, selection: Binding { m[k].string } set: { v in run(nil) { try await s.triage(m, [k: v]) } }) { ForEach(o, id: \.self) { Text($0.isEmpty ? "Not set" : $0 == "linkedin" ? "LinkedIn" : $0 == "archived" ? "Done" : $0.replacingOccurrences(of: "_", with: " ").capitalized).tag($0) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52)
    }
    private func due(_ m: JSON, _ d: Date?) { run(nil) { try await s.triage(m, ["leadNextActionDueAtMs": (d?.timeIntervalSince1970 ?? 0) * 1000]); Alerts.forget(m.messageId.string); if let d { Alerts.followUp(m, d) } } }
    private func draft(_ m: JSON) {
        drafting = true
        Task {
            do { let r = try await OwnerSession.shared.api("POST", "/api/owner/assistant/ask", ["message": "Draft a short, friendly reply to the message from \(m.senderName.string) (message id \(m.messageId.string)). Return only the reply text and do not send it.", "locale": "en-US", "history": []]); text = API.sample ? "Hi \(m.senderName.string.split(separator: " ").first ?? ""), thank you for writing. I would be glad to talk. You can pick a time that suits you on my site, under Book a call." : r.reply.string; Feel.tap() } catch { msg = (error.localizedDescription, false) }
            drafting = false
        }
    }
    private func run(_ ok: String?, _ f: @escaping () async throws -> Void) { busy = true; msg = nil; Task { do { try await f(); Feel.good(); if let ok { msg = (ok, true) } } catch { msg = (error.localizedDescription, false); Feel.bad() }; busy = false } }
}
private struct LeadField: View {
    let title: String; let key: String; let m: JSON
    @State private var text = ""
    @FocusState private var on: Bool
    var body: some View { Field(title, text: $text, lines: key == "ownerNote" ? 2 : 1).focused($on).onAppear { text = m[key].string }.onChange(of: on) { _, f in if !f && text != m[key].string { Task { do { try await OwnerStore.shared.triage(m, [key: text]) } catch { text = m[key].string; Feel.bad() } } } } }
}

struct OwnerChat: View {
    let id: String
    @State private var s = OwnerStore.shared
    @State private var text = ""
    @State private var error = ""
    @State private var ask = false
    @State private var channel = "All"
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        let c = s.chats.first { $0.sessionId.string == id }, closed = c?.status.string == "closed"
        ScrollView {
            LazyVStack(spacing: 10) {
                if let c { Text([c.visitorEmail.string, c.company.string, c.interest.string].filter { !$0.isEmpty }.joined(separator: "\n")).font(.footnote).foregroundStyle(P.sub).multilineTextAlignment(.center).padding(.bottom, 8) }
                let all = c?.messages.array ?? [], way = ["Typed": "text", "Voice question": "ptt", "Live voice": "s2s"]
                if all.contains(where: { ["ptt", "s2s"].contains($0.channel.string) }) { Chips(items: ["All", "Typed", "Voice question", "Live voice"], selected: { $0 == channel }) { channel = $0 } }
                ForEach(all.filter { channel == "All" || ($0.channel.text ?? "text") == way[channel] }, id: \.id.string) { ChatBubble(m: $0, mine: "owner") }
                if c == nil { ContentUnavailableView(s.loaded ? "This chat is gone" : "Opening the chat", systemImage: "bubble.left", description: Text(s.loaded ? "It may have been deleted on the website." : "")).padding(.top, 120) }
                if closed { Text("This chat is closed.").font(.footnote).foregroundStyle(P.sub) }
            }.padding(16)
        }.defaultScrollAnchor(.bottom).scrollDismissesKeyboard(.interactively).background(P.bg).navigationTitle(c?.visitorName.string ?? "Chat").navigationBarTitleDisplayMode(.inline)
            .safeAreaBar(edge: .bottom) { if !closed && c != nil { VStack(spacing: 6) { if !error.isEmpty { Notice(error) }; Composer(text: $text, hint: "Write a reply") { let t = text; text = ""; Task { do { error = ""; try await s.say(id, t); Feel.tap() } catch { text = t; self.error = error.localizedDescription; Feel.bad() } } } } } }
            .toolbar { Menu("More", systemImage: "ellipsis") { if !closed { Button("Close chat", systemImage: "checkmark") { Task { do { try await s.closeChat(id) } catch { self.error = error.localizedDescription } } } }; Button("Delete chat", systemImage: "trash", role: .destructive) { ask = true } } }
            .confirmationDialog("Delete this chat?", isPresented: $ask, titleVisibility: .visible) { Button("Delete", role: .destructive) { Task { do { try await s.deleteChat(id); dismiss() } catch { self.error = error.localizedDescription } } } } message: { Text("This cannot be undone.") }
    }
}

struct OwnerAssistant: View {
    @State private var bot = OwnerStore.shared.bot
    @State private var text = ""
    var body: some View {
        Thread(items: bot.items, busy: bot.busy, chips: bot.next, welcome: "Ask or tell your assistant", intro: "It can read your site and suggest changes. Nothing changes until you confirm.", tapChip: send, card: { a in AnyView(ActionCard(action: a) { _ in }) })
            .safeAreaBar(edge: .bottom) { Composer(text: $text, hint: "Ask or tell", busy: bot.busy, talk: { Router.shared.cover = .ownerVoice }) { send(text); text = "" } }
            .navigationTitle("Assistant").navigationBarTitleDisplayMode(.inline).toolbar { Menu("More", systemImage: "ellipsis") { ReplyLanguagePicker(language: .mine).pickerStyle(.menu).disabled(bot.busy); Button("Start over", systemImage: "arrow.counterclockwise") { bot.clear() } } }
            .task { if let q = Router.shared.question ?? Debug.ask { Router.shared.question = nil; send(q) } }
    }
    private func send(_ q: String) { Task { await bot.ask(q) } }
}

// Insights.
struct OwnerInsights: View {
    @State private var s = OwnerStore.shared
    var body: some View {
        let t = s.telemetry, f = s.funnel(30), views = max(1, t.pageviewUnique.double), week = s.week(s.downloads + s.messages), top = week.max { $0.1 < $1.1 }
        Screen("Insights") {
            VStack(alignment: .leading, spacing: 12) {
                Text(top.map { $0.1 > 0 ? "\($0.0) was the busiest day this week, with \(Int($0.1)) messages and CV downloads." : "No messages or CV downloads this week yet." } ?? "").foregroundStyle(P.sub)
                Columns(items: week)
            }.padding(.horizontal, 20)
            VStack(alignment: .leading, spacing: 16) {
                H2("From visit to message")
                Meter(label: "Visitors", value: t.pageviewUnique.int.formatted(), part: 1)
                Meter(label: "Opened the architecture", value: t.architectureUnique.int.formatted(), part: t.architectureUnique.double / views)
                Meter(label: "Took the CV", value: f.cvExports.int.formatted(), part: f.cvExports.double / views)
                Meter(label: "Sent a message", value: f.contactMessages.int.formatted(), part: f.contactMessages.double / views)
                Text("Visitors count since \(t.uniqueSinceIso.text.map { String($0.prefix(10)) } ?? "the site began counting"). CV and messages are the last 30 days. You answered \(Int(f.replyRate.double * 100))% of messages.").font(.footnote).foregroundStyle(P.sub)
            }.padding(.horizontal, 20)
            Card("Last 30 days") {
                Row("Different people", value: f.uniqueVisitorEmails.int.formatted())
                Row("Messages answered", value: f.contactReplied.int.formatted()); Row("Messages shortlisted", value: f.contactShortlisted.int.formatted())
                Row("CV emails confirmed", value: f.cvOtpVerified.int.formatted()); Row("High-risk CV downloads", value: f.cvHighRisk.int.formatted())
            }
            if s.chatStats.exists {
                let c = s.chatStats, spoken = c.localeUsage.dict.compactMap { k, v in (v as? NSNumber).map { (k, $0.intValue) } }.sorted { $0.1 > $1.1 }
                Card("Assistant, chat and voice") {
                    Row("Questions answered", value: c.botQuestions.int.formatted()); Row("Live chats asked for", value: c.liveRequests.int.formatted()); Row("Live chats held", value: c.liveSessions.int.formatted()); Row("Open now", value: c.openSessions.int.formatted())
                    Row("Voice questions", sub: "\(c.usage.voiceTurns.int) in the current period", value: c.voiceTurns.int.formatted()); Row("Live voice calls", sub: "\(c.usage.voiceRealtimeSessions.int) in the current period", value: c.voiceRealtimeSessions.int.formatted()); Row("Live voice minutes allowed", value: c.voiceRealtimeMinutes.int.formatted())
                    Row("Languages used", sub: spoken.isEmpty ? "None yet" : spoken.map { x in (Lang.shared.all.first { $0.id == x.0 }?.label ?? x.0) + ", \(x.1)" }.joined(separator: "\n"))
                }
            }
            Card("Look closer") { Row("CV downloads", icon: "doc.text", value: "\(s.downloads.count)") { go(.cvAnalytics) }; Row("Speed and reading", icon: "gauge.with.dots.needle.67percent") { go(.speed) }; Row("Arcade", icon: "gamecontroller", value: "\(t.insights.arcade.plays.int) plays") { go(.arcade) } }
            Card("Other counts") { ForEach([("Page views", "pageviews"), ("Shared links opened", "ogShares"), ("Book a call taps", "bookingClicks"), ("Contact cards saved", "vcfDownloads"), ("QR codes saved", "qrDownloads"), ("Share cards saved", "socialCardDownloads"), ("Web app installs", "pwaInstalls")], id: \.1) { Row($0.0, value: t[$0.1].int.formatted()) }; Row("Role fit checks", value: t.insights.roleFitRuns.int.formatted()) }
        }.refreshable { await s.load() }
    }
}
struct OwnerSpeed: View {
    @State private var s = OwnerStore.shared
    private static let names = ["LCP": ("Main content appears", 4000.0), "INP": ("Taps respond", 500.0), "CLS": ("Page stays still", 0.25), "FCP": ("First thing appears", 3000.0), "TTFB": ("Server answers", 1800.0)]
    var body: some View {
        let i = s.telemetry.insights, most = i.sections.array.map(\.avgSeconds.double).max() ?? 1
        Screen("Speed and reading", intro: "Measured on real visits. Three out of four visits were at least this fast.") {
            ForEach(["mobile", "desktop"], id: \.self) { d in
                let v = i.vitals.array.filter { $0.device.string == d && $0.samples.int > 0 }
                if !v.isEmpty { VStack(alignment: .leading, spacing: 16) { H2(d == "mobile" ? "On phones" : "On computers"); ForEach(v, id: \.metric.string) { x in let n = Self.names[x.metric.string] ?? (x.metric.string, 1)
                    Meter(label: n.0, value: Core.shared.call("insights", "formatVitalValue", x.metric.string, x.p75.double).string, part: x.p75.double / n.1, color: x.rating.string == "good" ? P.good : x.rating.string == "poor" ? P.bad : P.warn, note: (x.rating.string == "good" ? "Good" : x.rating.string == "poor" ? "Slow" : "Could be better") + ". \(x.goodPct.int)% of visits were good, \(x.poorPct.int)% were slow.") } }.padding(.horizontal, 20) }
            }
            VStack(alignment: .leading, spacing: 16) { H2("Where people spend time"); ForEach(i.sections.array, id: \.id.string) { Meter(label: $0.label.string, value: "\($0.avgSeconds.int) seconds", part: $0.avgSeconds.double / most) } }.padding(.horizontal, 20)
            VStack(alignment: .leading, spacing: 16) { H2("How far they scroll"); ForEach(i.scrollDepth.array, id: \.milestone.int) { Meter(label: "\($0.milestone.int)% of the page", value: $0.pageviews.int.formatted(), part: $0.pageviews.double / max(1, i.scrollDepth.array.first?.pageviews.double ?? 1)) } }.padding(.horizontal, 20)
            if !i.topSkills.array.isEmpty { Card("Skills people filter by") { ForEach(i.topSkills.array, id: \.skill.string) { Row($0.skill.string, value: "\($0.count.int)") } } }
        }
    }
}
struct OwnerArcade: View {
    @State private var s = OwnerStore.shared
    var body: some View {
        let a = s.telemetry.insights.arcade
        Screen("Arcade") {
            Card { Row("Opened", value: a.opens.int.formatted()); Row("Players", value: a.players.int.formatted()); Row("Games played", value: a.plays.int.formatted()) }
            Card("By game") { ForEach(a.games.array.sorted { $0.plays.int > $1.plays.int }, id: \.id.string) { g in HStack(spacing: 14) { GameArt(id: g.id.string, small: true).frame(width: 52, height: 52).clipShape(.rect(cornerRadius: 14)); VStack(alignment: .leading, spacing: 2) { Text(g.label.string).font(.headline); Text("\(g.plays.int) plays by \(g.players.int) people, about \(g.avgSeconds.int) seconds each").font(.subheadline).foregroundStyle(P.sub) }; Spacer(minLength: 0); VStack(alignment: .trailing) { Text(g.topScore.int.formatted()).font(.headline.monospacedDigit()); Text("Record").font(.footnote).foregroundStyle(P.sub) } }.padding(14).accessibilityElement(children: .combine) } }
            Card { Row("Choose games", icon: "slider.horizontal.3") { go(.settings("arcade")) } }
        }
    }
}
