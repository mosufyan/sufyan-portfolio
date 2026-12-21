import SwiftUI

struct RoleScreen: View {
    let index: Int
    private var full: Bool { ReadingMode.deep }
    var body: some View {
        let c = Site.shared.career
        if c.indices.contains(index) { page(c[index]) } else { Gone() }
    }
    private func page(_ r: CareerRole) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .top) { IconTile(icon: "building.2.fill", size: 56); Spacer(); if r.current { Badge(text: "Current role", color: P.good) } }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(T(r.role.role)).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                        Text(T(r.shortCompany)).font(.headline).foregroundStyle(P.tint)
                    }
                    Wrap(spacing: 14) {
                        Label(r.dates, systemImage: "calendar"); Label(T(r.role.location), systemImage: "mappin.and.ellipse")
                    }.labelStyle(TopLabel()).font(.subheadline).foregroundStyle(P.sub)
                    if let m = r.role.proofMetric { Label(T(m), systemImage: "bolt.fill").labelStyle(TopLabel()).font(.headline).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(P.soft, in: .rect(cornerRadius: 18)).shine(18) }
                }.panel().padding(.horizontal, 16)
                ReadingMode()
                VStack(alignment: .leading, spacing: 12) {
                    H2("What I did", icon: "checklist").padding(.horizontal, 4)
                    ForEach(Array((full ? r.role.highlights : Array(r.role.highlights.prefix(2))).enumerated()), id: \.element) { n, h in
                        HStack(alignment: .top, spacing: 14) {
                            Text(verbatim: String(format: "%02d", n + 1)).font(.headline.monospacedDigit()).foregroundStyle(P.tint).accessibilityHidden(true)
                            Text(T(h))
                        }.panel(pad: 18).rise()
                    }
                }.padding(.horizontal, 16)
                if let b = r.role.recognitionBadge { Label(T(b), systemImage: "rosette").font(.headline).foregroundStyle(P.warm).panel(P.warm, pad: 18).padding(.horizontal, 16).rise() }
                VStack(alignment: .leading, spacing: 12) { H2("Built with", icon: "hammer.fill"); Tags(items: full ? r.role.technologies : Array(r.role.technologies.prefix(5)), open: true) }.padding(.horizontal, 20).rise()
            }.padding(.top, 4).padding(.bottom, 44).animation(.snappy, value: full)
        }.progressed().background { PageBack() }.navigationBarTitleDisplayMode(.inline)
            .userActivity("com.mohammedsufyan.portfolio.role") { $0.title = r.role.role; $0.isEligibleForSearch = true }
    }
}

/// Technology names. With `open`, or `pick`, a touch shows where each was used, as on the website.
struct Tags: View {
    let items: [String]; var open = false; var pick: ((String) -> Void)?
    private var act: ((String) -> Void)? { !Site.shared.on("enableSkillFilter") ? nil : pick ?? (open ? { SkillsScreen.start = [$0]; Router.shared.push(.skills) } : nil) }
    var body: some View {
        Wrap { ForEach(items, id: \.self) { i in
            if let act { Button { Feel.tick(); act(i) } label: { chip(i) }.buttonStyle(CardPress()).accessibilityHint(T("Shows where this was used")) } else { chip(i) }
        } }.frame(maxWidth: .infinity, alignment: .leading)
    }
    private func chip(_ i: String) -> some View { Text(verbatim: i).font(.subheadline).padding(.horizontal, 13).frame(minHeight: 38).background(P.raised.opacity(0.7), in: .capsule).overlay(Capsule().strokeBorder(P.tint.opacity(act == nil ? 0.12 : 0.3))) }
}

