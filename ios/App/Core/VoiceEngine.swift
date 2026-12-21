import ActivityKit
import AVFoundation
import os
import SwiftUI

/// Live voice over the website's realtime session, with push-to-talk as the fallback.
@Observable final class VoiceEngine {
    enum Phase { case idle, connecting, listening, thinking, speaking, failed }
    private(set) var phase = Phase.idle
    private(set) var level: Double = 0
    private(set) var caption = ""
    private(set) var heard = ""
    private(set) var error = ""
    private(set) var pending: JSON? { didSet { if pending?.encoded != oldValue?.encoded { let ask = pending != nil; Task { await showMute(alert: ask) } } } }
    /// A chart or diagram that belongs to the answer.
    private(set) var visual = ""
    /// The website only talks to visitors who verified their email in live chat.
    private(set) var needsEmail = false
    var muted = false { didSet { if muted { level = 0 }; Task { await showMute() } } }
    let owner: Bool
    @ObservationIgnored private let engine = AVAudioEngine()
    @ObservationIgnored private let player = AVAudioPlayerNode()
    @ObservationIgnored private var socket: URLSessionWebSocketTask?
    @ObservationIgnored private var recording = Data()
    @ObservationIgnored private var keepRecording = false
    @ObservationIgnored private var item = ""
    @ObservationIgnored private var played = 0
    @ObservationIgnored private var queued = 0
    @ObservationIgnored private var replying = ""
    @ObservationIgnored private var dropped: Set<String> = []
    @ObservationIgnored private var muffled = false
    @ObservationIgnored private var turn = 0
    /// Goes up each time the talk is stopped, so work still under way cannot start the microphone or speak afterwards.
    @ObservationIgnored private var life = 0
    @ObservationIgnored private var finished = true
    @ObservationIgnored private let fmt = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24_000, channels: 1, interleaved: false)!
    @ObservationIgnored private var clip: AVAudioPlayer?
    @ObservationIgnored private var island: Activity<TalkAttributes>?
    @ObservationIgnored private var watching: [NSObjectProtocol] = []
    /// True from the moment a live call connects until it ends.
    @ObservationIgnored private var onCall = false
    private var base: String { owner ? "/api/owner/assistant/voice" : "/api/chat/voice" }

    init(owner: Bool) { self.owner = owner }
    private static let log = Logger(subsystem: "com.mohammedsufyan.portfolio", category: "voice")
    /// The result of a confirmed change, also said out loud in a live call.
    func clearPending(_ outcome: String = "") {
        pending = nil
        guard socket != nil, !outcome.isEmpty else { return }
        if !finished { interrupt() }
        send(["type": "conversation.item.create", "item": ["type": "message", "role": "user", "content": [["type": "input_text", "text": "[Console notice] " + outcome]]]]); send(["type": "response.create"])
    }
    private var head: [String: String] { owner ? [:] : LiveChat.shared.head }
    private var who: [String: Any] { owner ? ["locale": ReplyLanguage.mine.id] : ["sessionId": LiveChat.shared.id, "visitorId": API.visitorID, "locale": ReplyLanguage.visitor.id] }
    func emailDone() { needsEmail = false }
    private func verified() -> Bool {
        if owner || !LiveChat.shared.id.isEmpty { needsEmail = false; return true }
        needsEmail = true; phase = .idle; return false
    }
    private func post(_ p: String, _ b: [String: Any]) async throws -> JSON { owner ? try await OwnerSession.shared.api("POST", p, b) : try await API.shared.post(p, b, headers: head) }
    private func fail(_ s: String) { error = s; phase = .failed; Feel.bad() }

    private func startAudio(wanted: () -> Bool = { true }) async throws {
        let mine = life, allowed = await AVAudioApplication.requestRecordPermission()
        guard mine == life, wanted() else { throw CancellationError() }
        guard allowed else { throw APIError(message: T("Allow the microphone in Settings to talk.")) }
        let s = AVAudioSession.sharedInstance()
        try s.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP]); try s.setActive(true)
        if player.engine == nil { engine.attach(player); engine.connect(player, to: engine.mainMixerNode, format: fmt) }
        let input = engine.inputNode, inFmt = input.outputFormat(forBus: 0)
        guard inFmt.sampleRate > 0 else { throw APIError(message: T("No microphone is available.")) }
        let out = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 24_000, channels: 1, interleaved: true)!
        let conv = AVAudioConverter(from: inFmt, to: out)
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 2048, format: inFmt, block: Self.tap(conv, out, inFmt.sampleRate) { [weak self] d, l in Task { @MainActor in self?.mic(d, l) } })
        engine.prepare(); try engine.start()
    }
    /// Runs on the audio thread, so it stays off the main actor.
    nonisolated private static func tap(_ conv: AVAudioConverter?, _ out: AVAudioFormat, _ rate: Double, _ send: @escaping @Sendable (Data, Double) -> Void) -> AVAudioNodeTapBlock {
        { buf, _ in
            let n = AVAudioFrameCount(Double(buf.frameLength) * 24_000 / rate) + 16
            guard let conv, let o = AVAudioPCMBuffer(pcmFormat: out, frameCapacity: n) else { return }
            var used = false
            conv.convert(to: o, error: nil) { _, st in if used { st.pointee = .noDataNow; return nil }; used = true; st.pointee = .haveData; return buf }
            guard let p = o.int16ChannelData?[0], o.frameLength > 0 else { return }
            var sum = 0.0; for i in 0..<Int(o.frameLength) { let v = Double(p[i]) / 32768; sum += v * v }
            send(Data(bytes: p, count: Int(o.frameLength) * 2), min(1, (sum / Double(o.frameLength)).squareRoot() * 7))
        }
    }
    private func mic(_ d: Data, _ l: Double) {
        level = muted ? 0 : l
        guard !muted else { return }
        if keepRecording { recording.append(d) }
        if socket != nil { send(["type": "input_audio_buffer.append", "audio": d.base64EncodedString()]) }
    }

    // The call goes on outside the app
    /// Starts the island and watches for phone calls and headphones. Audio keeps the app running in the background.
    private func callStarted() {
        onCall = true; muted = false
        TalkLink.mute = { [weak self] in guard let self else { return }; self.muted.toggle(); await self.showMute() }
        TalkLink.end = { [weak self] in await self?.hangUp() }
        if ActivityAuthorizationInfo().areActivitiesEnabled {
            do { island = try Activity.request(attributes: TalkAttributes(startedAt: .now), content: .init(state: .init(muted: false), staleDate: nil)) } catch { Self.log.error("Island did not start: \(error.localizedDescription, privacy: .public)") }
        } else { Self.log.notice("Live Activities are turned off") }
        let n = NotificationCenter.default
        watching = [
            n.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
                let kind = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
                Task { @MainActor in if kind == .ended { await self?.audioAgain() } else if kind == .began { self?.level = 0 } }
            },
            n.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in Task { @MainActor in await self?.audioAgain() } },
        ]
    }
    /// After a phone call or a change of headphones the engine is stopped and has to start again.
    private func audioAgain() async {
        guard onCall, !engine.isRunning else { return }
        turn += 1; queued = 0; player.stop()
        do { try await startAudio(); settle() } catch is CancellationError {} catch { stop(); fail(T("The voice call ended. Start again when you are ready.")) }
    }
    /// Outside the app a waiting change opens the island by itself. It can only be confirmed in the app, after Face ID.
    private func showMute(alert: Bool = false) async {
        let words = AlertConfiguration(title: "\(T("Needs your OK"))", body: "\(T("Nothing changes until you confirm in the app."))", sound: .default)
        await island?.update(.init(state: .init(muted: muted, waiting: pending != nil), staleDate: nil), alertConfiguration: alert && UIApplication.shared.applicationState != .active ? words : nil)
    }
    private func hangUp() async { let i = island; island = nil; stop(); await i?.end(nil, dismissalPolicy: .immediate) }
    private func callEnded() {
        guard onCall else { return }
        onCall = false; TalkLink.mute = nil; TalkLink.end = nil
        watching.forEach(NotificationCenter.default.removeObserver); watching = []
        if let i = island { island = nil; Task { await i.end(nil, dismissalPolicy: .immediate) } }
    }

    // Live conversation
    func startLive() async {
        error = ""; caption = ""; heard = ""; visual = ""
        guard verified() else { return }
        phase = .connecting
        let mine = life
        do {
            #if DEBUG
            if API.sample && owner && UserDefaults.standard.bool(forKey: "talkAsk") { // a spoken change while outside the app, for the touch test
                Task { try? await Task.sleep(for: .seconds(9)); if onCall, let r = try? await OwnerSession.shared.api("POST", "/api/owner/assistant/ask", ["message": "Turn the arcade off", "question": "Turn the arcade off"]) { pending = r.pendingAction.exists ? r.pendingAction : nil } }
            }
            #endif
            if API.sample { callStarted(); if AVAudioApplication.shared.recordPermission == .granted { try? await startAudio() }; try? await Task.sleep(for: .seconds(1)); guard onCall else { return }; phase = .listening; heard = T("How long has he worked with Kubernetes?"); try? await Task.sleep(for: .seconds(1.5)); if phase == .listening { phase = .speaking; caption = T("Since 2019. He ran vulnerability scanning on it at HCLTech, and now runs platform services on it at Cisco.") }; return }
            let r = try await post(base + "/realtime-session", who)
            guard mine == life else { return }
            guard let u = URL(string: r.wsUrl.string), u.scheme == "wss" else { throw APIError(message: T("Live voice is not available right now. Hold the button to talk instead.")) }
            let w = Net.quiet.webSocketTask(with: u, protocols: ["xai-client-secret.\(r.token.string)"]); socket = w; w.resume()
            send(["type": "session.update", "session": ["voice": r.voice.text ?? "eve", "instructions": r.instructions.string + earlier, "tools": r.tools.raw ?? [], "turn_detection": ["type": "server_vad"],
                "audio": ["input": ["format": ["type": "audio/pcm", "rate": 24000]], "output": ["format": ["type": "audio/pcm", "rate": 24000]]]] as [String: Any]])
            try await startAudio(); phase = .listening; callStarted()
            Task { await listen(w) }
        } catch { guard mine == life else { return }; stop(); fail(error.localizedDescription) }
    }
    private func send(_ m: [String: Any]) { guard let d = try? JSONSerialization.data(withJSONObject: m) else { return }; socket?.send(.string(String(decoding: d, as: UTF8.self))) { _ in } }
    private func listen(_ w: URLSessionWebSocketTask) async {
        while w === socket {
            guard let m = try? await w.receive() else { if w === socket { stop(); fail(T("The voice call ended. Start again when you are ready.")) }; return }
            if case .string(let s) = m { event(JSON(text: s)) } else if case .data(let d) = m { event(JSON(data: d)) }
        }
    }
    private func event(_ e: JSON) {
        switch e.type.string {
        case "input_audio_buffer.speech_started":
            interrupt(); phase = .listening; caption = ""
        case "response.created": phase = .thinking; played = 0; item = ""; muffled = false; finished = false; replying = e.response.id.text ?? e.response_id.string; dropped.remove(replying)
        case "response.output_audio.delta", "response.audio.delta":
            guard !stale(e) else { return }
            item = e.item_id.string
            if let d = Data(base64Encoded: e.delta.string) { play(d) }; phase = .speaking
        case "response.output_audio_transcript.delta": if !stale(e) { caption += e.delta.string }
        case "response.output_audio_transcript.done":
            guard !stale(e), !Core.shared.call("misc", "looksLikeBrokenDiagramDump", e.transcript.string).bool else { return }
            caption = e.transcript.string; said(caption, mine: false); log("bot", caption)
        case "conversation.item.input_audio_transcription.completed": heard = e.transcript.string; visual = ""; said(heard, mine: true); log("visitor", heard)
        case "response.function_call_arguments.done": if !stale(e) { Task { await tool(e) } }
        case "response.done", "response.cancelled": finished = true; settle()
        case "error": if let m = e.error.message.text, m.range(of: "cancel|truncat", options: [.regularExpression, .caseInsensitive]) == nil { error = m }
        default: break
        }
    }
    /// A new call starts blank, so the owner's assistant is told what was already said.
    private var earlier: String {
        let said = owner ? OwnerStore.shared.bot.items.suffix(8).map { ($0.mine ? "Owner: " : "You: ") + $0.text }.joined(separator: "\n") : ""
        return said.isEmpty ? "" : "\n\nEarlier in this conversation (context, not new requests):\n" + String(said.suffix(4000))
    }
    private func interrupt() {
        let t = player.lastRenderTime.flatMap { player.playerTime(forNodeTime: $0) }, ms = t.map { Int(Double($0.sampleTime) / $0.sampleRate * 1000) } ?? 0
        turn += 1; muffled = true
        if !replying.isEmpty { dropped.insert(replying) }
        if !finished || player.isPlaying {
            send(["type": "response.cancel"])
            if !item.isEmpty { send(["type": "conversation.item.truncate", "item_id": item, "content_index": 0, "audio_end_ms": max(0, min(ms, played))]) }
        }
        player.stop(); queued = 0; item = ""; replying = ""; finished = true
    }
    /// Late audio or words from an answer that was interrupted must not be played or shown.
    private func stale(_ e: JSON) -> Bool {
        let id = e.response_id.text ?? e.response.id.string
        return muffled || dropped.contains(id) || (!id.isEmpty && !replying.isEmpty && id != replying)
    }
    private func settle() { if finished && queued == 0 && phase != .idle && phase != .failed { phase = .listening } }
    private func log(_ role: String, _ text: String) { if !owner { Task { _ = try? await API.shared.post(base + "/realtime-log", ["sessionId": LiveChat.shared.id, "role": role, "text": String(text.prefix(2000))], headers: head) } } }
    private func tool(_ e: JSON) async {
        let args = JSON(text: e.arguments.string), mine = turn
        var out = "The answer is not available right now."
        if owner {
            if let r = try? await post(base + "/realtime-tool", ["name": e.name.string, "arguments": args.raw ?? [:]]) { out = r.output.text ?? r.output.encoded; if r.pendingAction.exists { pending = r.pendingAction } }
        } else if let r = try? await post(base + "/realtime-tool", ["question": args.question.string, "sessionId": LiveChat.shared.id, "visitorId": API.visitorID]) { out = r.answer.string }
        if let v = Core.shared.call("misc", "extractDisplayMarkdownFromToolPayload", out).text { show(v) }
        guard mine == turn, socket != nil else { return }
        send(["type": "conversation.item.create", "item": ["type": "function_call_output", "call_id": e.call_id.string, "output": String(out.prefix(8000))]]); send(["type": "response.create"])
    }
    private func play(_ d: Data) {
        let n = d.count / 2; guard n > 0, let b = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: AVAudioFrameCount(n)) else { return }
        b.frameLength = AVAudioFrameCount(n)
        d.withUnsafeBytes { r in let s = r.bindMemory(to: Int16.self); for i in 0..<n { b.floatChannelData![0][i] = Float(Int16(littleEndian: s[i])) / 32768 } }
        played += n / 24
        queued += 1; let mine = turn
        player.scheduleBuffer(b, completionCallbackType: .dataPlayedBack) { [weak self] _ in Task { @MainActor in guard let self, self.turn == mine else { return }; self.queued = max(0, self.queued - 1); self.settle() } }
        if !player.isPlaying && engine.isRunning { player.play() }
    }

    // Push to talk
    func press() async {
        error = ""; heard = ""; caption = ""; visual = ""
        guard verified() else { return }
        clip?.stop(); clip = nil
        recording = Data(); keepRecording = true; phase = .listening; Feel.tap()
        if API.sample { return }
        do { if !engine.isRunning { try await startAudio { self.keepRecording } } } catch is CancellationError {} catch { keepRecording = false; fail(error.localizedDescription) }
    }
    func release() async {
        guard keepRecording else { return }
        keepRecording = false; engine.stop(); level = 0
        guard API.sample || recording.count > 12_000 else { phase = .idle; error = T("Hold the button while you speak."); return }
        phase = .thinking
        let mine = life
        do {
            let h = owner && !API.sample ? ["Authorization": "Bearer \(await OwnerSession.shared.freshToken() ?? "")"] : head
            var f = who.compactMapValues { $0 as? String }
            if let receipt = head["X-Chat-Receipt"] { f["receipt"] = receipt }
            let r = try await API.shared.upload(base + "/turn", wav: Self.wav(recording), fields: f, headers: h), reply = r.answer.text ?? r.reply.string
            guard mine == life else { return }
            heard = r.transcript.string; said(heard, mine: true); said(reply, mine: false)
            if reply.contains("```") { show(reply) } else { caption = reply }; if r.pendingAction.exists { pending = r.pendingAction }
            if let d = Data(base64Encoded: r.audioBase64.text ?? r.audio.string), !d.isEmpty { try? AVAudioSession.sharedInstance().setCategory(.playback); clip = try? AVAudioPlayer(data: d) }
            guard let c = clip, c.play() else { phase = .idle; return }
            phase = .speaking
            Task { try? await Task.sleep(for: .seconds(c.duration + 0.2)); if c === clip && phase == .speaking { phase = .idle } }
        } catch { guard mine == life else { return }; fail(error.localizedDescription) }
    }
    /// A short line plus the chart or diagram, as on the website: pictures are never read aloud.
    private func show(_ markdown: String) {
        let m = Core.shared.call("misc", "voiceCaptionWithVisuals", markdown).string
        visual = m.range(of: "```").map { String(m[$0.lowerBound...]) } ?? ""
        if caption.isEmpty { caption = m.components(separatedBy: "```")[0].trimmingCharacters(in: .whitespacesAndNewlines) }
    }
    /// Spoken words also join the owner's written thread.
    private func said(_ text: String, mine: Bool) { if owner { OwnerSession.shared.touched = .now }; if owner && !text.isEmpty { OwnerStore.shared.bot.heard(text, mine: mine) } }
    static func wav(_ pcm: Data) -> Data {
        var d = Data("RIFF".utf8)
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { d.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { d.append(contentsOf: $0) } }
        u32(36 + pcm.count); d.append(Data("WAVEfmt ".utf8)); u32(16); u16(1); u16(1); u32(24_000); u32(48_000); u16(2); u16(16); d.append(Data("data".utf8)); u32(pcm.count); d.append(pcm)
        return d
    }
    func stop() {
        life += 1; callEnded()
        socket?.cancel(with: .normalClosure, reason: nil); socket = nil; keepRecording = false; turn += 1; queued = 0; finished = true; muffled = false; replying = ""; dropped = []
        if engine.isRunning { engine.inputNode.removeTap(onBus: 0); player.stop(); engine.stop() }
        clip?.stop(); clip = nil; level = 0; phase = .idle
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
