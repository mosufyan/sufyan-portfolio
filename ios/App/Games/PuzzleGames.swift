import SwiftUI

/// Layout every round-based puzzle shares: content, an explanation after answering, and one main button.
struct RoundShell<Content: View>: View {
    let m: GameModel; let title: String; var sub: String?; let main: String; var ready = true; let act: () -> Void
    @ViewBuilder var content: Content
    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(alignment: .top, spacing: 14) {
                        VStack(alignment: .leading, spacing: 6) { Text(T(title)).font(.title2.bold()); if let sub { Text(T(sub)).font(.subheadline).opacity(0.9) } }
                        Spacer(minLength: 0)
                        GameArt(id: m.info.id, small: true).frame(width: 84, height: 84).clipShape(.rect(cornerRadius: 24))
                    }
                    content
                    if let l = m.s.lesson.text { Label(T(l), systemImage: "lightbulb.fill").labelStyle(TopLabel()).padding(16).frame(maxWidth: .infinity, alignment: .leading).background(m.info.glow.opacity(0.18), in: .rect(cornerRadius: 20)).transition(.move(edge: .bottom).combined(with: .opacity)) }
                }.padding(18)
            }.scrollDismissesKeyboard(.interactively)
            Button(T(m.s.revealed.bool ? "Next" : main)) { act() }.buttonStyle(BigStyle(fill: m.info.glow, ink: P.night)).disabled(!ready && !m.s.revealed.bool).padding(.horizontal, 18).padding(.vertical, 10)
        }.animation(.snappy(duration: 0.25), value: m.s.revealed.bool).animation(.snappy(duration: 0.25), value: m.s.index.int)
    }
}
private func verdict(_ ok: Bool) { ok ? Feel.good() : Feel.bad(); Sound.shared.play(ok ? 520 : 220, to: ok ? 880 : 130, ms: 180) }
private extension View { func slab(_ on: Bool = false, _ c: Color = .white) -> some View { padding(14).frame(maxWidth: .infinity, alignment: .leading).background(on ? c.opacity(0.28) : .white.opacity(0.09), in: .rect(cornerRadius: 20)).overlay(RoundedRectangle(cornerRadius: 20).stroke(on ? c : .white.opacity(0.14), lineWidth: on ? 2 : 1)) } }

