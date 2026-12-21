import SwiftUI

/// The website's three saved views: skill sets hiring teams ask for most.
struct SavedViews: View {
    @Binding var picked: Set<String>
    var body: some View {
        let all = Site.shared.raw.skillPresets.array
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Saved views")).font(.headline).accessibilityAddTraits(.isHeader)
            Chips(items: all.map(\.label.string), selected: { l in Set(Self.skills(l)) == picked }) { l in
                let s = Set(Self.skills(l)); withAnimation(.snappy) { picked = picked == s ? [] : s }
            }
        }.padding(.horizontal, 16)
    }
    static func skills(_ label: String) -> [String] { Site.shared.raw.skillPresets.array.first { $0.label.string == label }?.skills.strings ?? [] }
}

/// The website's choice between a quick brief and every detail. It applies to the whole app.
struct ReadingMode: View {
    var caption = false
    static var deep: Bool { !Site.shared.on("enableReadingModes") || Prefs.shared.deep }
    var body: some View {
        if Site.shared.on("enableReadingModes") {
            VStack(spacing: 8) {
                Picker(T("Reading mode"), selection: Binding { Prefs.shared.deep } set: { Prefs.shared.deep = $0 }) { Text(T("30-second brief")).tag(false); Text(T("Full technical")).tag(true) }.pickerStyle(.segmented).controlSize(.large)
                if caption { Text(T(Prefs.shared.deep ? "Complete architecture, role timeline & full 20-credential vault" : "Showing top impact bullets, proof metrics & pinned credentials")).font(.footnote).foregroundStyle(P.sub).multilineTextAlignment(.center) }
            }.padding(.horizontal, 16)
        }
    }
}

/// A link that opens the website, or this app, with the same skills picked.
struct ShareFilter: View {
    let picked: Set<String>
    /// The script engine has no URL type, so the website's rules clean the skills and the link is put together here.
    static func link(_ picked: Set<String>) -> URL? {
        var u = URLComponents(string: API.site + "/")
        u?.queryItems = Core.shared.call("share", "parseSharedSkills", picked.sorted()).strings.map { URLQueryItem(name: "skill", value: $0) }
        return u?.url
    }
    var body: some View {
        if let u = Self.link(picked) {
            ShareLink(item: u) { Label(T("Share this filter"), systemImage: "square.and.arrow.up") }.buttonStyle(SoftStyle()).padding(.horizontal, 16)
                .onChange(of: picked, initial: true) { _, p in Visits.shared.picked(p) }
        }
    }
}

/// Three employers drawn to the length of time spent at each.
struct CareerEras: View {
    private struct Era: Identifiable { let id, name, period, focus, places, summary: String }
    private static let eras = [
        Era(id: "tcs", name: "Tata Consultancy Services", period: "2013 — 2019", focus: "Enterprise Automation & Web Engineering", places: "Bengaluru, India · Greater London, UK", summary: "5 Enterprise Delivery Roles · Client Operations & Consulting"),
        Era(id: "hcl", name: "HCL America Inc./HCLTech", period: "2019 — 2026", focus: "Multi-Cloud Security & DevSecOps Architecture", places: "Bengaluru, India · San Francisco Bay Area, US", summary: "4 Technical Leadership Roles · Cisco Systems Inc. Cloud Security Account"),
        Era(id: "cisco", name: "Cisco Systems Inc.", period: "2026 — Present", focus: "STO CTO Ops · Security & AI Data Platforms", places: "San Jose, California, US · Hybrid", summary: "Software Engineer · STO CTO Operations · Project Atlas")]
    @State private var on = "cisco"
    private func months(_ k: String) -> Int { Site.shared.career.filter { $0.key == k }.reduce(0) { $0 + $1.months } }
    private func color(_ k: String) -> Color { k == "cisco" ? P.tint : k == "hcl" ? P.mid : P.sub }
    var body: some View {
        let e = Self.eras.first { $0.id == on }!
        VStack(alignment: .leading, spacing: 16) {
            GeometryReader { g in
                let total = Double(max(1, Self.eras.reduce(0) { $0 + months($1.id) })), w = g.size.width - 12, least = 44.0, long = Double(w) - least
                HStack(spacing: 6) {
                    ForEach(Self.eras) { x in
                        Button { Feel.tick(); withAnimation(.snappy) { on = x.id } } label: {
                            RoundedRectangle(cornerRadius: 12).fill(color(x.id).opacity(on == x.id ? 1 : 0.4)).frame(width: x.id == "cisco" ? least : long * Double(months(x.id)) / max(1, total - Double(months("cisco"))), height: 56)
                        }.buttonStyle(PressStyle()).accessibilityLabel(T(x.name) + ", " + plainDates(x.period)).accessibilityAddTraits(on == x.id ? .isSelected : [])
                    }
                }
            }.frame(height: 56)
            VStack(alignment: .leading, spacing: 4) {
                Text(T(e.name)).font(.title3.bold())
                Text(plainDates(e.period) + ", " + T(e.places)).font(.subheadline).foregroundStyle(P.sub)
                Text(T(e.focus)).font(.subheadline.weight(.semibold)).foregroundStyle(P.tint).padding(.top, 4)
                Text(T(e.summary)).font(.subheadline)
            }.id(on).transition(.opacity)
        }.padding(20).background(P.card, in: .rect(cornerRadius: 26)).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(P.line)).padding(.horizontal, 16)
    }
}