struct ExperienceScreen: View {
    @State private var all = false
    var body: some View {
        let site = Site.shared
        Screen("Experience", intro: "\(site.career.count) roles in \(site.careerLength), across the US, UK and India.", section: .experience) {
            CareerEras()
            if site.on("enableSkillFilter") { SavedViews(picked: Binding { [] } set: { SkillsScreen.start = $0; Router.shared.push(.skills) }) }
            ForEach(["cisco", "hcl", "tcs"], id: \.self) { k in
                let roles = site.career.filter { $0.key == k }
                if let f = roles.first {
                    VStack(alignment: .leading, spacing: 16) {
                        HStack(spacing: 14) {
                            IconTile(icon: "building.2.fill")
                            VStack(alignment: .leading, spacing: 2) { H2(f.shortCompany); Text(T(roles.count == 1 ? "1 role" : "\(roles.count) roles")).font(.subheadline).foregroundStyle(P.sub) }
                        }
                        VStack(spacing: 14) { ForEach(roles) { r in RoleCard(r: r) } }
                            .padding(.leading, 26).background(alignment: .leading) { TraceLine().frame(width: 3).padding(.leading, 5) }
                    }.padding(.horizontal, 20)
                }
            }
        }
    }
}
/// The line beside the roles fills as the page scrolls past, as on the website.
struct TraceLine: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        let still = calm, h = UIApplication.height * 0.62
        Capsule().fill(P.raised).overlay { Capsule().fill(LinearGradient(colors: [P.tint, P.mid], startPoint: .top, endPoint: .bottom)).visualEffect { c, p in
            c.scaleEffect(y: still ? 1 : min(1, max(0.001, (h - p.frame(in: .global).minY) / max(1, p.size.height))), anchor: .top)
        } }.accessibilityHidden(true)
    }
}
struct RoleCard: View {
    let r: CareerRole
    @State private var lit = false
    var body: some View {
        let h = UIApplication.height * 0.62
        Button { Router.shared.push(.role(r.id)) } label: {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top) { Text(T(r.role.role)).font(.headline); Spacer(minLength: 8); Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(P.sub).padding(.top, 4) }
                Text(r.dates + "\n" + T(r.role.location)).font(.subheadline).foregroundStyle(P.sub)
                if let m = r.role.proofMetric { Label(T(m), systemImage: "bolt.fill").labelStyle(TopLabel()).font(.subheadline.weight(.semibold)).foregroundStyle(P.ink) }
                if r.current { Badge(text: "Current role", color: P.good) }
            }.multilineTextAlignment(.leading).panel(pad: 16)
        }.buttonStyle(CardPress()).grows(to: .role(r.id))
            .overlay(alignment: .topLeading) { Circle().fill(lit ? P.tint : P.raised).frame(width: 17, height: 17).overlay(Circle().strokeBorder(P.bg, lineWidth: 3)).shadow(color: lit ? P.tint : .clear, radius: 6).scaleEffect(lit ? 1.15 : 0.9).offset(x: -28, y: 20).animation(.spring(bounce: 0.5), value: lit).accessibilityHidden(true) }
            .onGeometryChange(for: Bool.self) { $0.frame(in: .global).minY + 28 < h } action: { a, b in lit = b; if b && !a { Feel.tick() } }
            .rise()
    }
}

