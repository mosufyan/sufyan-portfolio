import SwiftUI

struct WorkScreen: View {
    @Environment(\.dynamicTypeSize) private var type
    @State private var site = Site.shared
    var body: some View {
        Screen("Work") {
            if !site.openCases.isEmpty {
                ScrollView(.horizontal) {
                    HStack(spacing: 12) { ForEach(site.openCases) { c in CaseCard(c: c).modifier(Carousel()) } }.scrollTargetLayout()
                }.scrollIndicators(.hidden).scrollTargetBehavior(.viewAligned).contentMargins(.horizontal, 16)
            }
            let all = Sections.all
            LazyVGrid(columns: type.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                ForEach(Array(all.enumerated()), id: \.element.route) { n, x in
                    Button { go(x.route) } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack { IconTile(icon: x.icon); Spacer(); Text(verbatim: String(format: "%02d", n + 1)).font(.footnote.monospacedDigit().weight(.semibold)).foregroundStyle(P.sub) }
                            Spacer(minLength: 4)
                            Text(T(x.title)).font(.headline).lineLimit(T(x.title).contains(" ") ? 2 : 1).minimumScaleFactor(0.7); Text(T(x.line)).font(.subheadline).foregroundStyle(P.sub)
                        }.multilineTextAlignment(.leading).frame(maxHeight: .infinity, alignment: .topLeading).panel(pad: 16)
                    }.buttonStyle(CardPress()).accessibilityElement(children: .ignore).accessibilityAddTraits(.isButton).accessibilityLabel(T(x.title) + ", " + T(x.line)).rise()
                }
            }.padding(.horizontal, 16)
        }
    }
    private func go(_ r: Route) { Router.shared.push(r) }
}

struct CaseCard: View {
    let c: CaseStudy
    var body: some View {
        Button { Router.shared.push(.caseStudy(c.id)) } label: {
            VStack(alignment: .leading, spacing: 8) {
                HStack { IconTile(icon: "point.3.connected.trianglepath.dotted"); Spacer(); Image(systemName: "arrow.up.forward").font(.headline).foregroundStyle(P.tint) }
                Text(T(c.title)).font(.title2.bold())
                Text(T(c.employer) + ", " + plainDates(c.period)).font(.footnote).foregroundStyle(P.sub)
                Text(T(c.problem)).font(.subheadline).lineLimit(4)
                Spacer(minLength: 4)
                ForEach(Array(c.stages.enumerated()), id: \.offset) { i, s in
                    HStack(spacing: 10) {
                        Circle().strokeBorder(P.tint, lineWidth: 2).background(Circle().fill(i == c.stages.count - 1 ? P.tint : .clear)).frame(width: 10, height: 10)
                        Text(T(s.label)).font(.subheadline)
                    }
                }
            }.multilineTextAlignment(.leading).frame(minHeight: 280, maxHeight: .infinity, alignment: .topLeading).panel().frame(width: 300)
        }.buttonStyle(CardPress()).grows(to: .caseStudy(c.id))
    }
}

struct ArcadeScreen: View {
    @State private var site = Site.shared
    var body: some View {
        let g = site.playable
        Screen("Arcade") {
            if !g.isEmpty {
                GameSpotlight(games: g).padding(.horizontal, 16)
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("All games")).font(.title2.bold()).padding(.horizontal, 20).accessibilityAddTraits(.isHeader)
                    ForEach(g) { i in GameRow(g: i) }
                }
            }
        }
    }
}

struct GameRow: View {
    let g: GameInfo
    var body: some View {
        let best = Best.of(g.id)
        Button { Router.shared.cover = .game(g.id) } label: {
            HStack(spacing: 14) {
                GameArt(id: g.id, small: true).frame(width: 60, height: 60).clipShape(.rect(cornerRadius: 16))
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: g.title).font(.headline)
                    Text(T(g.blurb)).font(.footnote).foregroundStyle(P.sub)
                    if best > 0 { Text(T("Best") + " " + best.formatted()).font(.footnote.weight(.semibold)).foregroundStyle(P.tint) }
                }.multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }.padding(.horizontal, 20).padding(.vertical, 8).frame(minHeight: 78).contentShape(.rect)
        }.buttonStyle(PressStyle())
            .contextMenu {
                Button(T("How to play"), systemImage: "questionmark.circle") { Router.shared.push(.howTo(g.id)) }
                Button(T("Watch a demo"), systemImage: "play.circle") { Router.shared.cover = .demo(g.id) }
            }
    }
}

