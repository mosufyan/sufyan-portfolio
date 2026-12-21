import SwiftUI

/// Follows one finger from the moment it lands.
/// SwiftUI's own drag keeps a still finger waiting about 0.75 s on a real iPhone while iOS rules out its own swipes. The Simulator does not show this.
struct Finger: UIGestureRecognizerRepresentable {
    struct Move {
        var start = CGPoint.zero, location = CGPoint.zero, velocity = CGPoint.zero
        var translation: CGSize { .init(width: location.x - start.x, height: location.y - start.y) }
        /// Where the finger was heading, a quarter of a second on.
        var ahead: CGSize { .init(width: translation.width + velocity.x * 0.25, height: translation.height + velocity.y * 0.25) }
    }
    var changed: (Move) -> Void
    /// The second value is false when iOS took the touch away, so nothing should be played for it.
    var ended: (Move, Bool) -> Void = { _, _ in }

    final class Recognizer: UIGestureRecognizer {
        private var touch: UITouch?
        private var last = CGPoint.zero, at = 0.0
        private(set) var speed = CGPoint.zero
        override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent) {
            guard touch == nil, let f = t.first else { for x in t { ignore(x, for: e) }; return }
            touch = f; last = f.location(in: nil); at = f.timestamp; speed = .zero; state = .began
        }
        override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent) {
            guard let f = touch, t.contains(f) else { return }
            let p = f.location(in: nil), dt = f.timestamp - at
            if dt > 0 { speed = CGPoint(x: speed.x * 0.4 + (p.x - last.x) / dt * 0.6, y: speed.y * 0.4 + (p.y - last.y) / dt * 0.6); last = p; at = f.timestamp }
            state = .changed
        }
        override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent) { if let f = touch, t.contains(f) { if f.timestamp - at > 0.1 { speed = .zero }; state = .ended } }
        override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent) { if let f = touch, t.contains(f) { state = .cancelled } }
        override func reset() { super.reset(); touch = nil }
        override func location(in v: UIView?) -> CGPoint { touch?.location(in: v) ?? super.location(in: v) }
    }
    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        var start: CGPoint?
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith o: UIGestureRecognizer) -> Bool { true }
    }
    func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }
    func makeUIGestureRecognizer(context: Context) -> Recognizer { let g = Recognizer(); g.delegate = context.coordinator; g.cancelsTouchesInView = false; g.delaysTouchesEnded = false; return g }
    func handleUIGestureRecognizerAction(_ g: Recognizer, context: Context) {
        let p = context.converter.localLocation, m = Move(start: context.coordinator.start ?? p, location: p, velocity: g.speed)
        switch g.state {
        case .began: context.coordinator.start = p; changed(m)
        case .changed: changed(m)
        case .ended: context.coordinator.start = nil; ended(m, true)
        case .cancelled, .failed: context.coordinator.start = nil; ended(m, false)
        default: break
        }
    }
}
