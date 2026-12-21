import SwiftUI

struct HomeScreen: View {
    @State private var site = Site.shared
    @AppStorage("festiveDismissed") private var dismissed = ""
    @State private var settle = 0.0
    @State private var copied = false
    private static let skills: [(String, String?)] = [("Zero Trust Architecture", "Zero Trust"), ("Databricks Lakehouse", "Databricks"), ("AWS · Azure · GCP", "AWS"), ("Kubernetes (EKS/AKS/GKE)", "Kubernetes"), ("Python & PySpark", "Python"), ("CI/CD & DevSecOps", "CI/CD"), ("US · UK · India Delivery", nil)]

    var body: some View {
        let fest = site.festival, token = fest.id.string + ":" + String(Calendar.current.component(.year, from: .now))
        ScrollView {
            VStack(spacing: 24) {
                if fest.exists, fest.banner.bool, dismissed != token { Greeting(fest: fest) { withAnimation { dismissed = token } } }
                Portrait().frame(width: 196, height: 196).arrive(0)
                VStack(spacing: 10) {
                    Text(Self.greeting).font(.largeTitle.weight(.heavy)).fontWidth(.expanded).minimumScaleFactor(0.6).lineLimit(3).accessibilityAddTraits(.isHeader)
                    Text(T("Software Engineer at Cisco, building security data platforms. San Jose, California.")).foregroundStyle(P.sub)
                    if let s = site.settings.availabilityText.text { Label(T(s), systemImage: "circle.fill").font(.subheadline).foregroundStyle(P.good).imageScale(.small) }
                }.multilineTextAlignment(.center).padding(.horizontal, 20).arrive(1)
                SiteNotice()
                VStack(spacing: 10) {
                    Pair {
                        if site.on("enableBooking") { BigButton("Book a call", icon: "calendar") { Router.shared.push(.booking) } }
                        if site.on("enableResumeStudio") { BigButton("Open CV", icon: "doc.text", soft: site.on("enableBooking")) { Router.shared.push(.cv) } }
                    }
                    if site.on("enableRoleFit") { BigButton("Does he fit your role?", icon: "sparkles", soft: true) { Router.shared.push(.roleFit) }.shine(30) }
                }.padding(.horizontal, 16).arrive(2)
                actions.arrive(3)
                ReadingMode(caption: true).arrive(4)
                stats
                Marquee(items: Self.skills) { k in SkillsScreen.start = k.map { [$0] } ?? []; Router.shared.push(k == nil ? .experience : .skills) }.rise()
                tour.rise()
                if site.on("enableAnnouncements") {
                    Card("Latest") {
                        ForEach(site.news.prefix(2)) { n in Row(n.title, sub: niceMonth(n.date)) { Router.shared.push(.news) } }
                        Row("All announcements", value: site.on("showAnnouncementsBadge") && !site.news.isEmpty ? "\(site.news.count)" : nil) { Router.shared.push(.news) }
                    }.rise()
                }
            }.frame(maxWidth: .infinity).padding(.top, 12).padding(.bottom, 44)
        }.progressed().onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { Arrive.over = true } }
        .safeAreaInset(edge: .top, spacing: 0) { header }
        .onScrollGeometryChange(for: Double.self) { g in min(1, max(0, ((g.contentOffset.y + g.contentInsets.top) / (max(1, g.containerSize.height) * 0.5) * 50).rounded() / 50)) } action: { _, v in settle = v }
        .background { PageBack(settle: settle) }
        .toolbar(.hidden, for: .navigationBar)
    }

    /// The website's greeting, with the name in the accent color.
    private static var greeting: AttributedString {
        let name = Lang.shared.current.ownerName
        var a = AttributedString(Core.shared.message(Lang.shared.id, "hero.greeting"))
        if let r = a.range(of: name) { a[r].foregroundColor = P.tint }
        return a
    }
    private var header: some View {
        HStack(spacing: 8) {
            BrandMark(size: 40, amber: Prefs.shared.amber)
            Spacer()
            FestiveToggle()
            Button(T("Settings"), systemImage: "slider.horizontal.3") { Router.shared.push(.settings) }
                .labelStyle(IconBox(size: 44)).font(.system(size: 17, weight: .medium)).glassEffect(.regular.interactive(), in: .circle)
        }
        .padding(.horizontal, 16).padding(.vertical, 6)
        .background { Rectangle().fill(.ultraThinMaterial).overlay(P.bg.opacity(0.8)).overlay(alignment: .bottom) { P.line.frame(height: 1) }.ignoresSafeArea(edges: .top) }
    }
    private var actions: some View {
        HStack(spacing: 14) {
            ShareLink(item: URL(string: API.site + "/")!) { Image(systemName: "square.and.arrow.up").modifier(Dot()) }.accessibilityLabel(T("Share profile"))
            Button { UIPasteboard.general.string = site.person.email.string; copied = true; Feel.good() } label: { Image(systemName: copied ? "checkmark" : "envelope").contentTransition(.symbolEffect(.replace)).modifier(Dot()) }.accessibilityLabel(T(copied ? "Copied" : "Copy email address"))
                .task(id: copied) { if copied { try? await Task.sleep(for: .seconds(2)); copied = false } }
            if site.on("enableDigitalCard") { Button { Router.shared.push(.share) } label: { Image(systemName: "qrcode").modifier(Dot()) }.accessibilityLabel(T("Digital Business Card & QR")) }
            if site.on("enableContactForm") { Button { Router.shared.push(.message) } label: { Image(systemName: "at").modifier(Dot()) }.accessibilityLabel(T("Contact")) }
        }.buttonStyle(.plain).foregroundStyle(P.ink)
    }
    private struct Dot: ViewModifier { func body(content: Content) -> some View { content.font(.system(size: 18, weight: .medium)).frame(width: 50, height: 50).background(P.card, in: .circle).overlay(Circle().strokeBorder(P.line)).contentShape(.circle) } }

    private var stats: some View {
        Grid(horizontalSpacing: 12, verticalSpacing: 12) {
            let s = site.raw.stats.array
            ForEach(0..<(s.count + 1) / 2, id: \.self) { r in
                GridRow { ForEach(Array(s[(r * 2)..<min(s.count, r * 2 + 2)].enumerated()), id: \.offset) { n, x in
                    VStack(alignment: .leading, spacing: 4) {
                        IconTile(icon: ["calendar.badge.clock", "checkmark.seal.fill", "trophy.fill", "graduationcap.fill"][(r * 2 + n) % 4], size: 38).padding(.bottom, 4)
                        HStack(alignment: .firstTextBaseline, spacing: 2) { CountUp(x.value.string).font(.title.weight(.heavy)).fontWidth(.expanded).monospacedDigit(); if let f = x.fraction.text { Text(verbatim: f).font(.headline).foregroundStyle(P.sub) } }.environment(\.layoutDirection, .leftToRight)
                        Text(Self.calm(x.label.string)).font(.subheadline.weight(.semibold)).foregroundStyle(P.tint)
                        if let s = x.sublabel.text { Text(T(s)).font(.footnote).foregroundStyle(P.sub) }
                        Spacer(minLength: 0)
                    }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).panel(pad: 16).accessibilityElement(children: .combine).rise()
                } }
            }
        }.padding(.horizontal, 16)
    }
    /// The website sets these labels in capitals; here they read as a sentence.
    private static func calm(_ s: String) -> String { Lang.shared.id.hasPrefix("en") ? s.prefix(1) + s.dropFirst().lowercased().replacingOccurrences(of: "cgpa", with: "CGPA") : T(s) }

    /// The way into the work, for people who only scroll.
    private var tour: some View {
        VStack(alignment: .leading, spacing: 12) {
            H2("Explore the work", icon: "safari.fill").padding(.horizontal, 20)
            ScrollView(.horizontal) {
                HStack(spacing: 12) { ForEach(Sections.all, id: \.route) { x in
                    Button { Router.shared.push(x.route) } label: {
                        VStack(alignment: .leading, spacing: 8) { IconTile(icon: x.icon); Spacer(minLength: 2); Text(T(x.title)).font(.headline).lineLimit(2); Text(T(x.line)).font(.footnote).foregroundStyle(P.sub) }
                            .multilineTextAlignment(.leading).frame(minHeight: 124, alignment: .topLeading).panel(pad: 16).frame(width: 172)
                    }.buttonStyle(CardPress()).accessibilityElement(children: .ignore).accessibilityAddTraits(.isButton).accessibilityLabel(T(x.title) + ", " + T(x.line)).modifier(Carousel())
                } }.scrollTargetLayout()
            }.scrollIndicators(.hidden).scrollTargetBehavior(.viewAligned).contentMargins(.horizontal, 16).scrollClipDisabled()
        }
    }
}