struct ScaleBoard: View {
    let m: GameModel
    private static let col: [String: UInt32] = ["cdn": 0x8b72f0, "lb": 0x22b8d6, "app": 0x2bc48a, "cache": 0xef5350, "queue": 0x3b82f6, "db": 0xf5b01f, "replica": 0xf59e0b]
    var body: some View {
        let s = m.s, parts = s.parts.array, cost = s.cost.double, budget = max(1, s.info.budget.double), r = s.result
        VStack(spacing: 10) {
            Text(T(s.info.blurb.string)).font(.subheadline).multilineTextAlignment(.center).padding(.horizontal, 20)
            TimelineView(.animation) { t in Canvas { c, z in scene(c, z, parts, t.date.timeIntervalSinceReferenceDate, r) } }.frame(maxHeight: .infinity).accessibilityElement().accessibilityLabel(parts.filter { $0.count.int > 0 }.map { "\($0.count.int) \($0.label.string)" }.joined(separator: ", "))
            if r.exists { Label(r.passed.bool ? T("It held") + ": p99 \(r.p99.int) ms, +\(s.gained.int)" : T(r.hint.string), systemImage: r.passed.bool ? "checkmark.circle.fill" : "flame.fill").font(.headline).foregroundStyle(Color(hex: r.passed.bool ? 0x6ee7b7 : 0xfda4af)).padding(.horizontal, 20) }
            VStack(spacing: 12) {
                HStack { Text(T("Budget")); Spacer(); Text(verbatim: "\(Int(cost)) / \(Int(budget))").monospacedDigit() }.font(.subheadline.weight(.semibold))
                Capsule().fill(.white.opacity(0.16)).frame(height: 9).overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(LinearGradient(colors: [Color(hex: 0x2bd48f), Color(hex: 0xfbbf24)], startPoint: .leading, endPoint: .trailing)).frame(width: g.size.width * min(1, cost / budget)) } }
                ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(parts, id: \.kind.string) { part($0) } } }.scrollIndicators(.hidden)
                Button(T(s.result.passed.bool ? "Next level" : "Send the traffic")) { if s.result.passed.bool { m.act("next") } else { m.act("run"); verdict(m.s.result.passed.bool) } }.buttonStyle(BigStyle(fill: m.info.glow, ink: P.night))
            }.padding(16).background(.white.opacity(0.07), in: .rect(cornerRadius: 28)).padding(.horizontal, 12).padding(.bottom, 8)
        }
    }
    private func part(_ p: JSON) -> some View {
        VStack(spacing: 4) {
            Canvas { c, z in Art.cube(c, .init(x: z.width / 2, y: z.height / 2 - 3), 30, Color(hex: Self.col[p.kind.string] ?? 0x22b8d6)) }.frame(width: 44, height: 34)
            Text(verbatim: p.label.string).font(.caption.weight(.semibold)).lineLimit(1)
            Text(verbatim: "\(p.cost.int)").font(.caption.weight(.bold)).foregroundStyle(Color(hex: 0xfbbf24))
            HStack(spacing: 0) {
                Button(T("Remove") + " " + p.label.string, systemImage: "minus") { m.act("remove", ["kind": p.kind.string]); Feel.tick() }.disabled(p.remove.exists)
                Text(verbatim: "\(p.count.int)").font(.headline.monospacedDigit()).frame(minWidth: 16)
                Button(T("Add") + " " + p.label.string, systemImage: "plus") { m.act("add", ["kind": p.kind.string]); Feel.tap(); Sound.shared.play(420, to: 560, ms: 60) }.disabled(p.add.exists)
            }.labelStyle(IconBox()).font(.headline)
        }.padding(.top, 8).background(.white.opacity(0.09), in: .rect(cornerRadius: 18))
    }
    private func scene(_ c: GraphicsContext, _ z: CGSize, _ parts: [JSON], _ t: Double, _ r: JSON) {
        let n = Dictionary(uniqueKeysWithValues: parts.map { ($0.kind.string, $0.count.int) }), hot = Set(r.overloaded.strings)
        let rows: [[(String, Int)]] = [[("cdn", n["cdn"] ?? 0)], [("lb", n["lb"] ?? 0)], [("app", n["app"] ?? 0)], [("cache", n["cache"] ?? 0), ("queue", n["queue"] ?? 0), ("db", n["db"] ?? 0), ("replica", n["replica"] ?? 0)]].map { $0.filter { $0.1 > 0 } }.filter { !$0.isEmpty }
        let h = z.height / CGFloat(rows.count); var at: [[(CGPoint, String)]] = []
        for (i, row) in rows.enumerated() { let flat = row.flatMap { k in (0..<k.1).map { _ in k.0 } }, w = z.width / CGFloat(flat.count + 1); at.append(flat.enumerated().map { (CGPoint(x: w * CGFloat($0.offset + 1), y: h * (CGFloat(i) + 0.45)), $0.element) }) }
        for i in 0..<max(0, at.count - 1) { for a in at[i] { for b in at[i + 1] { var p = Path(); p.move(to: .init(x: a.0.x, y: a.0.y + 14)); p.addLine(to: .init(x: b.0.x, y: b.0.y - 14)); c.stroke(p, with: .color(Color(hex: i == at.count - 2 ? 0xfbbf24 : 0x67e8f9, 0.75)), style: .init(lineWidth: 2.4, lineCap: .round, dash: [3, 8], dashPhase: -t * 34)) } } }
        for row in at { var seen: Set<String> = []; let w = min(58, z.width / CGFloat(row.count + 1) * 0.86); for (p, k) in row { if hot.contains(k) || (k == "replica" && hot.contains("db")) { Art.glow(c, p, w * 1.1, Color(hex: 0xff3b4e), 0.8) }; Art.cube(c, p, w, Color(hex: Self.col[k] ?? 0x22b8d6)); if seen.insert(k).inserted || row.count < 5 { c.draw(Text(verbatim: parts.first { $0.kind.string == k }?.label.string ?? k).font(.caption.weight(.bold)).foregroundStyle(.white), at: .init(x: p.x, y: p.y + w * 0.82)) } } }
    }
}

