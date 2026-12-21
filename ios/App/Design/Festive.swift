import SwiftUI
import WebKit

/// The website's own holiday scene, drawn by the website's own code (Bridge/festive.ts).
/// One quiet web view is shared by every page, so the scene carries on as you move around.
final class FestiveStage: NSObject, WKNavigationDelegate {
    static let shared = FestiveStage()
    private lazy var web: WKWebView = {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
        let w = WKWebView(frame: .zero, configuration: c)
        w.isOpaque = false; w.backgroundColor = .clear; w.scrollView.backgroundColor = .clear
        w.scrollView.contentInsetAdjustmentBehavior = .never; w.scrollView.isScrollEnabled = false
        w.isUserInteractionEnabled = false; w.accessibilityElementsHidden = true
        w.autoresizingMask = [.flexibleWidth, .flexibleHeight]; w.navigationDelegate = self
        load(w); return w
    }()
    private var ready = false
    private var hosts: [FestiveHostView] = []

    private func load(_ w: WKWebView) {
        ready = false
        if let u = Bundle.main.url(forResource: "festive", withExtension: "html"), let html = try? String(contentsOf: u, encoding: .utf8) { w.loadHTMLString(html, baseURL: nil) }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { ready = true; update() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load(webView) }
    /// Only the bundled page may load here.
    func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { a.request.url?.scheme == "about" ? .allow : .cancel }

    func enter(_ h: FestiveHostView) { hosts.removeAll { $0 === h }; hosts.append(h); if drawn { attach() } else { wait() } }
    /// Making the web view takes a moment, so the first page is on screen before it starts.
    private var drawn = false, waiting = false
    private func wait() {
        guard !waiting else { return }; waiting = true
        Task { try? await Task.sleep(for: .milliseconds(120)); drawn = true; attach() }
    }
    func leave(_ h: FestiveHostView) { hosts.removeAll { $0 === h }; attach() }
    private func attach() {
        guard drawn else { return }
        guard let h = hosts.last else { web.removeFromSuperview(); return }
        if web.superview !== h {
            // The page being left keeps a picture of the scene while it slides away.
            if let old = web.superview as? FestiveHostView, old.window != nil, let p = web.snapshotView(afterScreenUpdates: false) { old.show(p) }
            h.show(nil); web.frame = h.bounds; h.addSubview(web)
        }
        update()
    }
    func update() {
        guard ready, let h = hosts.last, web.superview === h, let o = h.look, let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        web.evaluateJavaScript("festive(\(String(decoding: d, as: UTF8.self)))", completionHandler: nil)
    }
}

final class FestiveHostView: UIView {
    var look: [String: Any]?
    private var picture: UIView?
    func show(_ p: UIView?) { picture?.removeFromSuperview(); picture = p; if let p { p.frame = bounds; addSubview(p) } }
    override func didMoveToWindow() { super.didMoveToWindow(); if window != nil { FestiveStage.shared.enter(self) } else { FestiveStage.shared.leave(self) } }
}

struct FestiveScene: View {
    let id: String
    /// 0 at the top of the home page, 1 once the first screen has scrolled away. Same as the website.
    var settle: Double = 0
    @Environment(\.colorScheme) private var scheme
    @Environment(\.layoutDirection) private var direction
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.scenePhase) private var phase
    var body: some View {
        Host(look: ["id": id, "light": scheme == .light, "rtl": direction == .rightToLeft, "top": Int(Online.shared.ok ? Self.top : 56), // the offline notice already pushes the page below the status bar
                    
                    "still": calm || ProcessInfo.processInfo.isLowPowerModeEnabled, "paused": phase != .active, "settle": settle])
            .ignoresSafeArea().accessibilityHidden(true).allowsHitTesting(false)
    }
    /// Hanging decorations start under the header, as they do on the website.
    static var top: CGFloat { ((UIApplication.shared.connectedScenes.first as? UIWindowScene)?.windows.first?.safeAreaInsets.top ?? 59) + 56 }
    private struct Host: UIViewRepresentable {
        let look: [String: Any]
        func makeUIView(context: Context) -> FestiveHostView { let v = FestiveHostView(); v.look = look; return v }
        func updateUIView(_ v: FestiveHostView, context: Context) { v.look = look; FestiveStage.shared.update() }
    }
}

extension EnvironmentValues { @Entry var plainPage = false }

