import SafariServices
import SwiftUI

struct Safari: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ v: SFSafariViewController, context: Context) {}
}

/// A bright scene with one message, for finished steps.
struct Done: View {
    let title: String; let text: String; var button = "Done"; let action: () -> Void
    @State private var pop = false
    var body: some View {
        VStack(spacing: 20) {
            ZStack { HexOutline().fill(P.soft); HexOutline().stroke(P.tint, style: .init(lineWidth: 10, lineJoin: .round)); Image(systemName: "checkmark").font(.system(size: 60, weight: .bold)).foregroundStyle(P.tint).symbolEffect(.bounce, value: pop) }
                .frame(width: 170, height: 204).scaleEffect(pop ? 1 : 0.7).animation(.spring(duration: 0.5, bounce: 0.4), value: pop).accessibilityHidden(true)
            Text(T(title)).font(.title.bold()).multilineTextAlignment(.center)
            Text(T(text)).foregroundStyle(P.sub).multilineTextAlignment(.center)
            BigButton(button, action: action)
        }.padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background { PageBack() }.onAppear { pop = true; Feel.good() }
    }
}

struct BookingScreen: View {
    @State private var url: URL?
    @State private var error = ""
    @State private var busy = false
    var body: some View {
        Gated(action: .booking) {
            ScrollView {
                VStack(spacing: 22) {
                    ZStack { HexOutline().stroke(P.tint, style: .init(lineWidth: 10, lineJoin: .round)); Image(systemName: "calendar").font(.system(size: 54, weight: .medium)).foregroundStyle(P.tint) }.frame(width: 160, height: 192).accessibilityHidden(true)
                    Text(T("Pick a time that suits you")).font(.title.bold()).multilineTextAlignment(.center)
                    Text(T("The calendar shows open times in your own time zone and emails you the invitation.")).foregroundStyle(P.sub).multilineTextAlignment(.center)
                    if !error.isEmpty { Notice(error) }
                    BigButton("See open times", icon: "calendar.badge.clock", busy: busy) { load() }
                }.padding(24)
            }.background { PageBack() }
        }.navigationTitle(T("Book a call")).navigationBarTitleDisplayMode(.inline)
            .fullScreenCover(isPresented: Binding { url != nil } set: { if !$0 { url = nil } }) { if let url { Safari(url: url).ignoresSafeArea() } }
    }
    private func load() {
        busy = true; error = ""
        Task {
            do {
                let r = try await API.shared.post("/api/booking-link", ["sessionReceipt": Gate.shared.receipt(.booking) ?? ""])
                guard let u = URL(string: r.url.string), u.scheme == "https" else { throw APIError(message: T("The calendar is not available right now. Send a message instead.")) }
                url = u; API.engagement("booking_click")
            } catch let e as APIError where e.expired { Gate.shared.set(.booking, nil) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}

struct MessageScreen: View {
    @State private var name = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var country = Core.shared.call("phone", "guessDefaultPhoneCountry").text ?? "US"
    @State private var subject = ""
    @State private var text = ""
    @State private var token = ""
    @State private var error = ""
    @State private var busy = false
    @State private var challenge: JSON?
    @State private var sent = false
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Group {
            if sent { Done(title: "Message sent", text: "It is in Mohammed's inbox. Replies come to your email.") { dismiss() } }
            else if let c = challenge { CodeEntry(email: c.maskedEmail.text ?? email, error: $error, busy: busy, token: $token, back: { challenge = nil }, resend: send, submit: verify) }
            else { form }
        }.navigationTitle(T("Send a message")).navigationBarTitleDisplayMode(.inline)
    }
    private var form: some View {
        Screen("Send a message") {
            Card { Field("Your name", text: $name, content: .name); Field("Your email", text: $email, content: .emailAddress); Field("Phone (optional)", text: $phone, content: .telephoneNumber)
                HStack { Text(T("Country code")); Spacer(); Picker(T("Country code"), selection: $country) { ForEach(Site.shared.raw.phoneCountries.array, id: \.code.string) { c in Text(verbatim: "\(c.label.string) \(c.dialCode.string)").tag(c.code.string) } }.labelsHidden() }.padding(.horizontal, 16).frame(minHeight: 52) }
            VStack(alignment: .leading, spacing: 10) {
                Text(T("What is it about?")).font(.headline).padding(.horizontal, 4)
                Chips(items: Self.presets.map(\.0), selected: { l in Self.presets.first { $0.0 == l }?.1 == subject }) { l in
                    guard let p = Self.presets.first(where: { $0.0 == l }) else { return }
                    subject = p.1
                    if text.isEmpty || Self.presets.contains(where: { $0.2 == text }) { text = p.2 }
                }
            }.padding(.horizontal, 16)
            Card(footer: "We email you a code first, so Mohammed can reply to the right person.") { Field("Your message", text: $text, lines: 5) }
            ReplyTimes()
            HumanCheck(token: $token)
            if !error.isEmpty { Notice(error) }
            BigButton("Send message", icon: "paperplane.fill", busy: busy) { send() }.disabled(name.count < 2 || !email.contains("@") || text.count < 10 || HumanCheck.waiting(token)).padding(.horizontal, 16)
        }
    }
    /// The website's four starting points. They are sent as written, in English.
    private static let presets = [
        ("Software Engineer Role", "Opportunity: Software Engineer — Security / Platform", "Hi Mohammed,\n\nWe are hiring for a Software Engineer role focused on security data platforms or multi-cloud systems and would love to connect regarding scope, timeline, and availability."),
        ("Security & AI Platforms", "Architecture Inquiry: Zero Trust & AI Data Platforms", "Hi Mohammed,\n\nI reviewed your Cisco Systems Inc. STO and multi-cloud security work and would like to discuss an enterprise architecture challenge involving security data pipelines or GenAI."),
        ("Advisory / Consulting", "Advisory & Cloud Governance Discussion", "Hi Mohammed,\n\nWe are looking for technical advisory on multi-cloud resilience, DevSecOps governance, or FinOps optimization."),
        ("Speaking / Reference", "Leadership Discussion / Technical Reference", "Hi Mohammed,\n\nReaching out regarding a technical panel, engineering leadership roundtable, or reference conversation.")]
    private func send() {
        let number = Core.shared.call("phone", "validateAndNormalizePhone", phone, country)
        if !phone.trimmingCharacters(in: .whitespaces).isEmpty && !number.valid.bool { error = T(number.reason.text ?? "Check the phone number."); Feel.bad(); return }
        let phone = number.normalizedE164.string
        let token = token; self.token = ""
        run {
            let r = try await API.shared.post("/api/contact", API.context.merging(["name": name, "email": email, "phone": phone, "subject": subject.isEmpty ? T("A message from the app") : subject, "message": text, "turnstileToken": token]) { _, b in b })
            if r.status.string == "otp_required" || r.challengeId.exists { challenge = r } else { sent = true }
        }
    }
    private func verify(_ code: String) {
        run { try await API.shared.post("/api/contact-verify-otp", ["challengeId": challenge!.challengeId.string, "challengeToken": challenge!.challengeToken.string, "code": code]); sent = true }
    }
    private func run(_ f: @escaping () async throws -> Void) {
        busy = true; error = ""
        Task { do { try await f() } catch { self.error = error.localizedDescription; Feel.bad() }; busy = false }
    }
}

struct RoleFitScreen: View {
    @State private var job = ""
    @State private var result: JSON?
    @State private var busy = false
    @State private var error = ""
    @State private var token = ""
    private static let example = "Senior Software Engineer, Security Data Platforms. Build Python services and Databricks pipelines for security teams. Run workloads on Kubernetes and AWS. Own CI/CD, monitoring and on-call. Experience with Go and Terraform is a plus."
    var body: some View {
        Group { if let result { report(result) } else { Gated(action: .rolefit) { form } } }.navigationTitle(T("Check role fit")).navigationBarTitleDisplayMode(.inline)
    }
    private var form: some View {
        Screen("Check role fit", intro: "Paste a job description. You get an honest match against Mohammed's published work, gaps included.") {
            Card { Field("Job description", text: $job, lines: 9) }
            HStack { PasteButton(payloadType: String.self) { s in if let t = s.first { job = String(t.prefix(8000)) } }.buttonBorderShape(.capsule); Button(T("Use an example")) { job = Self.example }.frame(minHeight: 44); Spacer(); Text(verbatim: "\(job.count)/8,000").font(.footnote.monospacedDigit()).foregroundStyle(P.sub) }.padding(.horizontal, 20)
            HumanCheck(token: $token)
            if !error.isEmpty { Notice(error) }
            BigButton("Check the fit", icon: "sparkles", busy: busy) { check() }.disabled(job.count < 80 || HumanCheck.waiting(token)).padding(.horizontal, 16)
        }
    }
    private func check() {
        let token = token; self.token = ""
        busy = true; error = ""
        Task {
            do { result = try await API.shared.post("/api/role-fit", ["jobDescription": String(job.prefix(8000)), "locale": Lang.shared.id, "turnstileToken": token, "sessionReceipt": Gate.shared.receipt(.rolefit) ?? ""]); Feel.good() }
            catch let e as APIError where e.expired { Gate.shared.set(.rolefit, nil) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
    private func report(_ r: JSON) -> some View {
        Screen("Check role fit") {
            HStack(spacing: 20) {
                Ring(value: r.score.double / 100, text: "\(r.score.int)").frame(width: 124, height: 124)
                VStack(alignment: .leading, spacing: 4) { Text(T(r.verdict.string == "strong" ? "Strong fit" : r.verdict.string == "good" ? "Good fit" : "Partial fit")).font(.title.bold()); Text(T(r.summary.string)).font(.subheadline).foregroundStyle(P.sub) }
            }.padding(.horizontal, 20)
            Card("Each requirement") {
                ForEach(Array(r.requirements.array.enumerated()), id: \.offset) { _, q in
                    let s = q.status.string
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: s == "met" ? "checkmark.circle.fill" : s == "partial" ? "circle.lefthalf.filled" : "circle.dashed").font(.title3).foregroundStyle(s == "met" ? P.good : s == "partial" ? P.warm : P.sub)
                        VStack(alignment: .leading, spacing: 3) { Text(T(q.requirement.string)).font(.headline); Text(T(s == "met" ? "Met" : s == "partial" ? "Partly met" : "Not shown")).font(.footnote.weight(.semibold)).foregroundStyle(P.sub); Text(T(q.evidence.string)).font(.subheadline) }
                        Spacer(minLength: 0)
                    }.padding(16).accessibilityElement(children: .combine)
                }
            }
            VStack(spacing: 10) {
                if Site.shared.on("enableBooking") { BigButton("Book a call", icon: "calendar") { Router.shared.push(.booking) } }
                ShareLink(item: summary(r)) { Label(T("Share this result"), systemImage: "square.and.arrow.up") }.buttonStyle(SoftStyle())
                Button(T("Check another role")) { result = nil; job = "" }.frame(minHeight: 44)
            }.padding(.horizontal, 16)
        }
    }
    private func summary(_ r: JSON) -> String { "\(T("Role fit")): \(r.score.int)/100\n\(r.summary.string)\n\n" + r.requirements.array.map { "• \($0.requirement.string): \($0.evidence.string)" }.joined(separator: "\n") + "\n\n\(API.site)" }
}

struct Ring: View {
    let value: Double; let text: String; var color: Color?
    @State private var shown = 0.0
    var body: some View {
        ZStack {
            Circle().stroke(P.raised, lineWidth: 12)
            Circle().trim(from: 0, to: shown).stroke(color ?? P.tint, style: .init(lineWidth: 12, lineCap: .round)).rotationEffect(.degrees(-90))
            Text(verbatim: text).font(.system(size: 36, weight: .bold).monospacedDigit())
        }.padding(6).onAppear { withAnimation(.spring(duration: 0.9)) { shown = value } }.accessibilityElement().accessibilityLabel(text)
    }
}
