import PDFKit
import SwiftUI
import WebKit

/// What goes in the CV. Presets match the website's CV studio.
@Observable final class CvConfig {
    static let shared = CvConfig()
    static let presets = ["summary", "concise", "full", "security", "platform", "fullstack"]
    static let names = ["summary": "Summary", "concise": "Concise", "full": "Full", "security": "Security", "platform": "Platform", "fullstack": "Full-stack", "custom": "Custom"]
    static let sectionNames = ["overview": "Overview", "philosophy": "Philosophy", "experience": "Experience", "skills": "Technical Skills", "certifications": "Certifications", "awards": "Awards", "education": "Education"]
    static let colors: [(String, String, UInt32)] = [("cyan", "Cyan", 0x0891b2), ("cobalt", "Cobalt", 0x2563eb), ("emerald", "Emerald", 0x059669), ("teal", "Teal", 0x0f766e), ("indigo", "Indigo", 0x4f46e5), ("violet", "Violet", 0x7c3aed), ("amber", "Amber", 0xb45309), ("copper", "Copper", 0xc2410c), ("rose", "Rose", 0xbe123c), ("slate", "Slate", 0x475569)]
    static let spacings: [(String, String, CGFloat)] = [("ultra", "Ultra-dense", 0.82), ("compact", "Compact", 0.9), ("executive", "Executive", 1), ("relaxed", "Relaxed", 1.12), ("editorial", "Editorial", 1.25)]
    var preset = "summary"
    var order = ["overview", "philosophy", "experience", "skills", "certifications", "awards", "education"]
    var on: Set<String> = ["overview", "experience", "skills", "certifications", "education"]
    var experience = "compact"
    var skills = "compact"
    var certs = "top6"
    var awards = "featured"
    var color = Prefs.shared.amber ? "amber" : "cyan"
    var spacing = "executive"
    /// The career bar, cloud radar, proof counts and QR code, like the website's Visual Radars switch.
    var radars = true

