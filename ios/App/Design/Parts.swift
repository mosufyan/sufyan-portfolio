import SwiftUI

// Shared pieces of the approved screens.

struct PillLabel: View {
    @Environment(\.isEnabled) private var on
    let c: ButtonStyleConfiguration
    let fill: Color
    let ink: Color
    var body: some View {
        c.label.font(.body.weight(.semibold)).multilineTextAlignment(.center)
            .foregroundStyle(on ? ink : P.sub)
            .frame(maxWidth: .infinity, minHeight: 50).padding(.horizontal, 14).padding(.vertical, 4)
            .background(on ? fill : P.raised, in: .capsule)
            .contentShape(.capsule)
            .scaleEffect(c.isPressed ? 0.97 : 1).animation(.snappy(duration: 0.18), value: c.isPressed)
    }
}
struct BigStyle: ButtonStyle {
    var fill: Color?
    var ink: Color?
    func makeBody(configuration c: Configuration) -> some View { PillLabel(c: c, fill: fill ?? P.tint, ink: ink ?? P.on) }
}
struct SoftStyle: ButtonStyle {
    var danger = false
    func makeBody(configuration c: Configuration) -> some View { PillLabel(c: c, fill: danger ? P.badSoft : P.soft, ink: danger ? P.bad : P.tint) }
}
struct PressStyle: ButtonStyle {
    func makeBody(configuration c: Configuration) -> some View { c.label.contentShape(.rect).background(c.isPressed ? P.line : .clear) }
}

/// An icon-only label whose whole box can be touched.
struct IconBox: LabelStyle {
    var size: CGFloat = 44
    func makeBody(configuration c: Configuration) -> some View { Label { c.title } icon: { c.icon.frame(width: size, height: size).contentShape(.rect) }.labelStyle(.iconOnly) }
}

/// Two buttons side by side, or stacked when the text is very large.
struct Pair<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var type
    @ViewBuilder var content: Content
    var body: some View {
        let l = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
        l { content }
    }
}

struct BigButton: View {
    let title: String; var icon: String?; var busy = false; var soft = false; let action: () -> Void
    init(_ t: String, icon: String? = nil, busy: Bool = false, soft: Bool = false, action: @escaping () -> Void) { title = t; self.icon = icon; self.busy = busy; self.soft = soft; self.action = action }
    var body: some View {
        let b = Button(action: action) {
            HStack(spacing: 8) { if busy { ProgressView().tint(P.sub) } else if let icon { Image(systemName: icon) }; Text(T(title)) }
        }.disabled(busy)
        if soft { b.buttonStyle(SoftStyle()) } else { b.buttonStyle(BigStyle()) }
    }
}

/// A rounded group of rows with hairlines between them.
struct Card<Content: View>: View {
    var title: String?
    var footer: String?
    @ViewBuilder var content: Content
    init(_ title: String? = nil, footer: String? = nil, @ViewBuilder content: () -> Content) { self.title = title; self.footer = footer; self.content = content() }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title { Text(T(title)).font(.headline).padding(.horizontal, 20).accessibilityAddTraits(.isHeader) }
            VStack(spacing: 0) {
                Group(subviews: content) { subs in
                    ForEach(subs) { s in
                        s
                        if s.id != subs.last?.id { Rectangle().fill(P.line).frame(height: 1).padding(.leading, 16) }
                    }
                }
            }.background(P.card).clipShape(.rect(cornerRadius: 26)).overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(P.line))
            if let footer { Text(T(footer)).font(.footnote).foregroundStyle(P.sub).padding(.horizontal, 20) }
        }.padding(.horizontal, 16)
    }
}

