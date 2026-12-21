import AVFoundation
import UIKit

enum Feel {
    /// True while a silent game preview plays on the arcade screen.
    static var hushed = false
    private static var on: Bool { Prefs.shared.haptics && !hushed }
    // Kept ready between touches: a new generator each time answers late.
    private static let light = UIImpactFeedbackGenerator(style: .light), heavy = UIImpactFeedbackGenerator(style: .heavy), pick = UISelectionFeedbackGenerator(), note = UINotificationFeedbackGenerator()
    static func tap() { if on { light.impactOccurred(); light.prepare() } }
    static func thud() { if on { heavy.impactOccurred(); heavy.prepare() } }
    static func tick() { if on { pick.selectionChanged(); pick.prepare() } }
    static func good() { if on { note.notificationOccurred(.success) } }
    static func bad() { if on { note.notificationOccurred(.error) } }
    /// Wakes the motor just before a game starts.
    static func ready() { if on { light.prepare(); heavy.prepare(); pick.prepare(); note.prepare() } }
}

/// Short synthesized game sounds. They respect the silent switch and mix with the player's music.
final class Sound {
    static let shared = Sound()
    private let engine = AVAudioEngine()
    private var players: [AVAudioPlayerNode] = []
    private var next = 0
    private var ready = false
    private let fmt = AVAudioFormat(standardFormatWithSampleRate: 22_050, channels: 1)!

    /// Starts the sound engine before the first note, so a game's first sound is not late.
    func warm() {
        guard Prefs.shared.sounds, !Feel.hushed else { return }
        prepare(); if !engine.isRunning { try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers); try? engine.start() }
    }
    private func prepare() {
        guard !ready else { return }
        for _ in 0..<5 { let p = AVAudioPlayerNode(); engine.attach(p); engine.connect(p, to: engine.mainMixerNode, format: fmt); players.append(p) }
        ready = true
    }
    /// A tone that slides from `f` to `g` hertz.
    func play(_ f: Double, to g: Double? = nil, ms: Double = 90, volume: Float = 0.18, square: Bool = false) {
        guard Prefs.shared.sounds, !Feel.hushed else { return }
        prepare()
        // Set each time, because a voice answer leaves a mode that ignores the silent switch.
        if !engine.isRunning { try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers); do { try engine.start() } catch { return } }
        let n = AVAudioFrameCount(22_050 * ms / 1000)
        guard let b = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: n) else { return }
        b.frameLength = n
        let out = b.floatChannelData![0]
        var phase = 0.0
        for i in 0..<Int(n) {
            let t = Double(i) / Double(n)
            phase += (f + ((g ?? f) - f) * t) / 22_050
            let w = square ? (sin(phase * 2 * .pi) > 0 ? 0.6 : -0.6) : sin(phase * 2 * .pi)
            out[i] = Float(w * min(1, t * 20) * pow(1 - t, 1.6)) * volume
        }
        let p = players[next % players.count]; next += 1
        p.scheduleBuffer(b, at: nil, options: .interrupts)
        p.play()
    }
    func stop() { engine.stop() }
}