    func apply(_ p: String) {
        preset = p
        let all = Set(order)
        on = p == "summary" ? all.subtracting(["philosophy", "awards"]) : p == "platform" ? all.subtracting(["philosophy"]) : p == "fullstack" ? all.subtracting(["philosophy", "awards"]) : all
        experience = p == "summary" ? "compact" : ["full", "platform"].contains(p) ? "full" : "concise"
        skills = p == "summary" ? "compact" : "full"
        certs = p == "full" ? "full" : ["summary", "fullstack"].contains(p) ? "top6" : "top8"
        awards = p == "full" ? "full" : "featured"
    }
    var hint: String {
        switch preset {
        case "summary": "Recent roles, short skills, top certificates and education"
        case "concise": "All roles with top highlights, full skills and key awards"
        case "full": "Everything: all roles, certificates, awards and recommendations"
        case "security": "Philosophy, concise roles, full skills and featured awards"
        case "platform": "Full roles and skills, top certificates and featured awards"
        case "fullstack": "Concise roles, full skills, top certificates and education"
        default: "\(on.count) sections chosen"
        }
    }
    var tint: UIColor { UIColor(Color(hex: Self.colors.first { $0.0 == color }?.2 ?? 0x0891b2)) }
    var scale: CGFloat { Self.spacings.first { $0.0 == spacing }?.2 ?? 1 }
    /// The website's names for each format, used in the file name and the owner's download log.
    var label: String { ["summary": "Executive Summary", "concise": "Concise CV", "full": "Entire Portfolio", "security": "Security Track", "platform": "Platform Track", "fullstack": "Full-stack Track"][preset] ?? "Custom Selection" }
    var file: String { "Mohammed_Sufyan_" + (["summary": "Executive_Summary", "concise": "Concise_CV", "full": "Full_Portfolio", "security": "Security_Track", "platform": "Platform_Track", "fullstack": "Fullstack_Track"][preset] ?? "Custom_CV") }
    /// nil follows the app's light or dark look.
    var light: Bool?
    static let firstOrder = ["overview", "philosophy", "experience", "skills", "certifications", "awards", "education"]
    func web(light: Bool) -> [String: Any] {
        ["preset": preset, "sections": Dictionary(uniqueKeysWithValues: order.map { ($0, on.contains($0)) }), "order": order, "experienceDepth": experience, "skillsDepth": skills, "certsDepth": certs, "awardsDepth": awards,
         "theme": light ? "light" : "dark", "density": spacing, "accent": color, "radars": radars, "label": label]
    }
    /// The same link the website's CV reads, so it opens there (and here) with these choices.
    func link(light: Bool) -> URL {
        var u = URLComponents(string: API.site + "/")!
        u.queryItems = [.init(name: "cv", value: preset), .init(name: "theme", value: light ? "light" : "dark"), .init(name: "density", value: spacing), .init(name: "accent", value: color)]
        if !radars { u.queryItems?.append(.init(name: "radars", value: "0")) }
        if order != Self.firstOrder { u.queryItems?.append(.init(name: "order", value: order.joined(separator: ","))) }
        if preset == "custom" { u.queryItems?.append(.init(name: "sections", value: Self.firstOrder.filter(on.contains).joined(separator: ","))) }
        return u.url!
    }
    /// Takes the choices from a shared link. Anything the website would not accept is left as it is.
    func take(_ q: [URLQueryItem]) {
        func v(_ n: String) -> String? { q.first { $0.name == n }?.value?.trimmingCharacters(in: .whitespaces).lowercased() }
        func list(_ n: String) -> [String] { (v(n) ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.reduce(into: [String]()) { if Self.firstOrder.contains($1), !$0.contains($1) { $0.append($1) } } }
        guard let p = v("cv"), Self.names[p] != nil else { return }
        if p == "custom" { preset = p } else { apply(p) }
        if let t = v("theme"), ["light", "dark"].contains(t) { light = t == "light" }
        if let d = v("density"), Self.spacings.contains(where: { $0.0 == d }) { spacing = d }
        if let a = v("accent"), Self.colors.contains(where: { $0.0 == a }) { color = a }
        if let r = v("radars") { if ["0", "false"].contains(r) { radars = false } else if ["1", "true"].contains(r) { radars = true } }
        let o = list("order"), s = list("sections")
        if !o.isEmpty { order = o + Self.firstOrder.filter { !o.contains($0) } }
        if !s.isEmpty { on = Set(s) }
    }
    static var content: [String: Any] {
        func j<V: Encodable>(_ v: V) -> Any { (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(v))) ?? [] }
        let s = Site.shared
        return ["disciplines": j(s.disciplines), "experience": j(s.companies), "certifications": j(s.certs), "awards": j(s.awards), "recommendations": j(s.recs), "stats": s.raw.stats.raw ?? [], "certificationCategories": s.raw.certificationCategories.raw ?? [], "awardGroups": s.raw.awardGroups.raw ?? []]
    }

    // The same picks the website makes.
    private static let top6: Set = ["cert-house-of-edtech-ai", "cert-db-ai-agent", "cert-aws-devops-pro", "cert-aws-saa", "cert-google-ace", "cert-ms-devops-expert"]
    private static let best: Set = ["award-cisco-ptw-sep2026", "award-cisco-ptw-aug2026", "award-hcl-kc-mar2026", "award-hcl-star-mar2025", "award-hcl-achieve-o4", "award-hcl-spark-apr2021", "award-tcs-service-2019", "award-tcs-spot-2017"]
    var companies: [Company] {
        Site.shared.companies.map { c in
            var c = c
            if experience == "compact" { c.roles = Array(c.roles.prefix(c.company.contains("HCL") ? 2 : 1)) }
            if experience != "full" { let n = experience == "compact" ? 2 : 3; c.roles = c.roles.map { var r = $0; r.highlights = Array(r.highlights.prefix(n)); return r } }
            return c
        }
    }
    var certGroups: [(String, [Cert])] {
        let all = Site.shared.certs
        if certs != "full" {
            let ids = certs == "top6" ? Self.top6 : Self.top6.union(["cert-be10x-ai", "cert-google-genai"])
            return [("Flagship Cloud, AI & Architecture Credentials", all.filter { ids.contains($0.id) })]
        }
        let groups = Site.shared.raw.certificationCategories.array.map { g in (g.name.string, all.filter { g.certIds.strings.contains($0.id) }) }
        let seen = Set(groups.flatMap { $0.1.map(\.id) }), rest = all.filter { !seen.contains($0.id) }
        return (rest.isEmpty ? groups : groups + [("More", rest)]).filter { !$0.1.isEmpty }
    }
    var awardGroups: [(String, [Award])] {
        let all = Site.shared.awards.filter { awards == "full" || Self.best.contains($0.id) }
        return all.reduce(into: [(String, [Award])]()) { o, a in if let i = o.firstIndex(where: { $0.0 == a.organization }) { o[i].1.append(a) } else { o.append((a.organization, [a])) } }
    }
    var recs: [Rec] { Site.shared.recs.filter { awards == "full" || $0.featured == true } }

