import SwiftUI
import WebKit

/// Saves the website's own social share cards and QR codes.
struct ShareScreen: View {
    @State private var contact = false
    @State private var track = "executive"
    @State private var light = !UITraitCollection.current.userInterfaceStyle.isDark
    @State private var card: UIImage?
    @State private var failed = false
    @State private var copied = false
    private var tracks: [JSON] { Site.shared.raw.shareTracks.array }
    private var now: JSON { tracks.first { $0.id.string == track } ?? JSON(nil) }
    private var picture: URL? {
        let u = URL.temporaryDirectory.appending(path: "Mohammed_Sufyan_\(track).png")
        guard let d = card?.pngData(), (try? d.write(to: u)) != nil else { return nil }; return u
    }
    private var link: URL { URL(string: API.site + "/" + now.shareQuery.string.replacingOccurrences(of: "theme=dark", with: "theme=\(light ? "light" : "dark")")) ?? URL(string: API.site + "/")! }
    private var key: String { "\(track)\(light)\(Prefs.shared.amber)\(Lang.shared.id)" }
    var body: some View {
        Screen("Share cards", intro: "Pictures for posts and messages, and codes to scan.") {
            VStack(alignment: .leading, spacing: 14) {
                H2("Social share card").padding(.horizontal, 4)
                Chips(items: tracks.map { $0.label.string }, selected: { $0 == now.label.string }) { l in if let t = tracks.first(where: { $0.label.string == l }) { track = t.id.string } }
                ZStack {
                    RoundedRectangle(cornerRadius: 20).fill(P.card)
                    if let card { Image(uiImage: card).resizable().scaledToFit().clipShape(.rect(cornerRadius: 20)).accessibilityLabel(T(now.headline.string) + ". " + T(now.subline.string)) } else if failed { Text(T("Preview unavailable")).foregroundStyle(P.sub) } else { ProgressView() }
                }.aspectRatio(1200 / 630, contentMode: .fit).overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(P.line))
                Picker(T("Card color"), selection: $light) { Text(T("Light")).tag(true); Text(T("Dark")).tag(false) }.pickerStyle(.segmented).controlSize(.large)
                if let card {
                    ShareLink(item: Image(uiImage: card), preview: SharePreview("Mohammed Sufyan", image: Image(uiImage: card))) { Label(T("Save or share the card"), systemImage: "square.and.arrow.down") }
                        .buttonStyle(BigStyle()).simultaneousGesture(TapGesture().onEnded { API.engagement("social_card_download") })
                }
                SendRow(ready: card != nil, parcel: { Parcel(subject: "Mohammed Sufyan", link: link, file: picture) }) { API.engagement("social_card_download") }
                Button { UIPasteboard.general.url = link; copied = true; Feel.good() } label: { Label(T(copied ? "Copied" : "Copy link"), systemImage: copied ? "checkmark" : "link") }.buttonStyle(SoftStyle())
            }.padding(.horizontal, 16)
            VStack(spacing: 14) {
                H2("QR code").frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4)
                Picker(T("What the code opens"), selection: $contact) { Text(T("Website")).tag(false); Text(T("Contact card")).tag(true) }.pickerStyle(.segmented).controlSize(.large)
                QRCode(text: payload).frame(width: 240, height: 240).clipShape(.rect(cornerRadius: 24)).overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(P.line))
                    .accessibilityElement().accessibilityLabel(T(contact ? "QR code that adds Mohammed to contacts" : "QR code that opens mohammedsufyan.com")).accessibilityAddTraits(.isImage)
                if let q = QRCode.picture(payload) {
                    ShareLink(item: Image(uiImage: q), preview: SharePreview(T("QR code"), image: Image(uiImage: q))) { Label(T("Save or share the code"), systemImage: "square.and.arrow.down") }
                        .buttonStyle(SoftStyle()).simultaneousGesture(TapGesture().onEnded { API.engagement("qr_download") })
                }
            }.padding(.horizontal, 16)
        }
        .task(id: key) {
            card = nil; failed = false; copied = false
            let i = await ShareCardMaker.shared.make(track, light: light)
            if !Task.isCancelled { card = i; failed = i == nil }
        }
        .task(id: copied) { if copied { try? await Task.sleep(for: .seconds(2)); copied = false } }
    }
    private var payload: String { contact ? Core.shared.call("misc", "buildVCardString").string : API.site + "/" }
}
private extension UIUserInterfaceStyle { var isDark: Bool { self == .dark } }

/// Runs the website's card drawing code in a hidden page and hands back the finished picture.
final class ShareCardMaker: NSObject, WKNavigationDelegate {
    static let shared = ShareCardMaker()
    private var web: WKWebView?
    private var waiting: [CheckedContinuation<Void, Never>] = []
    private var ready = false
    func make(_ track: String, light: Bool) async -> UIImage? {
        await load()
        var words: [String: String] = [:]
        // The first pass reports which phrases the card uses; the second draws them translated.
        for _ in 0..<2 {
            guard let r = try? await web?.callAsyncJavaScript("return await shareCard(id, theme, accent, rtl, words)", arguments: ["id": track, "theme": light ? "light" : "dark", "accent": Prefs.shared.accentName, "rtl": Lang.shared.current.rtl, "words": words], contentWorld: .page) as? [String: Any] else { return nil }
            let missing = (r["missing"] as? [String] ?? []).filter { _ in !Lang.shared.id.hasPrefix("en") }
            if missing.isEmpty || !words.isEmpty { return (r["png"] as? String).flatMap { $0.components(separatedBy: ",").last }.flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0) } }
            for m in missing { words[m] = T(m) }
        }
        return nil
    }
    private func load() async {
        if ready { return }
        if web == nil {
            let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
            let w = WKWebView(frame: .zero, configuration: c); w.navigationDelegate = self; web = w
            if let u = Bundle.main.url(forResource: "share", withExtension: "html"), let h = try? String(contentsOf: u, encoding: .utf8) { w.loadHTMLString(h, baseURL: nil) }
        }
        await withCheckedContinuation { waiting.append($0) }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { ready = true; waiting.forEach { $0.resume() }; waiting = [] }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { ready = false; web = nil; waiting.forEach { $0.resume() }; waiting = [] }
    func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { a.request.url?.scheme == "about" ? .allow : .cancel }
}
