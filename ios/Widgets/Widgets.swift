import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

nonisolated struct Entry: TimelineEntry { let date: Date; var waiting = AppGroup.waiting; var best = AppGroup.defaults.integer(forKey: "bestRunner") }
nonisolated struct Provider: TimelineProvider {
    func placeholder(in c: Context) -> Entry { Entry(date: .now) }
    func getSnapshot(in c: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now)) }
    func getTimeline(in c: Context, completion: @escaping (Timeline<Entry>) -> Void) { completion(Timeline(entries: [Entry(date: .now)], policy: .after(.now.addingTimeInterval(21600)))) }
}
private let night = Color(hex: 0x0d121f), snow = Color(hex: 0xf4f7fb), dim = Color(hex: 0xa0adc0)
private var hue: Color { AppGroup.amber ? Color(hex: 0xfbbf24) : Color(hex: 0x22d3ee) }
private var dimHue: Color { AppGroup.amber ? Color(hex: 0xa67c22) : Color(hex: 0x1f8aa0) }
private func w(_ s: String) -> String { WidgetWords.t(s) }

struct CareerView: View {
    @Environment(\.widgetFamily) private var family
    var body: some View {
        switch family {
        case .accessoryRectangular: VStack(alignment: .leading, spacing: 3) { Text(AppGroup.careerLabel).font(.headline); MiniTrace(tint: .white, mid: .white.opacity(0.7), past: .white.opacity(0.45)) }
        case .accessoryInline: Text(AppGroup.careerLabel)
        default:
            VStack(alignment: .leading, spacing: 8) {
                MiniTrace(tint: hue, mid: dimHue, past: Color(hex: 0x5d6b82)).widgetAccentable()
                Text(AppGroup.careerLabel).font(.headline).foregroundStyle(snow).minimumScaleFactor(0.7).lineLimit(2)
                if family != .systemSmall { Text(w("in software and data security")).font(.subheadline).foregroundStyle(dim) }
            }
        }
    }
}
struct WaitingView: View {
    let e: Entry
    @Environment(\.widgetFamily) private var family
    private var words: String { e.waiting == 0 ? w("Nobody is waiting for a reply") : w(e.waiting == 1 ? "person waiting for a reply" : "people waiting for a reply") }
    var body: some View {
        switch family {
        case .accessoryCircular: ZStack { AccessoryWidgetBackground(); VStack(spacing: 0) { Image(systemName: "bubble.left.fill").font(.caption); Text("\(e.waiting)").font(.title2.bold()) } }.privacySensitive().accessibilityElement().accessibilityLabel("\(e.waiting) " + words)
        case .accessoryInline: Label(e.waiting == 0 ? words : "\(e.waiting) " + words, systemImage: "bubble.left").privacySensitive()
        default: VStack(alignment: .leading, spacing: 2) { BrandGlyph(size: 30, color: hue).widgetAccentable(); Spacer(minLength: 2); if e.waiting > 0 { Text("\(e.waiting)").font(.system(size: 40, weight: .bold)).foregroundStyle(snow).privacySensitive() }; Text(words).font(.subheadline.weight(.medium)).lineLimit(3).minimumScaleFactor(0.75).fixedSize(horizontal: false, vertical: true).foregroundStyle(e.waiting > 0 ? dim : snow) }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
/// Packet Runner's gem on its track.
struct PlayView: View {
    let e: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Canvas { c, s in
                let y = s.height * 0.82, r = s.height * 0.26, p = CGPoint(x: s.width * 0.34, y: y - r * 1.35)
                for i in 0..<4 { c.fill(Path(roundedRect: CGRect(x: s.width * CGFloat(i) * 0.27, y: y, width: s.width * 0.2, height: s.height * 0.13), cornerRadius: 4), with: .color(i % 2 == 0 ? dimHue : Color(hex: 0x2c3a52))) }
                func hex(_ r: CGFloat) -> [CGPoint] { (0..<6).map { let a = CGFloat($0) * .pi / 3 - .pi / 2; return CGPoint(x: p.x + cos(a) * r, y: p.y + sin(a) * r) } }
                let o = hex(r), n = hex(r * 0.6)
                for k in 0..<6 { var q = Path(); q.addLines([o[k], o[(k + 1) % 6], n[(k + 1) % 6], n[k]]); q.closeSubpath(); c.fill(q, with: .color(hue.mix(with: k < 2 || k == 5 ? .white : .black, by: [0.5, 0.1, 0.35, 0.5, 0.25, 0.6][k]))) }
                var q = Path(); q.addLines(n); q.closeSubpath(); c.fill(q, with: .color(hue))
                for d in [-0.23, 0.23] { c.fill(Path(roundedRect: CGRect(x: p.x + r * d - r * 0.08, y: p.y - r * 0.2, width: r * 0.16, height: r * 0.32), cornerRadius: 3), with: .color(night)) }
                let b = CGRect(x: s.width * 0.72, y: y - s.height * 0.34, width: s.height * 0.3, height: s.height * 0.3); c.fill(Path(roundedRect: b, cornerRadius: 5), with: .color(Color(hex: 0xf43f5e)))
            }.accessibilityHidden(true)
            Text(w("Play Packet Runner")).font(.headline).foregroundStyle(snow).minimumScaleFactor(0.8)
            if e.best > 0 { Text(w("Your best") + " " + e.best.formatted()).font(.caption).foregroundStyle(dim) }
        }
    }
}

struct CareerWidget: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "career", provider: Provider()) { _ in CareerView().containerBackground(night, for: .widget).widgetURL(URL(string: "sufyan://experience")) }.configurationDisplayName("Career").description("Mohammed's career, drawn to scale.").supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline]) } }
struct WaitingWidget: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "waiting", provider: Provider()) { WaitingView(e: $0).containerBackground(night, for: .widget).widgetURL(URL(string: "sufyan://owner/inbox")) }.configurationDisplayName("Inbox").description("For the owner: how many people are waiting for a reply.").supportedFamilies([.systemSmall, .accessoryCircular, .accessoryInline]) } }
struct PlayWidget: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "play", provider: Provider()) { PlayView(e: $0).containerBackground(night, for: .widget).widgetURL(URL(string: "sufyan://game/packet-runner")) }.configurationDisplayName("Arcade").description("Jump straight into Packet Runner.").supportedFamilies([.systemSmall]) } }