struct TechleBoard: View {
    let m: GameModel
    @State private var word = ""
    @State private var shake = 0
    @State private var note = ""
    private static let col: [String: UInt32] = ["correct": 0x22a565, "present": 0xd9980f, "absent": 0x46546e]
    var body: some View {
        let s = m.s, g = s.guesses.strings
        VStack(spacing: 12) {
            Spacer(minLength: 0)
            VStack(spacing: 8) { ForEach(0..<6, id: \.self) { r in HStack(spacing: 8) { ForEach(0..<5, id: \.self) { i in
                let w = r < g.count ? g[r] : r == g.count ? word : "", ch = i < w.count ? String(Array(w)[i]).uppercased() : "", st = r < g.count ? s.rows[r][i].string : ""
                let c = Self.col[st].map { Color(hex: $0) } ?? Color(hex: 0x141c2e)
                Text(verbatim: ch).font(.system(size: 30, weight: .heavy)).frame(maxWidth: 60, maxHeight: 60).aspectRatio(1, contentMode: .fit)
                    .background { ZStack { RoundedRectangle(cornerRadius: 14).fill(Art.shade(c, -0.4)).offset(y: 4); RoundedRectangle(cornerRadius: 14).fill(c.gradient); RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(st.isEmpty ? (ch.isEmpty ? 0.12 : 0.45) : 0.2)) } }
                    .rotation3DEffect(.degrees(st.isEmpty ? 0 : 360), axis: (1, 0, 0)).animation(.spring(duration: 0.5).delay(Double(i) * 0.09), value: st)
                    .accessibilityLabel(ch.isEmpty ? T("Empty") : ch + (st.isEmpty ? "" : ", " + T(st == "correct" ? "right place" : st == "present" ? "in the word" : "not in the word")))
            } }.modifier(Shake(n: r == g.count ? CGFloat(shake) : 0)) } }.padding(.horizontal, 36)
            Text(T(note)).font(.headline).frame(minHeight: 24)
            Spacer(minLength: 0)
            VStack(spacing: 7) { ForEach(["qwertyuiop", "asdfghjkl", "⏎zxcvbnm⌫"], id: \.self) { row in HStack(spacing: 5) { ForEach(Array(row), id: \.self) { k in key(String(k), s) } }.padding(.horizontal, row.count == 9 && row.first == "a" ? 18 : 0) } }.padding(.horizontal, 6).padding(.bottom, 10)
        }.environment(\.layoutDirection, .leftToRight)
    }
    private func key(_ k: String, _ s: JSON) -> some View {
        let special = k == "⏎" || k == "⌫", st = s["keys"][k].text ?? s["keys"][k.uppercased()].string
        return QuickKey(again: k == "⌫") { tap(k) } face: {
            Group { if k == "⏎" { Text(T("Enter")).font(.footnote.bold()) } else if k == "⌫" { Image(systemName: "delete.left") } else { Text(verbatim: k.uppercased()).font(.title3.bold()) } }
                .foregroundStyle(special ? P.night : .white.opacity(st == "absent" ? 0.45 : 1)).frame(maxWidth: special ? 54 : .infinity, minHeight: 52)
                .background(special ? Color(hex: 0xe8eef7) : st == "absent" ? Color(hex: 0x1a2336) : Self.col[st].map { Color(hex: $0) } ?? Color(hex: 0x3b4964), in: .rect(cornerRadius: 10))
        }.accessibilityLabel(k == "⌫" ? T("Delete") : k == "⏎" ? T("Enter") : k.uppercased())
    }
    private func tap(_ k: String) {
        Feel.tick(); note = ""
        if k == "⌫" { word = String(word.dropLast()) } else if k != "⏎" { if word.count < 5 { word += k } } else {
            let n = m.s.guesses.strings.count
            m.act("guess", ["word": word]); if m.s.guesses.strings.count == n { m.act("guess", ["word": word.uppercased()]) }
            if m.s.guesses.strings.count == n { note = word.count < 5 ? "Five letters, please" : "Not in the word list"; withAnimation(.linear(duration: 0.35)) { shake += 1 }; Feel.bad(); return }
            word = ""; Sound.shared.play(440, to: 660, ms: 120)
            if m.s.daily.bool { UserDefaults.standard.set(JSON(["number": m.s.number.int, "guesses": m.s.guesses.strings, "done": m.s.over.bool]).encoded, forKey: "techle") }
        }
    }
}
struct Shake: GeometryEffect { var n: CGFloat; var animatableData: CGFloat { get { n } set { n = newValue } }; func effectValue(size: CGSize) -> ProjectionTransform { ProjectionTransform(CGAffineTransform(translationX: sin(n * .pi * 6) * 8, y: 0)) } }