struct Row: View {
    @Environment(\.dynamicTypeSize) private var type
    let title: String; var sub: String?; var icon: String?; var value: String?; var chevron = true; var color: Color?; var action: (() -> Void)?
    init(_ title: String, sub: String? = nil, icon: String? = nil, value: String? = nil, chevron: Bool = true, color: Color? = nil, action: (() -> Void)? = nil) {
        self.title = title; self.sub = sub; self.icon = icon; self.value = value; self.chevron = chevron; self.color = color; self.action = action
    }
    var body: some View {
        if let action { Button(action: action) { label }.buttonStyle(PressStyle()) } else { label.accessibilityElement(children: .combine) }
    }
    private var label: some View {
        HStack(spacing: 12) {
            if let icon { Image(systemName: icon).font(.system(size: 18, weight: .medium)).foregroundStyle(color ?? P.tint).frame(width: 26).accessibilityHidden(true) }
            VStack(alignment: .leading, spacing: 2) {
                Text(T(title)).foregroundStyle(color ?? P.ink)
                if let sub, !sub.isEmpty { Text(T(sub)).font(.subheadline).foregroundStyle(P.sub) }
                if let value, type.isAccessibilitySize { Text(T(value)).foregroundStyle(P.sub) }
            }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
            if let value, !type.isAccessibilitySize { Text(T(value)).foregroundStyle(P.sub).monospacedDigit() }
            if action != nil && chevron { Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(P.sub).accessibilityHidden(true) }
        }.padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 52)
    }
}

struct Toggler: View {
    let title: String; var sub: String?; @Binding var on: Bool
    init(_ t: String, sub: String? = nil, on: Binding<Bool>) { title = t; self.sub = sub; _on = on }
    var body: some View {
        Toggle(isOn: $on) {
            VStack(alignment: .leading, spacing: 2) { Text(T(title)); if let sub { Text(T(sub)).font(.subheadline).foregroundStyle(P.sub) } }
        }.tint(P.tint).padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 56)
    }
}

struct Field: View {
    let title: String; @Binding var text: String; var content: UITextContentType?; var lines = 1
    @FocusState private var typing: Bool
    init(_ t: String, text: Binding<String>, content: UITextContentType? = nil, lines: Int = 1) { title = t; _text = text; self.content = content; self.lines = lines }
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(T(title)).font(.footnote).foregroundStyle(P.sub)
            TextField("", text: $text, axis: lines > 1 ? .vertical : .horizontal).lineLimit(lines > 1 ? lines...(lines * 3) : 1...1)
                .textContentType(content)
                .keyboardType(content == .emailAddress ? .emailAddress : content == .telephoneNumber ? .phonePad : content == .URL ? .URL : .default)
                .textInputAutocapitalization(content == .emailAddress || content == .URL ? .never : nil).autocorrectionDisabled(content != nil)
                .accessibilityLabel(T(title)).focused($typing)
        }.padding(.horizontal, 16).padding(.vertical, 11)
            // The whole row starts typing, not only the thin line of text.
            .contentShape(.rect).onTapGesture { typing = true }
    }
}

struct Notice: View {
    let text: String; var good = false
    init(_ t: String, good: Bool = false) { text = t; self.good = good }
    var body: some View {
        Label(T(text), systemImage: good ? "checkmark.circle.fill" : "exclamationmark.circle.fill").font(.subheadline)
            .foregroundStyle(good ? P.good : P.bad).frame(maxWidth: .infinity, alignment: .leading).padding(14)
            .background(good ? P.card : P.badSoft, in: .rect(cornerRadius: 18)).padding(.horizontal, 16)
            .onAppear { AccessibilityNotification.Announcement(T(text)).post() }
    }
}