    var plainText: String {
        func j<V: Encodable>(_ v: V) -> Any { (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(v))) ?? [] }
        return Core.shared.call("misc", "buildAtsPlainTextResume", [
            "sections": Dictionary(uniqueKeysWithValues: order.map { ($0, on.contains($0)) }), "skillsDepth": skills, "experienceDepth": experience,
            "visibleExperience": j(companies), "visibleCertCategories": certGroups.map { ["id": $0.0, "name": $0.0, "certs": j($0.1)] },
            "visibleAwardsGroups": awardGroups.map { ["organization": $0.0, "tagline": "", "awards": j($0.1)] }, "visibleRecommendations": j(recs),
            "disciplines": j(Site.shared.disciplines), "totalCertifications": Site.shared.certs.count, "totalRecommendations": Site.shared.recs.count, "stats": Site.shared.raw.stats.raw ?? [],
        ] as [String: Any]).string
    }
}

/// Saves the website's own CV page as A4 pages with real, selectable text.
final class CvMaker: NSObject, WKNavigationDelegate {
    static let shared = CvMaker()
    struct Made: Equatable { var data = Data(), pages = 0, words = 0, minutes = 0 }
    private var web: WKWebView?
    private var ready = false
    private var waiting: [CheckedContinuation<Void, Never>] = []
    private var last: Task<Made?, Never>?
    private var newest = 0