struct PhishBoard: View {
    let m: GameModel
    @State private var drag = CGSize.zero
    private static let kinds: [String: (String, String, UInt32)] = ["email": ("Email", "envelope.fill", 0x2563eb), "sms": ("Text message", "message.fill", 0x2563eb), "url": ("Web address", "globe", 0x0891b2), "ai-prompt": ("AI assistant", "sparkles", 0x7c3aed), "oauth-consent": ("App permission", "person.badge.key.fill", 0x0f766e), "qr": ("QR code", "qrcode", 0x475569), "invoice": ("Invoice", "doc.text.fill", 0xb45309), "mfa-push": ("Sign-in request", "lock.iphone", 0xbe123c)]
    var body: some View {
        let s = m.s, k = Self.kinds[s.kind.string] ?? ("Message", "envelope.fill", 0x2563eb), asked = s.phase.string == "question", f = s.fields
        VStack(spacing: 14) {
            ZStack {
                ForEach(1..<3, id: \.self) { i in RoundedRectangle(cornerRadius: 34).fill(Color(hex: 0x9aa7c7, 0.55 - Double(i) * 0.2)).padding(.horizontal, CGFloat(i) * 16 + 14).offset(y: CGFloat(i) * -11) }
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 12) { Image(systemName: k.1).font(.title3).foregroundStyle(.white).frame(width: 48, height: 48).background(Color(hex: k.2).gradient, in: .circle); VStack(alignment: .leading) { seg(f.from).font(.headline); Text(T(k.0)).font(.subheadline).foregroundStyle(Color(hex: 0x52607a)) } }
                        if f.context.exists { seg(f.context).font(.subheadline).foregroundStyle(Color(hex: 0x52607a)) }
                        if f.subject.exists { seg(f.subject).font(.title3.bold()) }
                        if f.body.exists { seg(f.body).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color(hex: 0xe6ebf5), in: .rect(cornerRadius: 18)) }
                        ForEach(Array(s.scopes.array.enumerated()), id: \.offset) { _, x in HStack(alignment: .firstTextBaseline) { Image(systemName: "checkmark.circle"); seg(x) } }
                        if f.url.exists { seg(f.url).font(.system(.subheadline, design: .monospaced)).foregroundStyle(Color(hex: 0x1d4ed8)) }
                        if f.cta.exists { seg(f.cta).font(.headline).foregroundStyle(.white).padding(.horizontal, 18).padding(.vertical, 10).background(Color(hex: k.2), in: .capsule) }
                        if s.reveal.exists {
                            Divider()
                            ForEach(Array(s.reveal.tells.array.enumerated()), id: \.offset) { _, x in Label(T(x.reason.string), systemImage: "exclamationmark.magnifyingglass").font(.subheadline) }
                            Text(T(s.reveal.lesson.string)).font(.subheadline.weight(.semibold))
                        }
                    }.padding(22).foregroundStyle(Color(hex: 0x0b1220))
                }.background(.white, in: .rect(cornerRadius: 34)).clipShape(.rect(cornerRadius: 34))
                    .overlay { if asked && abs(drag.width) > 24 { RoundedRectangle(cornerRadius: 34).stroke(Color(hex: drag.width < 0 ? 0xe11d48 : 0x10b981), lineWidth: 6) } }
                    .padding(.horizontal, 14).offset(x: drag.width).rotationEffect(.degrees(asked ? Double(drag.width / 22) : 0)).id(s.index.int)
                    .transition(.asymmetric(insertion: .scale(scale: 0.92).combined(with: .opacity), removal: .opacity))
                    .simultaneousGesture(DragGesture(minimumDistance: 20).onChanged { if asked && abs($0.translation.width) > abs($0.translation.height) { drag = $0.translation } }.onEnded { v in if asked && drag != .zero && (abs(v.translation.width) > 110 || (abs(v.translation.width) > 40 && abs(v.predictedEndTranslation.width) > 240 && v.translation.width * v.predictedEndTranslation.width > 0)) { pick(v.translation.width < 0 ? "phish" : "legit") }; withAnimation(.spring) { drag = .zero } })
            }.padding(.top, 24).environment(\.colorScheme, .light)
            if let r = s.results.array.last, !asked { Label(T(r.correct.bool ? "Right" : "Not quite") + ". " + T(s.reveal.verdict.string == "phish" ? "It is a phish." : "It is legit."), systemImage: r.correct.bool ? "checkmark.circle.fill" : "xmark.circle.fill").font(.title3.bold()).foregroundStyle(Color(hex: r.correct.bool ? 0x6ee7b7 : 0xfda4af)) }
            Group {
                if asked { HStack(spacing: 12) { Button(T("Phish")) { pick("phish") }.buttonStyle(BigStyle(fill: Color(hex: 0xd11d48), ink: .white)); Button(T("Legit")) { pick("legit") }.buttonStyle(BigStyle(fill: Color(hex: 0x10b981), ink: P.night)) } }
                else { Button(T("Next")) { withAnimation(.spring) { m.act("next") } }.buttonStyle(BigStyle(fill: m.info.glow, ink: P.night)) }
            }.padding(.horizontal, 18)
            Text(T(asked ? "Swipe the card, or tap" : " ")).font(.subheadline).opacity(0.9).padding(.bottom, 8)
        }
    }
    private func pick(_ c: String) { m.act("answer", ["choice": c]); verdict(m.s.results.array.last?.correct.bool ?? false) }
    private func seg(_ a: JSON) -> Text { Text(a.array.reduce(into: AttributedString()) { o, x in var p = AttributedString(x["text"].string); if !x.tells.array.isEmpty { p.backgroundColor = Color(hex: 0xfde047) }; o += p }) }
}