struct SkillsScreen: View {
    /// Skills chosen on the home screen.
    static var start: Set<String> = []
    @State private var picked: Set<String> = { let s = SkillsScreen.start; SkillsScreen.start = []; return s }()
    private var site: Site { .shared }
    /// The website's icon and color for each discipline.
    static func look(_ id: String) -> (String, Color) {
        switch id {
        case "ai-genai": ("sparkles", P.hue(0x7c3aed, 0xa78bfa)); case "python-scripting": ("terminal.fill", P.hue(0xa16207, 0xfacc15)); case "cloud-platforms": ("cloud.fill", P.hue(0x0369a1, 0x38bdf8))
        case "devops-containers": ("square.3.layers.3d", P.hue(0x1d4ed8, 0x60a5fa)); case "security-governance": ("lock.shield.fill", P.hue(0x047857, 0x34d399)); case "observability-telemetry": ("waveform.path.ecg", P.hue(0xbe185d, 0xf472b6))
        default: ("cpu.fill", P.tint)
        }
    }
    private static let quick = ["Python", "Databricks", "Kubernetes", "Zero Trust", "CI/CD", "AWS"]
    private func has(_ list: [String]) -> Bool { picked.allSatisfy { s in list.contains { Core.shared.call("skills", "doesTechTagMatchSkill", $0, [s]).bool || $0.localizedCaseInsensitiveContains(s) } } }
    var body: some View {
        Screen("Skills", intro: "Pick skills to see where they were used.", section: .skills) {
            if site.on("enableSkillFilter") {
                Chips(items: Self.quick, selected: picked.contains) { picked.formSymmetricDifference([$0]) }.padding(.horizontal, 16)
                SavedViews(picked: $picked)
                if !picked.isEmpty {
                    let extra = picked.subtracting(Self.quick).sorted()
                    if !extra.isEmpty { Chips(items: extra, selected: { _ in true }) { picked.remove($0) }.padding(.horizontal, 16) }
                    ShareFilter(picked: picked)
                    let roles = site.career.filter { has($0.role.technologies + $0.role.highlights) }, certs = site.certs.filter { has($0.skills + [$0.title, $0.issuer]) }
                    if roles.isEmpty && certs.isEmpty { Text(T("Nothing uses all of these together. Remove one.")).foregroundStyle(P.sub).padding(.horizontal, 20) } else {
                        Card("Used in") {
                            ForEach(roles) { r in Row(r.role.role, sub: T(r.shortCompany) + ", " + r.dates, icon: "briefcase") { Router.shared.push(.role(r.id)) } }
                            ForEach(certs) { c in Row(c.title, sub: T(c.issuer), icon: "checkmark.seal") { Router.shared.push(.cert(c.id)) } }
                        }
                    }
                }
            }
            H2("Technical disciplines", icon: "cpu.fill").padding(.horizontal, 20)
            ForEach(site.disciplines) { d in
                let (icon, color) = Self.look(d.id)
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .top, spacing: 14) {
                        IconTile(icon: icon, color: color)
                        VStack(alignment: .leading, spacing: 7) { Text(T(d.title)).font(.title3.bold()).accessibilityAddTraits(.isHeader); Badge(text: T(d.status).localizedCapitalized, color: color) }
                    }
                    Text(T(d.description)).font(.subheadline).foregroundStyle(P.sub)
                    Tags(items: d.technologies) { t in withAnimation(.snappy) { _ = picked.insert(t) } }
                    Meter(label: "Production maturity", value: "\(Int(d.level))%", part: d.level / 100, color: color)
                }.panel(color).padding(.horizontal, 16)
            }
        }.animation(.snappy, value: picked)
    }
}

struct CertsScreen: View {
    @State private var radar = UserDefaults.standard.bool(forKey: "radar")
    @State private var cat = "all"
    @State private var find = ""
    var body: some View {
        let site = Site.shared
        let cats = [("all", "All", site.certs.count), ("ai", "AI", site.certs.filter { $0.category == "ai" }.count), ("cloud", "Cloud", site.certs.filter { $0.category == "cloud" }.count), ("data", "Python", site.certs.filter { $0.category == "data" }.count)]
        let shown = site.certs.filter { (cat == "all" || $0.category == cat) && (find.isEmpty || ([$0.title, $0.issuer] + $0.skills).contains { $0.localizedCaseInsensitiveContains(find) }) }
        Screen("Certifications", section: .certs) {
            Picker(T("View"), selection: $radar.animation(.snappy)) { Text(T("List")).tag(false); Text(T("Cloud Radar")).tag(true) }.pickerStyle(.segmented).controlSize(.large).padding(.horizontal, 16)
            if radar { CloudRadar { find = $0; cat = "all"; withAnimation(.snappy) { radar = false } } } else {
            Chips(items: cats.map { "\(T($0.1)) \($0.2)" }, selected: { l in cats.first { "\(T($0.1)) \($0.2)" == l }?.0 == cat }) { l in cat = cats.first { "\(T($0.1)) \($0.2)" == l }?.0 ?? "all" }.padding(.horizontal, 16)
            if cat == "all" && find.isEmpty { FeaturedCerts() }
            if shown.isEmpty { ContentUnavailableView.search(text: find) } else {
                ForEach(site.raw.certificationCategories.array, id: \.id.string) { g in
                    let part = shown.filter { $0.category == g.id.string }
                    if !part.isEmpty { Card(g.name.string) { ForEach(part) { c in CertRow(c: c) } } }
                }
            }
            }
        }.searchable(text: $find, placement: .navigationBarDrawer(displayMode: .automatic), prompt: Text(T("Search certificates or skills")))
    }
}