/// The three credentials the website puts first.
struct FeaturedCerts: View {
    private static let ids = ["cert-aws-devops-pro", "cert-ms-devops-expert", "cert-db-ai-agent"]
    var body: some View {
        let c = Self.ids.compactMap { id in Site.shared.certs.first { $0.id == id } }
        if !c.isEmpty { VStack(alignment: .leading, spacing: 12) {
            H2("Featured credentials", icon: "star.fill").padding(.horizontal, 20)
            ScrollView(.horizontal) {
                HStack(spacing: 14) { ForEach(c) { x in
                    Button { Router.shared.push(.cert(x.id)) } label: {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack { IssuerMark(issuer: x.issuer, size: 54); Spacer(); Image(systemName: "checkmark.seal.fill").font(.title2).foregroundStyle(P.tint) }
                            Spacer(minLength: 8)
                            Text(T(x.title)).font(.title3.bold()); Text(T(x.issuer)).font(.subheadline).foregroundStyle(P.sub); Text(niceMonth(x.issueDate)).font(.footnote.weight(.semibold)).foregroundStyle(P.tint)
                        }.multilineTextAlignment(.leading).frame(minHeight: 170, alignment: .leading).panel().frame(width: 280)
                    }.buttonStyle(CardPress()).accessibilityLabel(T(x.title) + ", " + T(x.issuer)).modifier(Carousel())
                } }.scrollTargetLayout()
            }.scrollIndicators(.hidden).scrollTargetBehavior(.viewAligned).contentMargins(.horizontal, 16).scrollClipDisabled()
        } }
    }
}

/// Side cards turn slightly away from the one in front.
struct Carousel: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var calm
    func body(content: Content) -> some View {
        let still = calm
        content.scrollTransition(.interactive, axis: .horizontal) { v, p in v.scaleEffect(still ? 1 : 1 - abs(p.value) * 0.08).rotation3DEffect(.degrees(still ? 0 : p.value * -16), axis: (0, 1, 0), perspective: 0.6).opacity(1 - abs(p.value) * 0.25) }
    }
}
struct CertRow: View {
    let c: Cert
    var body: some View {
        Button { Router.shared.push(.cert(c.id)) } label: {
            HStack(spacing: 14) {
                IssuerMark(issuer: c.issuer, size: 42)
                VStack(alignment: .leading, spacing: 2) { Text(T(c.title)).font(.body.weight(.medium)); Text(T(c.issuer) + ", " + niceMonth(c.issueDate)).font(.subheadline).foregroundStyle(P.sub) }.multilineTextAlignment(.leading)
                Spacer(minLength: 0); Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(P.sub).accessibilityHidden(true)
            }.padding(.horizontal, 14).padding(.vertical, 12)
        }.buttonStyle(PressStyle())
    }
}

struct Milestone: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(T("Featured Milestone · Oct 2026"), systemImage: "flag.checkered").font(.subheadline.weight(.semibold)).foregroundStyle(P.tint)
            Text(T("Cisco Systems Inc. STO Data Platform Launch")).font(.title3.bold())
            Text(T("Awarded Cisco Play to Win Connected Recognition for shipping the security data platform at the core of Project Atlas — unifying shared services and governed data so STO teams can build, automate, and innovate with confidence."))
        }.padding(20).frame(maxWidth: .infinity, alignment: .leading).background(LinearGradient(colors: [P.soft, P.card], startPoint: .topLeading, endPoint: .bottomTrailing), in: .rect(cornerRadius: 26)).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(P.tint.opacity(0.5))).shine().padding(.horizontal, 16)
    }
}

/// When a reply is likely, in the owner's own time zone.
struct ReplyTimes: View {
    var body: some View {
        Card {
            TimelineView(.everyMinute) { t in
                var f = Date.FormatStyle(date: .omitted, time: .shortened, locale: Lang.shared.locale); let _ = f.timeZone = TimeZone(identifier: "America/Los_Angeles")!
                Row("San Jose, California", icon: "clock", value: t.date.formatted(f))
            }
            Row("Typical reply", sub: "Within 24–48 hours on Pacific time — sooner for OTP-verified inquiries.", icon: "envelope.open")
        }
    }
}