struct TraceBoard: View {
    let m: GameModel
    var body: some View {
        let s = m.s, top = s.spans.array.map(\.ms.double).max() ?? 1
        RoundShell(m: m, title: s.title.string, sub: "Tap the span that caused it.", main: "Pick a span", ready: false) { m.act("next") } content: {
            ForEach(Array(s.spans.array.enumerated()), id: \.element.id.string) { i, x in
                let hit = s.causeId.text == x.id.string, wrong = s.picked.string == x.id.string && !hit, c = Color(hex: hit ? 0xfbbf24 : x.status.string == "error" ? 0xff5a6a : [0x22b8d6, 0x8b72f0, 0x3b82f6, 0x2bc48a, 0xec4899][i % 5])
                Button { m.act("pick", ["id": x.id.string]); verdict(m.s.revealed.bool) } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack { Text(verbatim: x.service.string).font(.headline); if x.status.string != "ok" { Image(systemName: x.status.string == "error" ? "xmark.octagon.fill" : "tortoise.fill").foregroundStyle(c) }; Spacer(); Text(verbatim: "\(x.ms.int) ms").font(.headline.monospacedDigit()) }
                        Text(verbatim: x.name.string).font(.subheadline).opacity(0.9)
                        Capsule().fill(.white.opacity(0.1)).frame(height: 12).overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(c.gradient).frame(width: max(12, g.size.width * x.ms.double / top)).shadow(color: c.opacity(0.7), radius: 6) } }
                    }.slab(hit || wrong, hit ? Color(hex: 0xfbbf24) : Color(hex: 0xff5a6a))
                }.buttonStyle(.plain).allowsHitTesting(!s.revealed.bool).padding(.leading, CGFloat(min(i, 4)) * 6)
            }
        }
    }
}

struct QueryBoard: View {
    let m: GameModel
    var body: some View {
        let s = m.s, on = s.selected.strings
        RoundShell(m: m, title: s.question.string, sub: "Choose filters until only the right rows stay lit.", main: "Run the query", ready: !on.isEmpty) { if s.revealed.bool { m.act("next") } else { m.act("check"); verdict(m.s.lastCorrect.bool) } } content: {
            VStack(spacing: 0) { ForEach(s.rows.array, id: \.id.string) { r in
                HStack(spacing: 8) {
                    Circle().fill(r.match.bool ? m.info.glow : .white.opacity(0.2)).frame(width: 9, height: 9)
                    Text(verbatim: r.user.string).frame(maxWidth: .infinity, alignment: .leading); Text(verbatim: r.host.string).frame(maxWidth: .infinity, alignment: .leading); Text(verbatim: r.action.string).frame(maxWidth: .infinity, alignment: .leading); Text(verbatim: r.result.string).foregroundStyle(Color(hex: r.result.string == "fail" ? 0xfda4af : 0x6ee7b7)).frame(width: 34); Text(verbatim: String(format: "%02d:00", r.hour.int)).frame(width: 46)
                }.font(.system(.footnote, design: .monospaced)).lineLimit(1).minimumScaleFactor(0.6).padding(.horizontal, 12).frame(minHeight: 36).background(r.match.bool ? m.info.glow.opacity(0.3) : .clear).opacity(r.match.bool || on.isEmpty ? 1 : 0.5).accessibilityElement(children: .combine).accessibilityValue(r.match.bool ? T("Selected") : "")
            } }.background(.white.opacity(0.07), in: .rect(cornerRadius: 20)).clipShape(.rect(cornerRadius: 20)).environment(\.layoutDirection, .leftToRight)
            Wrap { ForEach(s.chips.array, id: \.id.string) { c in let x = on.contains(c.id.string); Button(c.label.string) { m.act("toggle", ["id": c.id.string]); Feel.tick() }.font(.system(.subheadline, design: .monospaced).weight(.semibold)).foregroundStyle(x ? P.night : .white).padding(.horizontal, 14).frame(minHeight: 44).background(x ? m.info.glow : .white.opacity(0.14), in: .capsule).accessibilityAddTraits(x ? .isSelected : []) } }.allowsHitTesting(!s.revealed.bool)
            if s.lastCorrect.exists && !s.lastCorrect.bool { Label(T("Not the right rows yet."), systemImage: "xmark.circle.fill").foregroundStyle(Color(hex: 0xfda4af)) }
        }
    }
}