/// Every visitor page's background: the page color, with the holiday scene over it on festival days.
/// Windows that open over the page, and the owner space, stay plain, as on the website.
struct PageBack: View {
    var settle: Double = 1
    @Environment(\.plainPage) private var plain
    var body: some View {
        ZStack {
            P.bg
            if !plain, !Router.shared.owner, Prefs.shared.festive, Site.shared.festival.exists { FestiveScene(id: Site.shared.festival.id.string, settle: settle) } else if !plain, !Router.shared.owner { Mesh() }
        }.ignoresSafeArea()
    }
}

/// The header switch, so the scene can be turned back on after the greeting is dismissed.
struct FestiveToggle: View {
    @State private var prefs = Prefs.shared
    var body: some View {
        let f = Site.shared.festival
        if f.exists {
            Button { prefs.festive.toggle() } label: {
                Text(f.emoji.string).font(.system(size: 19)).grayscale(prefs.festive ? 0 : 1).opacity(prefs.festive ? 1 : 0.45)
                    .overlay { if !prefs.festive { Capsule().fill(P.sub).frame(width: 24, height: 2).rotationEffect(.degrees(45)) } }
                    .frame(width: 44, height: 44).contentShape(.circle)
            }.buttonStyle(.plain).glassEffect(.regular.interactive(), in: .circle)
                .accessibilityLabel(T(prefs.festive ? "Turn off festive effects" : "Turn on festive effects"))
        }
    }
}

/// The website's greeting pill: emoji, greeting, effects switch and dismiss.
struct Greeting: View {
    let fest: JSON
    var close: () -> Void
    @State private var prefs = Prefs.shared
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        let c = fest.colors.strings.map { Color(css: $0) }
        HStack(spacing: 8) {
            Text(fest.emoji.string).accessibilityHidden(true)
            Text(T(fest.title.string)).font(.subheadline.weight(.semibold)).lineLimit(2).overlay { if !calm { Shine().mask(Text(T(fest.title.string)).font(.subheadline.weight(.semibold)).lineLimit(2)) } }
            HStack(spacing: 0) {
                round("sparkles", prefs.festive ? "Turn off festive effects" : "Turn on festive effects", prefs.festive ? Color.white.opacity(0.2) : Color.black.opacity(0.25)) { prefs.festive.toggle() }.opacity(prefs.festive ? 1 : 0.6)
                round("xmark", "Dismiss greeting", .black.opacity(0.2), close)
            }
        }
        .foregroundStyle(.white).padding(.leading, 14).padding(.trailing, 2)
        .background(LinearGradient(stops: c.count == 3 ? [.init(color: c[0], location: 0), .init(color: c[1], location: 0.55), .init(color: c[2], location: 1)] : [], startPoint: .leading, endPoint: .trailing), in: .capsule)
        .overlay(Capsule().strokeBorder(.white.opacity(0.14)))
        .shadow(color: Color(css: fest.glow.string).opacity(0.45), radius: 14, y: 8)
        .scaleEffect(shown || calm ? 1 : 0.96).offset(y: shown || calm ? 0 : -14).opacity(shown || calm ? 1 : 0)
        .frame(maxWidth: .infinity).padding(.horizontal, 12)
        .onAppear { withAnimation(.spring(duration: 0.9, bounce: 0.4).delay(0.3)) { shown = true } }
    }
    private func round(_ icon: String, _ label: String, _ back: Color, _ act: @escaping () -> Void) -> some View {
        Button(action: act) { Image(systemName: icon).font(.system(size: 13, weight: .semibold)).frame(width: 28, height: 28).background(back, in: .circle).frame(width: 40, height: 44).contentShape(.rect) }
            .buttonStyle(.plain).accessibilityLabel(T(label))
    }
    /// The soft gleam that crosses the greeting.
    private struct Shine: View {
        @State private var x = -1.0
        var body: some View {
            GeometryReader { g in
                LinearGradient(colors: [.clear, Color(hex: 0xfef3c7), .clear], startPoint: .leading, endPoint: .trailing).frame(width: g.size.width * 0.5).offset(x: g.size.width * x)
            }.onAppear { withAnimation(.linear(duration: 4).repeatForever(autoreverses: false)) { x = 1.5 } }.accessibilityHidden(true)
        }
    }
}

/// What the owner's Preview shows: the live scene with its greeting.
struct FestivePreview: View {
    let fest: JSON
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        ZStack(alignment: .top) {
            P.bg.ignoresSafeArea()
            FestiveScene(id: fest.id.string)
            VStack(spacing: 12) {
                HStack { Spacer(); Button("Close", systemImage: "xmark") { dismiss() }.labelStyle(IconBox()).glassEffect(.regular.interactive(), in: .circle) }.padding(.horizontal, 16)
                Greeting(fest: fest) { dismiss() }
            }.padding(.top, 8)
        }
    }
}