struct Chips: View {
    let items: [String]; var selected: (String) -> Bool; var tap: (String) -> Void
    var body: some View {
        Wrap(spacing: 8) {
            ForEach(items, id: \.self) { i in
                let on = selected(i)
                Button(T(i)) { Feel.tick(); tap(i) }.font(.subheadline.weight(.semibold)).foregroundStyle(on ? P.on : P.ink)
                    .padding(.horizontal, 16).frame(minHeight: 44).background(on ? P.tint : P.raised, in: .capsule).accessibilityAddTraits(on ? .isSelected : [])
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Left-to-right wrapping rows.
struct Wrap: Layout {
    var spacing: CGFloat = 8
    private func rows(_ p: ProposedViewSize, _ s: Subviews) -> (CGSize, [CGRect]) {
        let w = p.width ?? 360
        var x: CGFloat = 0, y: CGFloat = 0, h: CGFloat = 0, out: [CGRect] = [], used: CGFloat = 0
        for v in s {
            var z = v.sizeThatFits(.unspecified)
            if z.width > w { z = v.sizeThatFits(ProposedViewSize(width: w, height: nil)) }
            if x + z.width > w + 0.5 { x = 0; y += h + spacing; h = 0 }
            out.append(CGRect(x: x, y: y, width: z.width, height: z.height))
            x += z.width + spacing; h = max(h, z.height); used = max(used, x - spacing)
        }
        return (CGSize(width: p.width ?? used, height: y + h), out)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { rows(proposal, subviews).0 }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (v, r) in zip(subviews, rows(ProposedViewSize(width: b.width, height: nil), subviews).1) {
            v.place(at: CGPoint(x: b.minX + r.minX, y: b.minY + r.minY), proposal: ProposedViewSize(r.size))
        }
    }
}

/// Standard scrolling screen.
struct Screen<Content: View>: View {
    var title: String; var intro: String?; var spacing: CGFloat = 24
    /// Set on the work sections: adds the section menu and the way to the next one.
    var section: Route?
    @ViewBuilder var content: Content
    init(_ title: String, intro: String? = nil, spacing: CGFloat = 24, section: Route? = nil, @ViewBuilder content: () -> Content) { self.title = title; self.intro = intro; self.spacing = spacing; self.section = section; self.content = content() }
    var body: some View {
        ScrollViewReader { go in
            ScrollView {
                VStack(alignment: .leading, spacing: spacing) {
                    if let intro { Text(T(intro)).foregroundStyle(P.sub).padding(.horizontal, 20) }
                    Group(subviews: content) { subs in ForEach(subs) { $0.rise() } }
                    if let section { NextUp(here: section).rise() }
                }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 4).padding(.bottom, 44).id("top")
            }
            .scrollDismissesKeyboard(.interactively).progressed()
            .background { PageBack() }.navigationTitle(T(title))
            .toolbar { if let section { ToolbarItem(placement: .topBarTrailing) { SectionMenu(here: section) { withAnimation { go.scrollTo("top", anchor: .top) } } } } }
        }
    }
}

struct H2: View {
    let t: String; var icon: String?; init(_ t: String, icon: String? = nil) { self.t = t; self.icon = icon }
    var body: some View { HStack(spacing: 10) { if let icon { Image(systemName: icon).font(.title3.weight(.semibold)).foregroundStyle(P.tint).accessibilityHidden(true) }; Text(T(t)).font(.title2.bold()) }.accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader) }
}

/// A labelled horizontal bar.
struct Meter: View {
    let label: String; let value: String; let part: Double; var color: Color?; var note: String?
    @State private var full = false
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) { Text(T(label)); Spacer(); Text(T(value)).foregroundStyle(P.sub).monospacedDigit() }
            Capsule().fill(P.raised).frame(height: 10).overlay(alignment: .leading) {
                GeometryReader { g in Capsule().fill(color ?? P.tint).frame(width: max(10, g.size.width * (full || calm ? min(1, max(0, part)) : 0))) }
            }.onSeen { withAnimation(.spring(duration: 1.1, bounce: 0.12).delay(0.1)) { full = true } }
            if let note { Text(T(note)).font(.footnote).foregroundStyle(P.sub) }
        }.accessibilityElement(children: .combine)
    }
}

/// Stages joined by a line, the last one filled: how the website draws a workflow.
struct Stages: View {
    let items: [(String, String)]
    @State private var reached = -1
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, s in
                let last = i == items.count - 1
                HStack(alignment: .top, spacing: 16) {
                    Circle().strokeBorder(P.tint, lineWidth: 2.5).background(Circle().fill(last || (reached >= i && !calm) ? P.tint : .clear)).frame(width: 24, height: 24).scaleEffect(reached == i && !calm ? 1.2 : 1).shadow(color: reached == i && !calm ? P.tint : .clear, radius: 7)
                    VStack(alignment: .leading, spacing: 2) { Text(T(s.0)).font(.headline); Text(T(s.1)).font(.subheadline).foregroundStyle(P.sub) }.padding(.bottom, last ? 0 : 22)
                }.background(alignment: .topLeading) { if !last { Rectangle().fill(P.tint.opacity(0.45)).frame(width: 2).padding(.leading, 11).padding(.top, 24) } }
                    .accessibilityElement(children: .combine)
            }
        }.animation(.spring(duration: 0.5, bounce: 0.4), value: reached)
            .onSeen { if !calm { Task { for i in items.indices { try? await Task.sleep(for: .milliseconds(420)); reached = i }; try? await Task.sleep(for: .milliseconds(700)); reached = items.count } } }
    }
}
