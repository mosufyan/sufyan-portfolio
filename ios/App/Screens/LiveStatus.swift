import SwiftUI

/// Which protections the server reports as running right now. Yes or no only, never a secret.
struct LiveStatus: View {
    @State private var now: JSON?
    @State private var failed = false
    @State private var open = false
    var body: some View {
        let all = Site.shared.raw.controls.array, ready = all.filter { now?.controls[$0.key.string].bool ?? false }.count
        VStack(alignment: .leading, spacing: 12) {
            if now != nil {
                Meter(label: "Live status", value: "\(ready)/\(all.count)", part: Double(ready) / Double(max(1, all.count))).padding(.horizontal, 20)
                Card {
                    ForEach(open ? all : Array(all.prefix(4)), id: \.key.string) { c in
                        let ok = now?.controls[c.key.string].bool ?? false
                        Row(c.label.string, sub: c.detail.string, icon: ok ? "checkmark.circle.fill" : "circle.dashed", value: ok ? "Ready" : "Off", color: ok ? nil : P.sub)
                    }
                    Row(open ? "Show less" : "Show all", chevron: false, color: P.tint) { withAnimation(.snappy) { open.toggle() } }
                }
            } else if failed {
                Card("Live status") { Row("The live status cannot be reached right now.", icon: "wifi.slash"); Row("Try again", icon: "arrow.clockwise", chevron: false) { Task { await load() } } }
            } else { ProgressView().frame(maxWidth: .infinity) }
        }.task { await load() }
    }
    private func load() async { failed = false; if let r = try? await API.shared.get("/api/status"), r.controls.exists { now = r } else { failed = true } }
}