struct CertScreen: View {
    let id: String
    @State private var copied = false
    @State private var tilt = CGSize.zero
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        if let c = Site.shared.certs.first(where: { $0.id == id }) {
            ScrollView {
                VStack(spacing: 24) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack { IssuerMark(issuer: c.issuer, size: 58); Spacer(); Image(systemName: "checkmark.seal.fill").font(.system(size: 34)).foregroundStyle(P.glow).symbolEffect(.bounce, options: .nonRepeating) }
                        Spacer(minLength: 40)
                        Text(T(c.title)).font(.title.bold())
                        Text(T(c.issuer)).foregroundStyle(Color(hex: 0xb4c0d0))
                        Text(niceMonth(c.issueDate)).font(.subheadline).foregroundStyle(Color(hex: 0xb4c0d0))
                    }.foregroundStyle(P.snow).padding(24).frame(maxWidth: .infinity, minHeight: 250, alignment: .leading)
                        .background(LinearGradient(colors: [P.night, Color(hex: Prefs.shared.amber ? 0x4a3408 : 0x0b3b4a)], startPoint: .topLeading, endPoint: .bottomTrailing), in: .rect(cornerRadius: 32))
                        .overlay(RoundedRectangle(cornerRadius: 32).stroke(P.glow.opacity(0.5))).environment(\.colorScheme, .dark).shine(32)
                        .rotation3DEffect(.degrees(calm ? 0 : Double(tilt.width / 14)), axis: (0, 1, 0)).rotation3DEffect(.degrees(calm ? 0 : Double(-tilt.height / 14)), axis: (1, 0, 0))
                        .gesture(DragGesture(minimumDistance: 12).onChanged { tilt = $0.translation }.onEnded { _ in withAnimation(.spring) { tilt = .zero } })
                        .padding(.horizontal, 16)
                    Card {
                        if let n = c.credentialId, !n.isEmpty { Row("Credential ID", value: n) }
                        if let e = c.expiryDate, !e.isEmpty { Row("Expires", value: niceMonth(e)) }
                    }
                    VStack(alignment: .leading, spacing: 12) { H2("Skills", icon: "cpu.fill"); Tags(items: c.skills, open: true) }.padding(.horizontal, 20)
                    VStack(spacing: 10) {
                        if let u = c.credentialUrl.flatMap(URL.init) { Link(destination: u) { Label(T("Check it with the issuer"), systemImage: "arrow.up.forward.square") }.buttonStyle(BigStyle()) }
                        if let n = c.credentialId, !n.isEmpty { BigButton(copied ? "Copied" : "Copy credential ID", soft: true) { UIPasteboard.general.string = n; copied = true; Feel.good() } }
                    }.padding(.horizontal, 16)
                }.padding(.vertical, 12)
            }.background { PageBack() }.navigationBarTitleDisplayMode(.inline)
        } else { Gone() }
    }
}
struct Gone: View { var body: some View { ContentUnavailableView(T("This item is no longer here"), systemImage: "questionmark.folder").background { PageBack() } } }