struct AskControl: ControlWidget { var body: some ControlWidgetConfiguration { StaticControlConfiguration(kind: "ask") { ControlWidgetButton(action: OpenPlaceIntent(.ask)) { Label("Ask about Mohammed", systemImage: "sparkles") } }.displayName("Ask about Mohammed") } }
struct VoiceControl: ControlWidget { var body: some ControlWidgetConfiguration { StaticControlConfiguration(kind: "voice") { ControlWidgetButton(action: OpenPlaceIntent(.voice)) { Label("Talk to the assistant", systemImage: "waveform") } }.displayName("Talk to the assistant") } }

/// The running time of the call. A timer text fills all the width it is given, so it gets a fixed frame.
private struct CallTime: View { let from: Date; var width: CGFloat = 64; var body: some View { Text(from, style: .timer).monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1).frame(width: width, alignment: .trailing) } }
private struct CallButtons: View {
    let muted: Bool; var waiting = false
    var body: some View {
        HStack(spacing: 12) {
            if waiting { Link(destination: URL(string: "sufyan://talk")!) { Label(w("Review"), systemImage: "faceid").frame(maxWidth: .infinity, minHeight: 44) }.foregroundStyle(night).background(hue, in: .capsule) }
            Button(intent: TalkMuteIntent()) { Label(w(muted ? "Unmute" : "Mute"), systemImage: muted ? "mic.slash.fill" : "mic.fill").frame(maxWidth: .infinity, minHeight: 44) }
                .foregroundStyle(muted ? night : snow).background(muted ? snow : Color(hex: 0x2c3a52), in: .capsule)
            Button(intent: TalkEndIntent()) { Label(w("End"), systemImage: "phone.down.fill").frame(maxWidth: .infinity, minHeight: 44) }
                .foregroundStyle(.white).background(Color(hex: 0xbe123c), in: .capsule)
        }.font(.headline).lineLimit(1).minimumScaleFactor(0.7).buttonStyle(.plain)
    }
}
struct TalkActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TalkAttributes.self) { c in
            VStack(spacing: 14) {
                HStack(spacing: 12) {
                    BrandGlyph(size: 38, color: hue)
                    VStack(alignment: .leading, spacing: 2) { Text(w("Talking with the assistant")).font(.headline).foregroundStyle(snow); if c.state.waiting { Text(w("Needs your OK")).font(.subheadline.weight(.semibold)).foregroundStyle(hue) } else if c.state.muted { Text(w("Muted")).font(.subheadline).foregroundStyle(dim) } }
                    Spacer(minLength: 0)
                    CallTime(from: c.attributes.startedAt).font(.title3.weight(.semibold)).foregroundStyle(hue)
                }
                CallButtons(muted: c.state.muted, waiting: c.state.waiting)
            }.padding(18).activityBackgroundTint(night).activitySystemActionForegroundColor(snow)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { BrandGlyph(size: 34, color: hue).padding(.leading, 6) }
                DynamicIslandExpandedRegion(.trailing) { CallTime(from: c.attributes.startedAt).font(.headline).foregroundStyle(hue).padding(.trailing, 6) }
                DynamicIslandExpandedRegion(.center) { Text(w(c.state.waiting ? "Needs your OK" : c.state.muted ? "Muted" : "Talking with the assistant")).font(.headline).lineLimit(1).minimumScaleFactor(0.7) }
                DynamicIslandExpandedRegion(.bottom) { CallButtons(muted: c.state.muted, waiting: c.state.waiting).padding(.top, 6) }
            } compactLeading: { Image(systemName: c.state.waiting ? "exclamationmark.circle.fill" : c.state.muted ? "mic.slash.fill" : "waveform").foregroundStyle(hue).accessibilityLabel(w(c.state.waiting ? "Needs your OK" : c.state.muted ? "Muted" : "Talking with the assistant")) }
            compactTrailing: { CallTime(from: c.attributes.startedAt, width: 46).font(.subheadline.weight(.semibold)).foregroundStyle(hue) }
            minimal: { Image(systemName: c.state.waiting ? "exclamationmark.circle.fill" : c.state.muted ? "mic.slash.fill" : "waveform").foregroundStyle(hue) }
            .keylineTint(hue)
        }
    }
}
@main struct AppWidgets: WidgetBundle { var body: some Widget { CareerWidget(); WaitingWidget(); PlayWidget(); AskControl(); VoiceControl(); TalkActivity() } }