    /// One at a time: the page holds one CV. A request that a newer one has replaced is skipped.
    func make(_ c: CvConfig, light: Bool) async -> Made? {
        newest += 1
        let mine = newest, before = last, config = c.web(light: light)
        let t = Task { () -> Made? in _ = await before?.value; return mine == newest ? await draw(config, light: light) : nil }
        last = t
        return await t.value
    }
    private func draw(_ config: [String: Any], light: Bool) async -> Made? {
        await load()
        guard let web else { return nil }
        let content = CvConfig.content, english = Lang.shared.id == "en-US", rtl = Lang.shared.current.rtl
        var words: [String: String] = [:], page = JSON([String: Any]())
        for pass in 0..<2 {
            guard let r = try? await web.callAsyncJavaScript("return await cvPage(config, content, rtl, words)", arguments: ["config": config, "content": content, "rtl": rtl, "words": words], contentWorld: .page) as? [String: Any] else { return nil }
            page = JSON(r)
            let missing = page.missing.strings
            if english || pass == 1 || missing.isEmpty { break }
            for m in missing { words[m] = T(m) }
        }
        struct Piece { let page: Int; let y, top, height: CGFloat; let pdf: CGPDFPage }
        var pieces: [Piece] = []
        for s in page.slices.array {
            let k = WKPDFConfiguration(); k.rect = CGRect(x: 0, y: s.top.cg, width: 1024, height: s.height.cg)
            guard let d = try? await web.pdf(configuration: k), let p = CGDataProvider(data: d as CFData).flatMap({ CGPDFDocument($0) })?.page(at: 1) else { return nil }
            pieces.append(Piece(page: s.page.int, y: s.y.cg, top: s.top.cg, height: s.height.cg, pdf: p))
        }
        guard let count = pieces.last.map({ $0.page + 1 }) else { return nil }
        let mm: CGFloat = 72 / 25.4, a4 = CGRect(x: 0, y: 0, width: 210 * mm, height: 297 * mm), left = 8 * mm, scale = 194 * mm / 1024
        let f = UIGraphicsPDFRendererFormat(); f.documentInfo = [kCGPDFContextTitle: "Mohammed Sufyan — \(config["label"] ?? "CV")", kCGPDFContextAuthor: "Mohammed Sufyan"] as [String: Any]
        let ref = "CV-" + String(Int(Date.now.timeIntervalSince1970 * 1000), radix: 36).uppercased()
        let data = UIGraphicsPDFRenderer(bounds: a4, format: f).pdfData { ctx in
            let cg = ctx.cgContext
            for n in 0..<count {
                ctx.beginPage()
                UIColor(Color(hex: light ? 0xffffff : 0x06080d)).setFill(); ctx.fill(a4)
                for p in pieces where p.page == n {
                    cg.saveGState()
                    cg.translateBy(x: left, y: p.y * mm + p.height * scale); cg.scaleBy(x: scale, y: -scale)
                    cg.clip(to: CGRect(x: 0, y: 0, width: 1024, height: p.height)); cg.drawPDFPage(p.pdf)
                    cg.restoreGState()
                    // Link areas are measured from the bottom of the page.
                    for l in page.links.array where l.top.cg >= p.top - 1 && l.top.cg + l.height.cg <= p.top + p.height + 1 {
                        if let u = URL(string: l.url.string) { ctx.setURL(u, for: CGRect(x: left + l.x.cg * scale, y: a4.height - p.y * mm - (l.top.cg - p.top + l.height.cg) * scale, width: l.width.cg * scale, height: l.height.cg * scale)) }
                    }
                }
                let line = UIColor(Color(hex: light ? 0xcbd5e1 : 0x1e293b)), ink = UIColor(Color(hex: light ? 0x475569 : 0x64748b))
                line.setFill(); ctx.fill(CGRect(x: left, y: 287 * mm, width: 194 * mm, height: 0.6))
                for (text, size, align) in [(T("Mohammed Sufyan") + " · " + T("Software Engineer"), 7.5, rtl ? NSTextAlignment.right : .left), ("Ref: " + ref, 6.5, .center), (T("Page \(n + 1) of \(count)"), 7.5, rtl ? .left : .right)] {
                    let s = NSMutableParagraphStyle(); s.alignment = align
                    NSAttributedString(string: text, attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: ink, .paragraphStyle: s]).draw(in: CGRect(x: left, y: 289 * mm, width: 194 * mm, height: 12))
                }
            }
        }
        return Made(data: data, pages: count, words: page.words.int, minutes: page.minutes.int)
    }
    private func load() async {
        if ready { return }
        if web == nil {
            let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
            let w = WKWebView(frame: CGRect(x: 0, y: 0, width: 1024, height: 1448), configuration: c); w.navigationDelegate = self; w.scrollView.contentInsetAdjustmentBehavior = .never; web = w
            if let u = Bundle.main.url(forResource: "cv", withExtension: "html"), let h = try? String(contentsOf: u, encoding: .utf8) { w.loadHTMLString(h, baseURL: nil) }
        }
        await withCheckedContinuation { waiting.append($0) }
    }
    private func release() { waiting.forEach { $0.resume() }; waiting = [] }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { ready = true; release() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { ready = false; web = nil; release() }
    func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { a.request.url?.scheme == "about" ? .allow : .cancel }
}

struct PDFPages: UIViewRepresentable {
    let data: Data
    func makeUIView(context: Context) -> PDFView {
        let v = PDFView(); v.displayMode = .singlePageContinuous; v.displayDirection = .horizontal; v.usePageViewController(true)
        v.autoScales = true; v.backgroundColor = .clear; v.pageShadowsEnabled = true
        return v
    }
    func updateUIView(_ v: PDFView, context: Context) { if context.coordinator.last != data { v.document = PDFDocument(data: data); v.autoScales = true; context.coordinator.last = data } }
    func makeCoordinator() -> C { C() }
    final class C { var last = Data() }
}