struct AwardsScreen: View {
    @State private var radar = UserDefaults.standard.bool(forKey: "radar")
    @State private var org = "All"
    @State private var find = ""
    private func short(_ a: Award) -> String { a.organization.contains("Cisco") ? "Cisco" : a.organization.contains("HCL") ? "HCLTech" : "TCS" }
    var body: some View {
        let a = Site.shared.awards
        Screen("Awards", intro: "\(a.count) awards, from Cisco, HCL and Tata Consultancy Services.", section: .awards) {
            Picker(T("View"), selection: $radar.animation(.snappy)) { Text(T("List")).tag(false); Text(T("Impact Radar")).tag(true) }.pickerStyle(.segmented).controlSize(.large).padding(.horizontal, 16)
            if radar { ImpactRadar { org = $0; withAnimation(.snappy) { radar = false } } } else {
            Chips(items: ["All", "Cisco", "HCLTech", "TCS"], selected: { $0 == org }) { org = $0 }.padding(.horizontal, 16)
            let shown = a.filter { w in (org == "All" || short(w) == org) && (find.isEmpty || [w.title, w.description, w.organization, w.category, T(w.title)].contains { $0.localizedCaseInsensitiveContains(find) }) }
            if org == "All" && find.isEmpty { Milestone() }
            if shown.isEmpty { ContentUnavailableView.search(text: find) }
            ForEach(["Cisco", "HCLTech", "TCS"], id: \.self) { o in
                let part = shown.filter { short($0) == o }
                if let f = part.first { VStack(alignment: .leading, spacing: 12) {
                    H2(f.organization, icon: "building.2.fill").padding(.horizontal, 4)
                    ForEach(part) { w in
                        Button { Router.shared.push(.award(w.id)) } label: {
                            HStack(spacing: 14) {
                                Medal(size: 46)
                                VStack(alignment: .leading, spacing: 3) { Text(T(w.title)).font(.headline); Text(niceMonth(w.date)).font(.subheadline).foregroundStyle(P.sub) }.multilineTextAlignment(.leading)
                                Spacer(minLength: 0); Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(P.sub).accessibilityHidden(true)
                            }.panel(P.warm, pad: 14)
                        }.buttonStyle(CardPress()).grows(to: .award(w.id)).rise()
                    }
                }.padding(.horizontal, 16) }
            }
            }
        }.searchable(text: $find, placement: .navigationBarDrawer(displayMode: .automatic), prompt: Text(T("Search awards")))
    }
}
/// A medal on the app's hexagon.
struct Medal: View {
    var size: CGFloat
    var body: some View {
        ZStack { HexOutline().fill(P.warm.opacity(0.14)); HexOutline().stroke(P.warm, style: .init(lineWidth: size * 0.055, lineJoin: .round)); Image(systemName: "trophy.fill").font(.system(size: size * 0.36, weight: .semibold)).foregroundStyle(P.warm) }.frame(width: size, height: size * 1.16).accessibilityHidden(true)
    }
}
struct AwardScreen: View {
    let id: String
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        if let a = Site.shared.awards.first(where: { $0.id == id }) {
            ScrollView {
                VStack(spacing: 22) {
                    ZStack {
                        if !calm { Rays().rotationEffect(.degrees(shown ? 360 : 0)).animation(.linear(duration: 60).repeatForever(autoreverses: false), value: shown) }
                        Medal(size: 160).scaleEffect(shown || calm ? 1 : 0.4).rotation3DEffect(.degrees(shown || calm ? 0 : -220), axis: (0, 1, 0)).animation(.spring(duration: 1.1, bounce: 0.35), value: shown)
                    }.frame(height: 250)
                    Text(T(a.title)).font(.title.bold()).multilineTextAlignment(.center)
                    Wrap { Badge(text: T(a.organization), color: P.tint); Badge(text: niceMonth(a.date), color: P.warm) }.fixedSize(horizontal: false, vertical: true)
                    Text(T(a.description)).panel()
                }.padding(20)
            }.progressed().background { PageBack() }.navigationBarTitleDisplayMode(.inline).onAppear { if !shown { shown = true; Feel.good() } }
        } else { Gone() }
    }
    private struct Rays: View {
        var body: some View {
            Canvas { c, z in
                let m = CGPoint(x: z.width / 2, y: z.height / 2), r = z.width / 2
                for i in 0..<14 { let a = Double(i) / 14 * 2 * .pi; var p = Path(); p.move(to: m); p.addLine(to: .init(x: m.x + cos(a - 0.09) * r, y: m.y + sin(a - 0.09) * r)); p.addLine(to: .init(x: m.x + cos(a + 0.09) * r, y: m.y + sin(a + 0.09) * r)); p.closeSubpath()
                    c.fill(p, with: .radialGradient(Gradient(colors: [P.warm.opacity(0.35), .clear]), center: m, startRadius: 40, endRadius: r)) }
            }.frame(width: 330, height: 330).accessibilityHidden(true)
        }
    }
}