struct PrivilegeBoard: View {
    let m: GameModel
    var body: some View {
        let s = m.s, on = s.granted.strings, v = s.verdict.string
        RoundShell(m: m, title: s.job.string, sub: "Grant only what this job needs.", main: "Grant access", ready: !on.isEmpty) { if s.revealed.bool { m.act("next") } else { m.act("submit"); verdict(m.s.verdict.string == "exact") } } content: {
            ForEach(s.permissions.array, id: \.id.string) { p in let x = on.contains(p.id.string)
                Button { m.act("toggle", ["id": p.id.string]); Feel.tick() } label: { HStack(spacing: 14) { Image(systemName: "key.fill").font(.title3).rotationEffect(.degrees(x ? 90 : 0)).foregroundStyle(x ? m.info.glow : .white.opacity(0.6)); Text(verbatim: p.label.string).font(.system(.body, design: .monospaced)); Spacer(); Image(systemName: x ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(x ? m.info.glow : .white.opacity(0.5)) }.slab(x, m.info.glow) }.buttonStyle(.plain).accessibilityAddTraits(x ? .isSelected : []).allowsHitTesting(!s.revealed.bool)
            }
            if !v.isEmpty && v != "exact" { Label(T(v == "missing" ? "The job is missing something it needs." : v == "extra" ? "That is more access than it needs." : "Something is missing, and something is extra."), systemImage: "xmark.circle.fill").foregroundStyle(Color(hex: 0xfda4af)) }
        }
    }
}

struct RegexBoard: View {
    let m: GameModel
    @State private var text = ""
    @FocusState private var focus: Bool
    var body: some View {
        let s = m.s, hit = s.matched.strings
        RoundShell(m: m, title: s.prompt.string, sub: "Match the red lines only.", main: "Check the pattern", ready: !s.pattern.string.isEmpty) { if s.revealed.bool { m.act("next"); text = "" } else { m.act("check"); verdict(m.s.revealed.bool) } } content: {
            VStack(alignment: .leading, spacing: 2) { ForEach(s.lines.array, id: \.id.string) { l in let x = hit.contains(l.id.string), bad = l.bad.bool
                HStack(spacing: 10) { Image(systemName: x ? "checkmark.circle.fill" : "circle").foregroundStyle(x ? (bad ? Color(hex: 0x6ee7b7) : Color(hex: 0xfda4af)) : .white.opacity(0.4)); Text(verbatim: l["text"].string).font(.system(.footnote, design: .monospaced)).foregroundStyle(bad ? Color(hex: 0xfda4af) : .white.opacity(0.85)) }.frame(maxWidth: .infinity, minHeight: 36, alignment: .leading).padding(.horizontal, 12).background(x ? .white.opacity(0.12) : .clear, in: .rect(cornerRadius: 10)).accessibilityElement(children: .combine)
            } }.padding(8).background(.black.opacity(0.3), in: .rect(cornerRadius: 20)).environment(\.layoutDirection, .leftToRight)
            HStack(spacing: 4) { Text(verbatim: "/").opacity(0.6); TextField("", text: $text).focused($focus).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.asciiCapable).accessibilityLabel(T("Pattern")); Text(verbatim: "/").opacity(0.6) }.font(.system(.title3, design: .monospaced)).foregroundStyle(P.night).padding(.horizontal, 16).frame(minHeight: 56).background(.white, in: .rect(cornerRadius: 18)).environment(\.layoutDirection, .leftToRight).allowsHitTesting(!s.revealed.bool)
            Wrap(spacing: 6) { ForEach([".", "*", "+", "?", "\\d", "\\w", "\\s", "[", "]", "(", ")", "|", "^", "$"], id: \.self) { k in Button(k) { text += k; Feel.tick() }.font(.system(.body, design: .monospaced).bold()).frame(minWidth: 44, minHeight: 44).background(.white.opacity(0.14), in: .rect(cornerRadius: 12)) } }.foregroundStyle(.white)
            if let p = s.problem.text { Label(T(p), systemImage: "exclamationmark.circle.fill").foregroundStyle(Color(hex: 0xfda4af)) }
        }.onChange(of: text) { _, v in if v != m.s.pattern.string { m.act("pattern", ["text": String(v.prefix(m.s.max.int))]) } }.onChange(of: s.pattern.string) { _, p in if m.demo { text = p } }
    }
}

