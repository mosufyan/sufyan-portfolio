import SwiftUI
import UIKit.UIGestureRecognizerSubclass

/// Notices touches anywhere without ever taking one, so reading and scrolling count as activity.
private final class TouchWatch: UIGestureRecognizer {
    override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent) { OwnerSession.shared.touched = .now; state = .failed }
}

/// The website's owner session rules: a warning two minutes before, then the owner space locks.
struct OwnerGuard: ViewModifier {
    @State private var left: TimeInterval = OwnerSession.idleLimit
    func body(content: Content) -> some View {
        VStack(spacing: 8) {
                if left <= OwnerSession.warning {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Owner space locks soon").font(.headline)
                            Text("About \(max(1, Int((left / 60).rounded(.up)))) min left").font(.subheadline).foregroundStyle(P.sub)
                        }
                        Spacer(minLength: 0)
                        Button("Stay signed in") { OwnerSession.shared.touched = .now; left = OwnerSession.shared.left }.buttonStyle(SoftStyle()).fixedSize()
                    }.padding(14).background(P.card, in: .rect(cornerRadius: 22)).overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(P.line)).padding(.horizontal, 16)
                }
                content
            }
            .background(P.bg)
            .onAppear {
                guard let w = OwnerSession.shared.presentationAnchorWindow, !(w.gestureRecognizers ?? []).contains(where: { $0 is TouchWatch }) else { return }
                let t = TouchWatch(); t.cancelsTouchesInView = false; t.delaysTouchesEnded = false; w.addGestureRecognizer(t)
            }
            .onReceive(NotificationCenter.default.publisher(for: UITextField.textDidChangeNotification)) { _ in OwnerSession.shared.touched = .now }
            .onReceive(NotificationCenter.default.publisher(for: UITextView.textDidChangeNotification)) { _ in OwnerSession.shared.touched = .now }
            .task {
                while !Task.isCancelled {
                    left = OwnerSession.shared.left
                    if left <= 0 { Router.shared.cover = nil; Router.shared.owner = false; OwnerSession.shared.lock(); return }
                    try? await Task.sleep(for: .seconds(5))
                }
            }
    }
}

/// Hides owner screens, sheets included, in the app switcher.
enum Shield {
    private static var window: UIWindow?
    static func show() {
        guard window == nil, let s = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        let w = UIWindow(windowScene: s)
        w.windowLevel = .alert + 1
        w.rootViewController = UIHostingController(rootView: ZStack { P.night.ignoresSafeArea(); BrandMark(size: 96, amber: Prefs.shared.amber) })
        w.isHidden = false; window = w
    }
    static func hide() { window?.isHidden = true; window = nil }
}

/// Covers an owner call after leaving the app. The talk goes on; its words need Face ID.
struct OwnerCallLock: View {
    let end: () -> Void
    var body: some View {
        ZStack {
            P.night.ignoresSafeArea()
            VStack(spacing: 18) {
                BrandMark(size: 80, amber: Prefs.shared.amber)
                Text("Your talk is still on").font(.title2.bold())
                BigButton("Open with Face ID", icon: "faceid") { Task { if await OwnerSession.shared.unlock() { Router.shared.owner = true } } }
                BigButton("End", icon: "phone.down.fill", soft: true, action: end)
            }.padding(28)
        }.foregroundStyle(P.snow)
    }
}
