import MessageUI
import SwiftUI

/// Something to send: a file when there is one, and a link that always works.
struct Parcel {
    var subject: String
    var link: URL
    var file: URL?
    var text: String { "Mohammed Sufyan\n" + T(Site.shared.person.title.string) + "\n" + link.absoluteString }
    /// WhatsApp takes words and links from other apps. Files reach it through the iPhone's share menu.
    var whatsApp: URL? { Self.address("whatsapp://send", text) }
    var whatsAppWeb: URL? { Self.address("https://wa.me/", text) }
    private static func address(_ base: String, _ text: String) -> URL? {
        var plain = CharacterSet.alphanumerics; plain.insert(charactersIn: "-._~")
        return text.addingPercentEncoding(withAllowedCharacters: plain).flatMap { URL(string: base + "?text=" + $0) }
    }
}

/// Messages, WhatsApp, Mail, and every other app through the share menu.
struct SendRow: View {
    @Environment(\.dynamicTypeSize) private var type
    var ready = true
    /// Runs first when the file itself goes out, for example to ask for an email code.
    var check: (@escaping () -> Void) -> Void = { $0() }
    let parcel: () -> Parcel
    var sent: () -> Void = {}
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            let l = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
            l {
                one("Messages", "message.fill") { check { Sender.shared.message(parcel()); sent() } }
                one("WhatsApp", "phone.bubble.fill") { Sender.shared.whatsApp(parcel()); sent() }
                one("Mail", "envelope.fill") { check { Sender.shared.mail(parcel()); sent() } }
                one("More apps", "square.and.arrow.up") { check { Sender.shared.more(parcel()); sent() } }
            }.disabled(!ready).opacity(ready ? 1 : 0.5)
            Text(T("WhatsApp gets a link. To send the file itself, choose More apps, then WhatsApp.")).font(.footnote).foregroundStyle(P.sub).fixedSize(horizontal: false, vertical: true)
        }
    }
    private func one(_ name: String, _ icon: String, _ go: @escaping () -> Void) -> some View {
        Button { Feel.tap(); go() } label: {
            let l = type.isAccessibilitySize ? AnyLayout(HStackLayout(spacing: 14)) : AnyLayout(VStackLayout(spacing: 7))
            l {
                Image(systemName: icon).font(.title3).foregroundStyle(P.tint).frame(width: 56, height: 56).background(P.soft, in: .circle)
                Text(T(name)).font(.footnote.weight(.medium)).foregroundStyle(P.ink).multilineTextAlignment(.center).minimumScaleFactor(0.8)
            }.frame(maxWidth: type.isAccessibilitySize ? nil : .infinity).contentShape(.rect)
        }.buttonStyle(.plain).accessibilityLabel(T(name))
    }
}

final class Sender: NSObject, MFMessageComposeViewControllerDelegate, MFMailComposeViewControllerDelegate {
    static let shared = Sender()
    func message(_ p: Parcel) {
        guard MFMessageComposeViewController.canSendText() else { more(p); return }
        let v = MFMessageComposeViewController(); v.messageComposeDelegate = self; v.body = p.text
        if let f = p.file, MFMessageComposeViewController.canSendAttachments() { v.addAttachmentURL(f, withAlternateFilename: nil) }
        show(v)
    }
    func mail(_ p: Parcel) {
        guard MFMailComposeViewController.canSendMail() else { more(p); return }
        let v = MFMailComposeViewController(); v.mailComposeDelegate = self; v.setSubject(p.subject); v.setMessageBody(p.text, isHTML: false)
        if let f = p.file, let d = try? Data(contentsOf: f) { v.addAttachmentData(d, mimeType: ["pdf": "application/pdf", "png": "image/png", "vcf": "text/vcard"][f.pathExtension] ?? "application/octet-stream", fileName: f.lastPathComponent) }
        show(v)
    }
    func whatsApp(_ p: Parcel) {
        guard let app = p.whatsApp else { return }
        UIApplication.shared.open(app, options: [:]) { ok in if !ok, let web = p.whatsAppWeb { UIApplication.shared.open(web) } }
    }
    func more(_ p: Parcel) { show(UIActivityViewController(activityItems: [p.file ?? p.link], applicationActivities: nil)) }
    /// Waits for a closing sheet, such as the email code, before opening the next one.
    private func show(_ v: UIViewController) {
        Task {
            for _ in 0..<30 { if let t = UIApplication.top, !t.isBeingDismissed, !t.isBeingPresented { break }; try? await Task.sleep(for: .milliseconds(100)) }
            UIApplication.top?.present(v, animated: true)
        }
    }
    func messageComposeViewController(_ c: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) { if result == .sent { Feel.good() }; c.dismiss(animated: true) }
    func mailComposeController(_ c: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?) { if result == .sent { Feel.good() }; c.dismiss(animated: true) }
}