/// Whether he is open to work, in the owner's words or the website's.
struct AvailabilityLine: View {
    var body: some View {
        let s = Site.shared.settings, kind = s.availabilityStatus.string, own = s.availabilityText.string.trimmingCharacters(in: .whitespacesAndNewlines)
        let text = !own.isEmpty ? own : kind == "advisory" ? "Advisory & Consulting · San Jose, CA" : kind == "unavailable" ? "Limited Availability · San Jose, CA" : "Active · San Jose, CA"
        HStack(spacing: 8) {
            Circle().fill(kind == "advisory" ? P.warn : kind == "unavailable" ? P.bad : P.good).frame(width: 10, height: 10).accessibilityHidden(true)
            Text(T(text)).font(.subheadline.weight(.medium))
        }.padding(.horizontal, 20).accessibilityElement(children: .combine)
    }
}
struct ConnectScreen: View {
    @State private var site = Site.shared
    var body: some View {
        Screen("Connect") {
            AvailabilityLine()
            if site.on("enableDigitalCard") {
                DigitalCard()
                VStack(spacing: 18) {
                    BigButton("Add to Contacts") { ContactCard.add() }
                    SendRow(parcel: { Parcel(subject: "Mohammed Sufyan", link: URL(string: API.site + "/")!, file: ContactCard.file) }) { API.engagement("vcf_download") }
                }.padding(.horizontal, 16)
                Card { Row("Share cards and QR codes", sub: "Four cards for social posts, ready to save", icon: "photo.on.rectangle") { Router.shared.push(.share) } }
            }
            Card {
                if site.on("enableContactForm") { Row("Send a message", icon: "bubble.left") { Router.shared.push(.message) } }
                if site.on("enableLiveChat") { Row("Chat with Mohammed", icon: "bubble.left.and.bubble.right") { Router.shared.cover = .liveChat } }
                if site.on("enableBooking") { Row("Book a call", icon: "calendar") { Router.shared.push(.booking) } }
                if site.on("enableRoleFit") { Row("Check role fit", icon: "checkmark.circle") { Router.shared.push(.roleFit) } }
                Row("LinkedIn", icon: "link") { if let u = URL(string: site.person.linkedin.string) { UIApplication.shared.open(u) } }
                Row("Email", icon: "envelope") { if let u = URL(string: "mailto:\(site.person.email.string)") { UIApplication.shared.open(u) } }
            }
        }
    }
}

struct DigitalCard: View {
    var body: some View {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Lang.shared.current.ownerName).font(.title2.bold())
                    Text(T("Software Engineer, Cisco Systems")).font(.subheadline).foregroundStyle(Color(hex: 0xb4c0d0))
                    Text(T("San Jose, California")).font(.subheadline).foregroundStyle(Color(hex: 0xb4c0d0))
                }
                HStack(alignment: .bottom) {
                    QRCode(text: API.site + "/").frame(width: 168, height: 168).clipShape(.rect(cornerRadius: 20))
                        .accessibilityElement().accessibilityLabel(T("QR code that opens mohammedsufyan.com")).accessibilityAddTraits(.isImage)
                    Spacer()
                    BrandMark(size: 60, amber: Prefs.shared.amber)
                }
            }.padding(24)
        .foregroundStyle(P.snow).frame(maxWidth: .infinity)
        .background(alignment: .topTrailing) { BrandGlyph(size: 400, color: P.glow).opacity(0.16).offset(x: 96, y: -80) }
        .background(P.night).clipShape(.rect(cornerRadius: 32)).overlay(RoundedRectangle(cornerRadius: 32).stroke(Color(hex: 0x94a3b8, 0.25)))
        .padding(.horizontal, 16)
    }
}
