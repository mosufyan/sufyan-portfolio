import Contacts
import ContactsUI
import CoreImage.CIFilterBuiltins
import SwiftUI

struct QRCode: View {
    let text: String
    var body: some View { if let i = Self.picture(text) { Image(uiImage: i).interpolation(.none).resizable().padding(6).background(.white) } }
    static func picture(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator(); f.message = Data(text.utf8); f.correctionLevel = "M"
        guard let o = f.outputImage?.transformed(by: .init(scaleX: 12, y: 12)), let cg = CIContext().createCGImage(o, from: o.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

enum ContactCard {
    private static var vcard: String { Core.shared.call("misc", "buildVCardString").string }
    static var file: URL {
        let u = URL.temporaryDirectory.appending(path: "Mohammed_Sufyan.vcf")
        try? vcard.write(to: u, atomically: true, encoding: .utf8)
        return u
    }
    static func add() {
        guard let c = try? CNContactVCardSerialization.contacts(with: Data(vcard.utf8)).first, let top = UIApplication.top else { return }
        let v = CNContactViewController(forUnknownContact: c)
        v.contactStore = CNContactStore(); v.allowsActions = false
        let n = UINavigationController(rootViewController: v)
        v.navigationItem.leftBarButtonItem = UIBarButtonItem(systemItem: .close, primaryAction: UIAction { _ in n.dismiss(animated: true) })
        top.present(n, animated: true)
        API.engagement("vcf_download")
    }
}

extension UIApplication {
    static var top: UIViewController? {
        var v = shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.rootViewController }.first
        while let p = v?.presentedViewController { v = p }
        return v
    }
}
extension API {
    static func engagement(_ type: String) {
        Visits.shared.count("/api/engagement/track", type)
    }
}

/// Personal bests, stored on the phone.
enum Best {
    static func of(_ id: String) -> Int { UserDefaults.standard.integer(forKey: "arcade:best:\(id)") }
    /// Returns the earlier best when `score` beats it.
    static func save(_ id: String, _ score: Int) -> Int? {
        let old = of(id); guard score > old else { return nil }
        UserDefaults.standard.set(min(score, 9_999_999), forKey: "arcade:best:\(id)")
        if id == "packet-runner" { AppGroup.defaults.set(score, forKey: "bestRunner") }
        return old
    }
}
