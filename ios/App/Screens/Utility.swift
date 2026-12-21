import SwiftUI

struct SearchScreen: View {
    @State private var q = ""
    private struct Hit: Identifiable { let id: String; let title, sub, icon: String; let go: () -> Void }
    private var hits: [Hit] {
        let s = Site.shared, r = Router.shared
        func ok(_ f: [String]) -> Bool { let words = q.split(separator: " "); return words.allSatisfy { w in f.contains { $0.localizedCaseInsensitiveContains(w) || T($0).localizedCaseInsensitiveContains(w) } } }
        var o: [Hit] = []
        for c in s.openCases where ok([c.title, c.problem] + c.stack) { o.append(Hit(id: "c" + c.id, title: c.title, sub: "Case study", icon: "square.stack.3d.up") { r.push(.caseStudy(c.id)) }) }
        for c in s.career where ok([c.role.role, c.company, c.role.location] + c.role.technologies) { o.append(Hit(id: "r\(c.id)", title: c.role.role, sub: T(c.shortCompany) + ", " + c.dates, icon: "briefcase") { r.push(.role(c.id)) }) }
        for c in s.certs where ok([c.title, c.issuer] + c.skills) { o.append(Hit(id: "t" + c.id, title: c.title, sub: T("Certification") + ", " + niceMonth(c.issueDate), icon: "checkmark.seal") { r.push(.cert(c.id)) }) }
        for a in s.awards where ok([a.title, a.organization]) { o.append(Hit(id: "a" + a.id, title: a.title, sub: T("Award") + ", " + niceMonth(a.date), icon: "rosette") { r.push(.award(a.id)) }) }
        for g in s.playable where ok([g.title, g.blurb]) { o.append(Hit(id: "g" + g.id, title: g.title, sub: "Game", icon: "gamecontroller") { r.cover = .game(g.id) }) }
        for d in s.disciplines where ok([d.title] + d.technologies) { o.append(Hit(id: "d" + d.id, title: d.title, sub: "Skills", icon: "chart.bar") { r.push(.skills) }) }
        return o
    }
    var body: some View {
        Screen("Search") {
            if !q.isEmpty {
                if hits.isEmpty { ContentUnavailableView(T("No matches"), systemImage: "magnifyingglass", description: Text(T("Try a skill, a company or a game."))) } else { Card { ForEach(hits.prefix(30)) { h in Row(h.title, sub: h.sub, icon: h.icon, action: h.go) } } }
                Card { Row("Ask the assistant", sub: "“\(q)”", icon: "sparkles") { Router.shared.ask(q) } }
            }
            Card("Do something") {
                if Site.shared.on("enableTerminal") { Row("Open the engineering terminal", icon: "terminal") { Router.shared.push(.terminal) } }
                if Site.shared.on("enableDigitalCard") { Row("Share my card", icon: "person.text.rectangle") { Router.shared.tab = .connect } }
                if Site.shared.on("enableResumeStudio") { Row("Open CV", icon: "doc.text") { Router.shared.push(.cv) } }
                if Site.shared.on("enableContactForm") { Row("Send a message", icon: "envelope") { Router.shared.push(.message) } }
                if Site.shared.on("enableAnnouncements") { Row("Announcements", icon: "newspaper") { Router.shared.push(.news) } }
                Row("Recommendations", icon: "quote.bubble") { Router.shared.push(.recs) }
                Row("Philosophy", icon: "lightbulb") { Router.shared.push(.education) }
                if Site.shared.on("enableRoleFit") { Row("Check role fit", icon: "checkmark.circle") { Router.shared.push(.roleFit) } }
                Row("Change colors", icon: "slider.horizontal.3") { Router.shared.push(.settings) }
                Row("Change language", icon: "globe") { Router.shared.push(.language) }
            }
            if q.isEmpty {
                VStack(alignment: .leading, spacing: 12) { H2("Try"); Chips(items: ["Databricks", "Kubernetes", "Cisco", "AWS", "Security"], selected: { _ in false }) { q = $0 } }.padding(.horizontal, 20)
            }
        }.searchable(text: $q, prompt: Text(T("Skills, roles, certificates, games")))
    }
}