struct MergeBoard: View {
    let m: GameModel
    var body: some View {
        let s = m.s
        RoundShell(m: m, title: s.title.string, sub: "Choose the code that keeps both changes and passes the test.", main: "Pick a resolution", ready: false) { m.act("next") } content: {
            ZStack(alignment: .top) {
                HStack(alignment: .top, spacing: 10) { code("Ours", s.ours.string, Color(hex: 0x22b8d6)); code("Theirs", s.theirs.string, Color(hex: 0xf472b6)) }
                Image(systemName: "bolt.fill").font(.title2).foregroundStyle(Color(hex: 0xfde047)).shadow(color: Color(hex: 0xfde047), radius: 10).offset(y: 30).accessibilityHidden(true)
            }
            Label { Text(verbatim: s.testName.string).font(.system(.footnote, design: .monospaced)) } icon: { Image(systemName: s.revealed.bool ? "checkmark.seal.fill" : "testtube.2").foregroundStyle(Color(hex: 0x6ee7b7)) }
            ForEach(s.choices.array, id: \.id.string) { c in let mine = s.choice.string == c.id.string, ok = s.correct.bool
                Button { m.act("pick", ["id": c.id.string]); verdict(m.s.correct.bool) } label: { VStack(alignment: .leading, spacing: 8) { HStack { Text(T(c.label.string)).font(.headline); Spacer(); if mine && s.correct.exists { Image(systemName: ok ? "checkmark.circle.fill" : "xmark.circle.fill").foregroundStyle(Color(hex: ok ? 0x6ee7b7 : 0xfda4af)) } }; Text(verbatim: c.code.string).font(.system(.footnote, design: .monospaced)).frame(maxWidth: .infinity, alignment: .leading).environment(\.layoutDirection, .leftToRight) }.slab(mine && s.correct.exists, ok ? Color(hex: 0x34d399) : Color(hex: 0xff5a6a)) }.buttonStyle(.plain).allowsHitTesting(!s.revealed.bool)
            }
        }
    }
    private func code(_ t: String, _ c: String, _ k: Color) -> some View { VStack(alignment: .leading, spacing: 8) { Text(T(t)).font(.headline).foregroundStyle(k); Text(verbatim: c).font(.system(.caption, design: .monospaced)) }.padding(12).frame(maxWidth: .infinity, alignment: .leading).background(k.opacity(0.16), in: .rect(cornerRadius: 18)).overlay(RoundedRectangle(cornerRadius: 18).stroke(k, lineWidth: 1.5)).environment(\.layoutDirection, .leftToRight) }
}

struct RecallBoard: View {
    let m: GameModel
    var body: some View {
        let s = m.s, kept = s.kept.strings
        RoundShell(m: m, title: s.question.string, sub: "Keep only the passages that help answer it.", main: "Answer with these", ready: !kept.isEmpty) { if s.revealed.bool { m.act("next") } else { m.act("submit"); verdict(m.s.correct.bool) } } content: {
            ForEach(s.passages.array, id: \.id.string) { p in let x = kept.contains(p.id.string)
                Button { m.act("toggle", ["id": p.id.string]); Feel.tick() } label: {
                    HStack(alignment: .top, spacing: 12) { Image(systemName: x ? "tray.full.fill" : "doc.text").font(.title3).foregroundStyle(x ? m.info.glow : .white.opacity(0.6)); VStack(alignment: .leading, spacing: 8) { Text(T(p["text"].string)); HStack(spacing: 6) { Text(T(x ? "Keep" : "Reject")).font(.footnote.weight(.bold)).foregroundStyle(x ? m.info.glow : .white.opacity(0.75)); if p.support.exists { Text(T(p.support.bool ? "It helps" : "It does not help")).font(.footnote).foregroundStyle(Color(hex: p.support.bool ? 0x6ee7b7 : 0xfda4af)) } } }; Spacer(minLength: 0) }.slab(x, m.info.glow)
                }.buttonStyle(.plain).accessibilityAddTraits(x ? .isSelected : []).allowsHitTesting(!s.revealed.bool)
            }
            if s.correct.exists && !s.correct.bool && !s.revealed.bool { Label(T("Some of these do not support the answer, or one is missing."), systemImage: "xmark.circle.fill").foregroundStyle(Color(hex: 0xfda4af)) }
        }
    }
}