struct RecsScreen: View {
    @State private var open: Set<String> = []
    @State private var kind = "All"
    private static let kinds = [("All", "all"), ("Featured", "featured"), ("Direct Managers", "manager"), ("Peers & Leads", "peer"), ("Direct Reports", "direct_report")]
    private func fits(_ p: Rec, _ k: String) -> Bool { k == "all" || (k == "featured" ? p.featured ?? false : p.relationshipType == k) }
    var body: some View {
        let r = Site.shared.recs.sorted { ($0.featured ?? false) && !($1.featured ?? false) }
        let chips = Self.kinds.map { k in (k.0, k.1, "\(T(k.0)) \(r.filter { fits($0, k.1) }.count)") }
        let shown = r.filter { fits($0, Self.kinds.first { $0.0 == kind }?.1 ?? "all") }
        Screen("Recommendations", intro: "\(r.count) people have recommended Mohammed on LinkedIn.", section: .recs) {
            Chips(items: chips.map(\.2), selected: { l in chips.first { $0.2 == l }?.0 == kind }) { l in kind = chips.first { $0.2 == l }?.0 ?? "All" }.padding(.horizontal, 16)
            LazyVStack(alignment: .leading, spacing: 16) {
                ForEach(shown) { p in
                    VStack(alignment: .leading, spacing: 14) {
                        HStack { Image(systemName: "quote.opening").font(.title.bold()).foregroundStyle(P.tint).accessibilityHidden(true); Spacer(); if p.featured ?? false { Badge(text: "Featured", color: P.warm) } }
                        Text(T(p.quote)).font(.system(.title3, design: .serif)).lineLimit(open.contains(p.id) ? nil : 5)
                        if p.quote.count > 220 { Button(T(open.contains(p.id) ? "Show less" : "Read it all")) { withAnimation(.snappy) { open.formSymmetricDifference([p.id]) } }.font(.subheadline.weight(.semibold)).frame(minHeight: 44) }
                        HStack(spacing: 12) {
                            Initials(name: p.author)
                            VStack(alignment: .leading, spacing: 1) { Text(verbatim: p.author).font(.headline); Text(T(p.role)).font(.footnote).foregroundStyle(P.sub); Text(T(p.relationship) + ", " + niceMonth(p.date)).font(.footnote).foregroundStyle(P.sub) }
                        }.accessibilityElement(children: .combine)
                    }.panel().rise()
                }
            }.padding(.horizontal, 16)
            if let u = URL(string: Site.shared.person.linkedin.string) { Link(T("Read them on LinkedIn"), destination: u).buttonStyle(SoftStyle()).padding(.horizontal, 16) }
        }
    }
}
struct Initials: View {
    let name: String; var size: CGFloat = 46
    var body: some View {
        Text(verbatim: name.split(separator: " ").prefix(2).compactMap { $0.first.map(String.init) }.joined().uppercased()).font(.system(size: size * 0.36, weight: .bold)).foregroundStyle(P.tint).frame(width: size, height: size).background(P.soft, in: .circle).accessibilityHidden(true)
    }
}