struct SettingsScreen: View {
    @State private var p = Prefs.shared
    var body: some View {
        Screen("Settings") {
            VStack(alignment: .leading, spacing: 8) {
                Text(T("Appearance")).font(.headline).padding(.horizontal, 4)
                Picker(T("Appearance"), selection: $p.theme) { ForEach(ThemeChoice.allCases, id: \.self) { Text(T($0.label)).tag($0) } }.pickerStyle(.segmented).controlSize(.large)
                Pair { swatch(false, "Cyan", 0x22d3ee); swatch(true, "Amber", 0xfbbf24) }.padding(.top, 6)
            }.padding(.horizontal, 16)
            Card {
                Row("Language", icon: "globe", value: Lang.shared.current.nativeLabel) { Router.shared.push(.language) }
                Row("Notifications", icon: "bell") { if let u = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(u) } }
            }
            Card("Feel") { Toggler("Haptics", on: $p.haptics); Toggler("Game sounds", on: $p.sounds); Toggler("Holiday themes", sub: "Lights, lamps and snow around each festival", on: $p.festive) }
            Card { Row("Owner sign-in", icon: "lock") { Router.shared.cover = .ownerDoor } }
            #if DEBUG
            Card("Test build", footer: "Test builds use sample replies, so nothing reaches the real website.") { Toggler("Use the live website", on: Binding { !API.sample } set: { UserDefaults.standard.set($0, forKey: "live") }) }
            #endif
            Card(footer: "Your best scores and choices stay on this iPhone.") {
                Row("Website", icon: "safari") { UIApplication.shared.open(URL(string: API.site)!) }
                Row("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String)
            }
        }
    }
    private func swatch(_ amber: Bool, _ name: String, _ hex: UInt32) -> some View {
        Button {
            Feel.tick(); withAnimation(.snappy) { p.amber = amber }
            UIApplication.shared.setAlternateIconName(amber ? "AppIcon-Amber" : nil) { _ in }
        } label: {
            HStack(spacing: 10) { Circle().fill(Color(hex: hex)).frame(width: 26, height: 26); Text(T(name)).font(.headline); Spacer(); if p.amber == amber { Image(systemName: "checkmark").foregroundStyle(P.tint).font(.headline) } }
                .padding(.horizontal, 16).frame(minHeight: 56).background(P.card, in: .rect(cornerRadius: 20)).overlay(RoundedRectangle(cornerRadius: 20).stroke(p.amber == amber ? P.tint : P.line, lineWidth: p.amber == amber ? 2 : 1))
        }.buttonStyle(.plain).accessibilityAddTraits(p.amber == amber ? .isSelected : [])
    }
}

struct LanguageScreen: View {
    var body: some View {
        let on = Set(Site.shared.settings.siteLocalesEnabled.strings), l = Lang.shared
        Screen("Language", intro: "Changes the app, the assistant and your emails.") {
            Card(footer: "Arabic and Urdu flip the whole layout to read from right to left.") {
                ForEach(l.all.filter { on.isEmpty || on.contains($0.id) }) { x in
                    Button { Feel.tick(); withAnimation { l.set(x.id) } } label: {
                        HStack { VStack(alignment: .leading, spacing: 2) { Text(verbatim: x.nativeLabel); if x.nativeLabel != x.label { Text(T(x.label)).font(.subheadline).foregroundStyle(P.sub) } }; Spacer(); if x.id == l.id { Image(systemName: "checkmark").font(.headline).foregroundStyle(P.tint) } }.padding(.horizontal, 16).padding(.vertical, 8).frame(minHeight: 54)
                    }.buttonStyle(PressStyle()).accessibilityAddTraits(x.id == l.id ? .isSelected : [])
                }
            }
        }
    }
}