/// The website's portrait: orbiting rings, a gold welcome, then the photo.
struct Portrait: View {
    @State private var live = Portrait.greeted
    @State private var tilt = CGSize.zero
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.scenePhase) private var phase
    private static var greeted = false
    private static let gold: [UInt32] = [0xfbbf24, 0xf59e0b, 0xfcd34d, 0xfde68a, 0x67e8f9, 0x38bdf8]
    var body: some View {
        let shown = live || calm
        ZStack {
            Circle().fill(RadialGradient(colors: [P.glow.opacity(0.32), .clear], center: .center, startRadius: 30, endRadius: 120)).scaleEffect(1.2)
            TimelineView(.animation(minimumInterval: 1 / 30, paused: calm || phase != .active)) { t in
                let a = calm ? 0 : t.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1260)
                ZStack {
                    Circle().strokeBorder(P.glow.opacity(0.55), style: .init(lineWidth: 1.2, dash: [5, 5]))
                        .overlay(alignment: .top) { Circle().fill(P.glow).frame(width: 9, height: 9).shadow(color: P.glow, radius: 5).offset(y: -4) }
                        .overlay(alignment: .bottom) { Circle().fill(P.mid).frame(width: 7, height: 7).offset(y: 3) }
                        .rotationEffect(.degrees(a * (shown ? 360 / 42 : 30)))
                    Circle().trim(from: 0, to: 0.4).stroke(P.tint, lineWidth: 1.5).background(Circle().stroke(P.line)).padding(10).rotationEffect(.degrees(-a * (shown ? 12 : 40)))
                }
            }
            ZStack {
                Circle().fill(RadialGradient(colors: [Color(hex: 0x14233b), Color(hex: 0x0a101e), Color(hex: 0x06080d)], center: .init(x: 0.5, y: 0.32), startRadius: 0, endRadius: 110))
                if shown {
                    Image("Portrait").resizable().scaledToFit().shadow(color: .black.opacity(0.5), radius: 10, y: 8).transition(.scale(scale: 0.88).combined(with: .opacity))
                } else {
                    sparks
                    Text(T("Welcome")).font(.title2.weight(.bold)).foregroundStyle(LinearGradient(colors: [Color(hex: 0xfde68a), Color(hex: 0xf59e0b)], startPoint: .top, endPoint: .bottom)).minimumScaleFactor(0.5).lineLimit(1).padding(20).transition(.opacity)
                }
            }.clipShape(.circle).overlay(Circle().strokeBorder(P.glow.opacity(0.4))).padding(18).shadow(color: Color(hex: 0x0891b2, 0.3), radius: 22)
                .rotation3DEffect(.degrees(shown ? 0 : -18), axis: (0, 1, 0))
        }
        .rotation3DEffect(.degrees(Double(tilt.width) / 14), axis: (0, 1, 0)).rotation3DEffect(.degrees(-Double(tilt.height) / 14), axis: (1, 0, 0))
        .simultaneousGesture(DragGesture(minimumDistance: 12).onChanged { v in if !calm { tilt = CGSize(width: max(-110, min(110, v.translation.width)), height: max(-110, min(110, v.translation.height))) } }.onEnded { _ in withAnimation(.spring(duration: 0.6, bounce: 0.4)) { tilt = .zero } })
        .accessibilityElement().accessibilityLabel(T("Portrait of Mohammed Sufyan")).accessibilityAddTraits(.isImage)
        .task { if !live { try? await Task.sleep(for: .seconds(calm ? 0 : 1.5)); Self.greeted = true; withAnimation(.spring(duration: 0.9, bounce: 0.25)) { live = true } } }
    }
    private var sparks: some View {
        TimelineView(.animation) { t in
            Canvas { c, s in
                let now = t.date.timeIntervalSinceReferenceDate
                for i in 0..<34 {
                    let u = (now / 0.95 + Double(Art.rnd(i))).truncatingRemainder(dividingBy: 1), a = Double(i) / 34 * .pi * 2 + Double(Art.rnd(i + 90)) * 0.4, d = (1 - pow(1 - u, 3)) * Double(s.width) * (0.28 + Double(Art.rnd(i + 40)) * 0.26), z = CGFloat(3 + Double(Art.rnd(i + 70)) * 6) * CGFloat(sin(u * .pi))
                    let p = CGPoint(x: s.width / 2 + CGFloat(cos(a) * d), y: s.height / 2 + CGFloat(sin(a) * d + u * 8))
                    let star = Art.poly((0..<8).map { k in let q = k % 2 == 0 ? z : z * 0.28, b = Double(k) * .pi / 4; return CGPoint(x: p.x + CGFloat(sin(b)) * q, y: p.y - CGFloat(cos(b)) * q) })
                    c.fill(star, with: .color(Color(hex: Self.gold[i % 6], 1 - u * 0.7)))
                }
            }
        }
    }
}

func niceMonth(_ s: String) -> String { // "OCTOBER 2026" → "October 2026"
    Lang.shared.id.hasPrefix("en") ? s.localizedCapitalized : T(s.localizedCapitalized)
}

/// Maintenance or incident notice set by the owner.
struct SiteNotice: View {
    var body: some View {
        let s = Site.shared.settings
        if s.incidentMode.bool || s.maintenanceMode.bool {
            Label(T(s.incidentMode.bool ? s.incidentMessage.string : s.maintenanceMessage.string), systemImage: "exclamationmark.triangle.fill").font(.subheadline)
                .foregroundStyle(Color(hex: 0xfff3d1)).frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Color(hex: 0x4a2f05), in: .rect(cornerRadius: 22)).padding(.horizontal, 16)
        }
    }
}