struct EducationScreen: View {
    private static let focus = [("Security Data Platforms", "lock.shield.fill"), ("Multi-Cloud & Zero Trust", "cloud.fill"), ("Resilient Services", "arrow.triangle.2.circlepath"), ("Applied AI / Agents", "sparkles"), ("DevOps & Observability", "waveform.path.ecg")]
    @State private var ring = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        let ph = Site.shared.person.philosophy
        Screen("Education", section: .education) {
            VStack(alignment: .leading, spacing: 16) {
                Image(systemName: "quote.opening").font(.system(size: 40, weight: .bold)).foregroundStyle(P.tint).accessibilityHidden(true)
                Text(T(ph.poem.string.replacingOccurrences(of: "\n", with: " "))).font(.system(.title, design: .serif).weight(.medium)).lineSpacing(5)
                Text(Lang.shared.current.ownerName).font(.headline).foregroundStyle(P.sub)
            }.panel(pad: 24).shine().padding(.horizontal, 16)
            VStack(alignment: .leading, spacing: 14) {
                Text(T(ph.quote1.string)).font(.title3.weight(.semibold)).foregroundStyle(P.tint)
                if ReadingMode.deep { Text(T(ph.body.string)) }
            }.padding(.horizontal, 20)
            H2("Core focus", icon: "scope").padding(.horizontal, 20)
            VStack(spacing: 10) { ForEach(Array(Self.focus.enumerated()), id: \.offset) { n, f in
                HStack(spacing: 14) { IconTile(icon: f.1, size: 42); Text(T(f.0)).font(.headline); Spacer(minLength: 0); Text(verbatim: String(format: "%02d", n + 1)).font(.subheadline.monospacedDigit().weight(.semibold)).foregroundStyle(P.sub).accessibilityHidden(true) }.panel(pad: 12).rise()
            } }.padding(.horizontal, 16)
            H2("Education", icon: "graduationcap.fill").padding(.horizontal, 20)
            ZStack {
                Circle().stroke(P.raised, lineWidth: 16); Circle().trim(from: 0, to: calm ? 0.95 : ring).stroke(AngularGradient(colors: [P.mid, P.tint], center: .center), style: .init(lineWidth: 16, lineCap: .round)).rotationEffect(.degrees(-90))
                VStack(spacing: 0) { CountUp("9.5").font(.system(size: 60, weight: .bold)).fontWidth(.expanded).foregroundStyle(P.tint); Text(verbatim: "/10").font(.title3.bold()).foregroundStyle(P.sub) }
            }.frame(width: 200, height: 200).frame(maxWidth: .infinity).accessibilityElement(children: .ignore).accessibilityLabel("9.5 / 10").onSeen { withAnimation(.easeOut(duration: 1.3)) { ring = 0.95 } }
            ForEach(Site.shared.schools, id: \.self) { s in
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .top, spacing: 14) { IconTile(icon: "graduationcap.fill"); VStack(alignment: .leading, spacing: 3) { Text(T(s.degree)).font(.headline); Text(T(s.field)); Text(T(s.institution)).foregroundStyle(P.sub) } }
                    Wrap(spacing: 12) { Label(plainDates(s.period), systemImage: "calendar"); Label(T(s.location), systemImage: "mappin.and.ellipse") }.labelStyle(TopLabel()).font(.subheadline).foregroundStyle(P.sub)
                    Badge(text: T(s.grade.localizedCapitalized.replacingOccurrences(of: "Cgpa", with: "CGPA")), color: P.good)
                    Text(T(s.details)).font(.subheadline)
                }.panel().padding(.horizontal, 16)
            }
        }
    }
}

struct NewsScreen: View {
    var body: some View {
        Screen("Announcements", spacing: 16) {
            ForEach(Site.shared.news) { n in
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 10) {
                        IconTile(icon: "megaphone.fill", size: 40)
                        Text(niceMonth(n.date)).font(.subheadline.weight(.semibold)).foregroundStyle(P.tint); Spacer(minLength: 0)
                        if let b = n.badge, !b.isEmpty { Badge(text: b, color: P.warm) }
                    }
                    Text(T(n.title)).font(.title3.bold())
                    Text(T(n.summary)).foregroundStyle(P.sub)
                    if let u = n.linkUrl.flatMap(URL.init), u.scheme == "https" { Link(T("Open link"), destination: u).frame(minHeight: 44) }
                }.panel().padding(.horizontal, 16)
            }
        }
    }
}