struct CtfBoard: View {
    let m: GameModel
    @State private var log: [[(String, String)]] = []
    @State private var text = ""
    @State private var seen = ""
    @FocusState private var focus: Bool
    private static let tone: [String: UInt32] = ["out": 0xd5deea, "muted": 0x93a3b8, "dir": 0x67e8f9, "user": 0x6ee7b7, "cmd": 0xffffff, "err": 0xfda4af, "good": 0x4ade80, "warn": 0xfbbf24, "title": 0x4ade80]
    var body: some View {
        let s = m.s
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 12) { Image(systemName: "flag.fill").font(.title).foregroundStyle(m.info.glow).symbolEffect(.bounce, value: s.solved.int); VStack(alignment: .leading, spacing: 2) { Text(T(s.title.string)).font(.headline); Text(T(s.objective.string)).font(.subheadline).opacity(0.92) }; Spacer(minLength: 0); Text(verbatim: "+\(s.value.int)").font(.headline.monospacedDigit()).foregroundStyle(m.info.glow) }.padding(14).background(.white.opacity(0.08), in: .rect(cornerRadius: 20)).padding(.horizontal, 14)
            ScrollView { LazyVStack(alignment: .leading, spacing: 5) { ForEach(Array(log.enumerated()), id: \.offset) { _, l in Text(l.reduce(into: AttributedString()) { o, x in var p = AttributedString(x.0); p.foregroundColor = Color(hex: Self.tone[x.1] ?? 0xd5deea); o += p }) } }.font(.system(.footnote, design: .monospaced)).frame(maxWidth: .infinity, alignment: .leading).padding(14).textSelection(.enabled) }.defaultScrollAnchor(.bottom).background(.black.opacity(0.45), in: .rect(cornerRadius: 20)).padding(.horizontal, 14)
            ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(["ls -la", "pwd", "cd ", "cat ", "grep ", "find . ", "hint", "help", "submit "], id: \.self) { c in Button(c) { if c.hasSuffix(" ") { text += c; focus = true } else { run(c) } }.font(.system(.subheadline, design: .monospaced).bold()).padding(.horizontal, 14).frame(minHeight: 44).background(.white.opacity(0.14), in: .capsule) } } }.foregroundStyle(m.info.glow).scrollIndicators(.hidden).contentMargins(.horizontal, 14)
            HStack(spacing: 8) {
                Text(verbatim: s.cwd.string + " $").foregroundStyle(m.info.glow).lineLimit(1)
                TextField("", text: $text).focused($focus).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.asciiCapable).submitLabel(.go).onSubmit { run(text); text = ""; focus = true }.accessibilityLabel(T("Command"))
                Button(T("Complete"), systemImage: "arrow.right.to.line") { let r = Core.shared.act(m.info.id, "complete", ["text": text]); if let v = r.value.text { text = v }; Feel.tick() }.labelStyle(IconBox(size: 44))
            }.font(.system(.body, design: .monospaced)).padding(.leading, 16).frame(minHeight: 52).background(.black.opacity(0.5), in: .capsule).padding(.horizontal, 14).padding(.bottom, 8)
        }.environment(\.layoutDirection, .leftToRight).onAppear { if log.isEmpty { add(m.s) } }.onChange(of: m.s) { _, n in if m.demo { add(n) } }
    }
    private func add(_ s: JSON) { if s.clear.bool { log = [] }; log += s.lines.array.map { $0.array.map { ($0["text"].string, $0.tone.string) } } }
    private func run(_ c: String) { guard !c.trimmingCharacters(in: .whitespaces).isEmpty else { return }; m.act("run", ["text": c, "now": m.now]); add(m.s); let e = m.s.event.string; if e == "solved" || e == "finished" { verdict(true) } else if e == "wrong" { verdict(false) } else { Feel.tick() } }
}