/// sufyanctl: the website's engineering terminal, command for command.
struct TerminalScreen: View {
    struct Line: Identifiable { let id = UUID(); let text: String; var kind = 0 }
    @State private var lines = [Line(text: "sufyanctl v2.0\nType help, or tap a command below.", kind: 2)]
    @State private var input = ""
    @State private var past: [String] = []
    @FocusState private var focus: Bool
    private static let quick = ["help", "whoami", "ls certs --cloud=aws", "trace career --company=cisco", "ls awards", "recs", "cat philosophy.txt", "export --vcard", "open cv", "clear"]
    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 10) { ForEach(lines) { l in Text(verbatim: l.text).foregroundStyle([Color(hex: 0xd5deea), Color(hex: 0x6ee7b7), P.glow, Color(hex: 0xfda4af)][l.kind]).textSelection(.enabled) } }
                    .font(.system(.subheadline, design: .monospaced)).frame(maxWidth: .infinity, alignment: .leading).padding(16)
            }.defaultScrollAnchor(.bottom).scrollDismissesKeyboard(.interactively)
            ScrollView(.horizontal) {
                HStack(spacing: 8) { ForEach(Self.quick, id: \.self) { c in Button(c) { run(c) }.font(.system(.subheadline, design: .monospaced).weight(.semibold)).foregroundStyle(P.glow).padding(.horizontal, 14).frame(minHeight: 44).background(Color(hex: 0x10202b), in: .capsule) } }
            }.scrollIndicators(.hidden).contentMargins(.horizontal, 16).padding(.vertical, 8)
            HStack(spacing: 10) {
                Text(verbatim: "$").foregroundStyle(Color(hex: 0x6ee7b7))
                TextField("", text: $input).focused($focus).textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.go).onSubmit { run(input); input = ""; focus = true }.foregroundStyle(.white).accessibilityLabel(T("Command"))
                if let last = past.last { Button(T("Last command"), systemImage: "arrow.up") { input = last }.labelStyle(IconBox(size: 44)) }
            }.font(.system(.body, design: .monospaced)).padding(.horizontal, 16).frame(minHeight: 52).background(Color(hex: 0x0d1420))
        }.background(P.night).environment(\.layoutDirection, .leftToRight).navigationTitle("sufyanctl").navigationBarTitleDisplayMode(.inline).toolbarColorScheme(.dark, for: .navigationBar).preferredColorScheme(.dark)
    }
    private func run(_ raw: String) {
        let cmd = raw.trimmingCharacters(in: .whitespaces); guard !cmd.isEmpty else { return }
        past.append(cmd)
        let l = cmd.lowercased(), s = Site.shared, p = s.person, parts = l.split(separator: " ").map(String.init)
        if l == "clear" || l == "cls" { lines = []; return }
        lines.append(Line(text: "$ " + cmd, kind: 1))
        func out(_ t: String, _ k: Int = 0) { lines.append(Line(text: t, kind: k)) }
        func flag(_ n: String) -> String? { parts.first { $0.hasPrefix(n + "=") }.map { String($0.dropFirst(n.count + 1)) } }
        if l == "help" || l == "?" {
            out("whoami\nls certs [--cloud=aws|azure|gcp|databricks|ai]\ntrace career [--company=cisco|hcl|tcs]\nls awards\nrecs\ncat philosophy.txt\nexport --vcard\nopen <cv|card|experience|cases|skills|certs|honors|contact>\nclear", 2)
        } else if l == "whoami" {
            out("\(p.name.string)\n\(p.title.string)\n\(p.location.string)\n\(p.experienceYears.string) years across the US, UK and India\n\(s.certs.count) credentials, \(s.awards.count) awards, \(s.recs.count) recommendations\n\(p.email.string)")
        } else if l.hasPrefix("ls certs") {
            let f = flag("--cloud"), keys = ["aws": "amazon", "azure": "microsoft", "microsoft": "microsoft", "gcp": "google", "google": "google", "databricks": "databricks"]
            let m = s.certs.filter { c in f == nil || f == "all" ? true : f == "ai" ? c.category == "ai" : keys[f!].map { c.issuer.lowercased().contains($0) } ?? true }
            m.isEmpty ? out("No certifications matched \(f ?? "").", 3) : out(m.map { "• [\($0.issueDate)] \($0.title), \($0.issuer)" + (($0.credentialId ?? "").isEmpty ? "" : " (\($0.credentialId ?? ""))") }.joined(separator: "\n"))
        } else if l.hasPrefix("trace career") {
            let f = flag("--company").map { $0 == "tcs" ? "tata" : $0 }
            let m = s.companies.filter { f == nil || $0.company.lowercased().contains(f!) }
            m.isEmpty ? out("No career entries found for \(f ?? "").", 3) : out(m.map { c in "▸ \(c.company) (\(c.tenure))\n" + c.roles.map { "  - \($0.role) [\($0.period)]" + ($0.proofMetric.map { "\n    proof: \($0)" } ?? "") }.joined(separator: "\n") }.joined(separator: "\n"))
        } else if l == "ls awards" { out(s.awards.prefix(8).map { "★ \($0.date) \($0.title)" }.joined(separator: "\n") + "\n… plus \(max(0, s.awards.count - 8)) more in Awards")
        } else if l.hasPrefix("recs") { out(s.recs.filter { $0.featured ?? false }.prefix(3).map { "“\($0.quote.prefix(145))…”\n  \($0.author)" }.joined(separator: "\n\n"))
        } else if l == "philosophy" || l == "cat philosophy.txt" { out("\(p.philosophy.quote1.string)\n\n\(p.philosophy.body.string)\n\n\(p.philosophy.poem.string)")
        } else if l == "vcard" || l == "export --vcard" { ContactCard.add(); out("Contact card ready.", 2)
        } else if parts[0] == "open" || parts[0] == "goto" {
            let r = Router.shared, to: [String: () -> Void] = ["cv": { r.push(.cv) }, "resume": { r.push(.cv) }, "card": { r.tab = .connect }, "qr": { r.tab = .connect }, "contact": { r.tab = .connect }, "experience": { r.push(.experience) }, "cases": { r.tab = .work }, "skills": { r.push(.skills) }, "certs": { r.push(.certs) }, "certifications": { r.push(.certs) }, "honors": { r.push(.awards) }, "awards": { r.push(.awards) }, "education": { r.push(.education) }, "philosophy": { r.push(.education) }, "overview": { r.tab = .home }]
            if let g = parts.dropFirst().first.flatMap({ to[$0] }) { focus = false; g() } else { out("Usage: open <cv|card|experience|cases|skills|certs|honors|contact>", 3) }
        } else { out("Command not found: \(cmd). Type help for the list.", 3); Feel.bad() }
    }
}