struct CvScreen: View {
    @State private var c = CvConfig.shared
    @State private var made = CvMaker.Made()
    @State private var drawing = true
    @State private var copied = false
    @Environment(\.colorScheme) private var scheme
    private var light: Bool { c.light ?? (scheme == .light) }
    @State private var asking: GateAction?
    @State private var then: (() -> Void)?
    @State private var shared: ShareFile?
    @State private var note = ""
    @State private var good = false
    @State private var editing = false
    private struct ShareFile: Identifiable { let id = UUID(); let url: URL }
    private var key: String { "\(c.order)\(c.on.sorted())\(c.experience)\(c.skills)\(c.certs)\(c.awards)\(c.color)\(c.spacing)\(c.radars)\(light)\(Lang.shared.id)" }
    var body: some View {
        Screen("CV", intro: "Choose what goes in, then save or print it.") {
            PDFPages(data: made.data).frame(height: 470).opacity(drawing ? 0.45 : 1).overlay { if drawing { ProgressView().controlSize(.large) } }.animation(.snappy, value: drawing).accessibilityElement().accessibilityLabel(T("CV preview"))
            if made.pages > 0 {
                HStack(spacing: 18) { Label(T(made.pages == 1 ? "1 A4 page" : "\(made.pages) A4 pages"), systemImage: "doc"); Label(T("\(made.words.formatted(.number.grouping(.never))) words"), systemImage: "text.word.spacing"); Label(T("\(made.minutes) min read"), systemImage: "clock") }
                    .font(.footnote.weight(.medium)).foregroundStyle(P.sub).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity).padding(.horizontal, 16)
            }
            VStack(alignment: .leading, spacing: 10) {
                Chips(items: CvConfig.presets.map { CvConfig.names[$0]! }, selected: { $0 == CvConfig.names[c.preset] }) { n in withAnimation(.snappy) { c.apply(CvConfig.presets.first { CvConfig.names[$0] == n }!) } }
                Text(T(c.hint)).font(.footnote).foregroundStyle(P.sub)
            }.padding(.horizontal, 16)
            if !note.isEmpty { Notice(note, good: good) }
            if Site.shared.on("enableCvDownloads") {
                VStack(spacing: 10) {
                    BigButton("Save PDF", icon: "arrow.down.doc") { need(.pdf) { share(made.data, c.file + ".pdf") } }
                    Pair {
                        BigButton("Print", icon: "printer", soft: true) { need(.print) { printIt() } }
                        BigButton(copied ? "Copied" : "Copy text", icon: copied ? "checkmark" : "doc.on.doc", soft: true) { need(.ats) { UIPasteboard.general.string = c.plainText; Feel.good(); copied = true } }
                    }
                    BigButton("Save as a text file", icon: "text.alignleft", soft: true) { need(.ats) { share(Data(c.plainText.utf8), c.file + ".txt") } }
                    SendRow(check: { f in need(.pdf, f) }, parcel: {
                        let u = URL.temporaryDirectory.appending(path: c.file + ".pdf"), ok = (try? made.data.write(to: u)) != nil
                        return Parcel(subject: "Mohammed Sufyan, " + T("CV"), link: c.link(light: light), file: ok ? u : nil)
                    }).padding(.top, 8)
                }.padding(.horizontal, 16).disabled(drawing || made.data.isEmpty)
            } else { Notice("CV downloads are paused right now. You can still read it here.") }
            Picker(T("Paper"), selection: Binding { light } set: { c.light = $0 }) { Text(T("Light paper")).tag(true); Text(T("Dark theme")).tag(false) }.pickerStyle(.segmented).controlSize(.large).padding(.horizontal, 16)
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Color")).font(.headline).padding(.horizontal, 4)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 5), spacing: 10) {
                    ForEach(CvConfig.colors, id: \.0) { x in
                        Button { Feel.tick(); c.color = x.0 } label: {
                            Circle().fill(Color(hex: x.2)).frame(width: 40, height: 40).overlay { if c.color == x.0 { Image(systemName: "checkmark").font(.headline).foregroundStyle(.white) } }
                                .padding(4).overlay(Circle().stroke(c.color == x.0 ? P.ink : .clear, lineWidth: 2)).frame(height: 52)
                        }.buttonStyle(.plain).accessibilityLabel(T(x.1)).accessibilityAddTraits(c.color == x.0 ? .isSelected : [])
                    }
                }
            }.padding(.horizontal, 16)
            Card {
                HStack { Text(T("Spacing")); Spacer(); Picker(T("Spacing"), selection: $c.spacing) { ForEach(CvConfig.spacings, id: \.0) { Text(T($0.1)).tag($0.0) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52)
                Toggle(T("Visual radars"), isOn: $c.radars).tint(P.tint).padding(.horizontal, 16).frame(minHeight: 52)
                ShareLink(item: c.link(light: light)) { HStack { Text(T("Share this CV as a link")).foregroundStyle(P.ink); Spacer(); Image(systemName: "square.and.arrow.up").foregroundStyle(P.tint) }.padding(.horizontal, 16).frame(minHeight: 52).contentShape(.rect) }.buttonStyle(PressStyle())
                Row("Sections and order", value: "\(c.on.count)") { editing = true }
            }
        }
        .task(id: key) {
            drawing = true
            guard let m = await CvMaker.shared.make(c, light: light), !Task.isCancelled else { if !Task.isCancelled { drawing = false; note = T("The CV could not be drawn. Please try again."); good = false }; return }
            made = m; drawing = false; if !good { note = "" }
            #if DEBUG
            try? m.data.write(to: URL.documentsDirectory.appending(path: "cv-\(c.preset)-\(light ? "light" : "dark")-\(Lang.shared.id).pdf"))
            #endif
        }
        .task(id: copied) { if copied { try? await Task.sleep(for: .seconds(2.5)); copied = false } }
        .sheet(item: $asking) { a in GateForm(action: a, label: c.label) { asking = nil; let t = then; then = nil; t?() }.presentationDragIndicator(.visible) }
        .sheet(item: $shared) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $editing) { sections }
    }
    private var sections: some View {
        NavigationStack {
            List {
                Section(T("Drag to change the order")) {
                    ForEach(c.order, id: \.self) { s in
                        Toggle(T(CvConfig.sectionNames[s]!), isOn: Binding { c.on.contains(s) } set: { v in if v { c.on.insert(s) } else if c.on.count > 1 { c.on.remove(s) }; c.preset = "custom" }).tint(P.tint)
                    }.onMove { c.order.move(fromOffsets: $0, toOffset: $1) }
                    if c.order != CvConfig.firstOrder { Button(T("Reset order"), systemImage: "arrow.counterclockwise") { withAnimation { c.order = CvConfig.firstOrder } } }
                }
                Section(T("How much detail")) {
                    Picker(T("Experience"), selection: edit(\.experience)) { Text(T("Recent roles")).tag("compact"); Text(T("All roles, short")).tag("concise"); Text(T("Everything")).tag("full") }
                    Picker(T("Technical Skills"), selection: edit(\.skills)) { Text(T("Short")).tag("compact"); Text(T("Everything")).tag("full") }
                    Picker(T("Certifications"), selection: edit(\.certs)) { Text(verbatim: "6").tag("top6"); Text(verbatim: "8").tag("top8"); Text(T("Everything")).tag("full") }
                    Picker(T("Awards"), selection: edit(\.awards)) { Text(T("Featured")).tag("featured"); Text(T("Everything")).tag("full") }
                }
            }.environment(\.editMode, .constant(.active)).scrollContentBackground(.hidden).background { PageBack() }.navigationTitle(T("Sections")).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button(T("Done"), systemImage: "checkmark") { editing = false } } }
        }.presentationDetents([.large])
    }
    private func edit(_ k: ReferenceWritableKeyPath<CvConfig, String>) -> Binding<String> { Binding { c[keyPath: k] } set: { c[keyPath: k] = $0; c.preset = "custom" } }
    private func need(_ a: GateAction, _ f: @escaping () -> Void) {
        note = ""
        let go = {
            Task {
                do { try await Gate.shared.record(a, label: c.label); f() } catch let e as APIError where e.expired { then = { need(a, f) }; asking = a } catch { note = error.localizedDescription; good = false }
            }
        }
        if Gate.shared.isOpen(a) { _ = go() } else { then = { _ = go() }; asking = a }
    }
    private func share(_ d: Data, _ name: String) {
        let u = URL.temporaryDirectory.appending(path: name); try? d.write(to: u); shared = ShareFile(url: u)
    }
    private func printIt() {
        let p = UIPrintInteractionController.shared, i = UIPrintInfo(dictionary: nil)
        i.jobName = c.file; i.outputType = .general; p.printInfo = i; p.printingItem = made.data; p.present(animated: true)
    }
}
extension GateAction: Identifiable { var id: String { rawValue } }
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }
    func updateUIViewController(_ v: UIActivityViewController, context: Context) {}
}
