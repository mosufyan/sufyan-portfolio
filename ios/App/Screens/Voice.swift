import SwiftUI

struct VoiceScreen: View {
    let owner: Bool
    @State private var v: VoiceEngine
    @State private var live: Bool
    @State private var holding = false
    @State private var verify = false
    @State private var session = OwnerSession.shared
    @Environment(\.dismiss) private var dismiss
    init(owner: Bool) { self.owner = owner; _v = State(initialValue: VoiceEngine(owner: owner)); _live = State(initialValue: Site.shared.on("enableVoiceRealtime")) }
    private var reply: ReplyLanguage { owner ? .mine : .visitor }
    private var status: String {
        switch v.phase { case .idle: live ? "Tap start, then just talk" : "Hold the button and talk"; case .connecting: "Connecting"; case .listening: "Listening"; case .thinking: "Thinking"; case .speaking: "Speaking"; case .failed: "Voice stopped" }
    }
    var body: some View {
        ZStack {
            P.night.ignoresSafeArea()
            VStack(spacing: 0) {
                HStack {
                    Button(T("Close"), systemImage: "xmark") { v.stop(); dismiss() }.labelStyle(IconBox(size: 44)).glassEffect(.regular.interactive(), in: .circle)
                    Spacer()
                    if Site.shared.on("enableVoiceRealtime") && Site.shared.on("enableVoiceAgent") {
                        Picker(T("Voice mode"), selection: $live) { Text(T("Live")).tag(true); Text(T("Hold to talk")).tag(false) }.pickerStyle(.segmented).frame(width: 220).onChange(of: live) { _, _ in v.stop() }
                    }
                }.padding(.horizontal, 16)
                if reply.all.count > 1 {
                    Menu { ReplyLanguagePicker(language: reply).pickerStyle(.inline) } label: { Label(reply.name, systemImage: "globe").font(.subheadline.weight(.medium)).padding(.horizontal, 14).frame(minHeight: 44).contentShape(.capsule) }
                        .tint(P.snow).disabled(![.idle, .failed].contains(v.phase)).accessibilityLabel(T("Reply language")).accessibilityValue(reply.name).padding(.top, 6)
                }
                Spacer(minLength: 12)
                HexRings(level: v.level, phase: v.phase).frame(height: 300)
                Text(T(status)).font(.title3.weight(.semibold)).multilineTextAlignment(.center).padding(.horizontal, 24).foregroundStyle(P.glow).contentTransition(.opacity).padding(.top, 14)
                ScrollView {
                    VStack(spacing: 14) {
                        if !v.heard.isEmpty { Text("“" + v.heard + "”").foregroundStyle(Color(hex: 0xb4c0d0)) }
                        if !v.caption.isEmpty { Text(v.caption).font(.title2.weight(.semibold)) }
                        if !v.visual.isEmpty { RichText(text: v.visual).padding(14).background(P.card, in: .rect(cornerRadius: 20)) }
                        if !v.error.isEmpty { Text(v.error).foregroundStyle(Color(hex: 0xfda4af)) }
                    }.multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(24)
                }.frame(maxHeight: 230).defaultScrollAnchor(.bottom)
                if let a = v.pending, owner { ActionCard(action: a) { v.clearPending($0) }.padding(.horizontal, 16) }
                Spacer(minLength: 8)
                controls.padding(.horizontal, 24).padding(.bottom, 16)
            }
            if owner && !session.unlocked { OwnerCallLock { v.stop(); dismiss() } }
        }.foregroundStyle(P.snow).environment(\.colorScheme, .dark).onDisappear { v.stop() }
            .onChange(of: v.needsEmail) { _, n in if n { verify = true } }
            .sheet(isPresented: $verify, onDismiss: { v.emailDone(); if live && !LiveChat.shared.id.isEmpty { Task { await v.startLive() } } }) { LiveChatScreen(forVoice: true) }
            .onChange(of: v.phase) { _, p in if p == .speaking || p == .listening { Feel.tap() } }
    }
    @ViewBuilder private var controls: some View {
        if live {
            HStack(spacing: 18) {
                if [.idle, .failed].contains(v.phase) { BigButton("Start talking", icon: "mic.fill") { Task { await v.startLive() } } } else {
                    Button { v.muted.toggle(); Feel.tap() } label: { Label(T(v.muted ? "Unmute" : "Mute"), systemImage: v.muted ? "mic.slash.fill" : "mic.fill") }.buttonStyle(SoftStyle())
                    Button { v.stop() } label: { Label(T("End"), systemImage: "phone.down.fill") }.buttonStyle(BigStyle(fill: Color(hex: 0xbe123c), ink: .white))
                }
            }
        } else {
            Circle().fill(holding ? P.glow : P.tint).frame(width: 96, height: 96).overlay { Image(systemName: "mic.fill").font(.system(size: 36)).foregroundStyle(P.on) }.scaleEffect(holding ? 1.12 : 1).animation(.spring(duration: 0.25), value: holding)
                .gesture(Finger(changed: { _ in if !holding { holding = true; Task { await v.press() } } }, ended: { _, _ in holding = false; Task { await v.release() } }))
                .accessibilityElement().accessibilityLabel(T("Hold to talk")).accessibilityAddTraits(.isButton)
                .accessibilityAction { holding.toggle(); let h = holding; Task { if h { await v.press() } else { await v.release() } } }
        }
    }
}

struct HexRings: View {
    let level: Double; let phase: VoiceEngine.Phase
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        TimelineView(.animation(paused: calm || phase == .idle || phase == .failed)) { t in
            let s = t.date.timeIntervalSinceReferenceDate, e = phase == .speaking ? 0.5 + 0.35 * sin(s * 5) : phase == .thinking ? 0.3 : level
            ZStack {
                ForEach(0..<5, id: \.self) { i in
                    let d = Double(i)
                    HexOutline().stroke(P.glow.opacity(0.75 - d * 0.14), style: .init(lineWidth: 5 - d * 0.7, lineJoin: .round))
                        .frame(width: 110 + d * 38, height: 132 + d * 45.6).scaleEffect(1 + e * 0.05 * d * (1 + 0.5 * sin(s * 3 - d))).rotationEffect(.degrees(phase == .thinking ? s * 18 * (i % 2 == 0 ? 1 : -1) : 0))
                }
                BrandGlyph(size: 96, color: P.glow).scaleEffect(1 + e * 0.08)
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }.accessibilityHidden(true)
    }
}
