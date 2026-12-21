import UserNotifications
import UIKit

/// Notifications the phone can raise by itself. Push from the server needs an Apple developer account.
final class Alerts: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Alerts()
    func start() {
        let c = UNUserNotificationCenter.current(); c.delegate = self
        let reply = UNTextInputNotificationAction(identifier: "reply", title: "Reply", options: [.authenticationRequired], textInputButtonTitle: "Send", textInputPlaceholder: "Write a reply")
        let later = UNNotificationAction(identifier: "later", title: "In 5 minutes", options: [])
        c.setNotificationCategories([UNNotificationCategory(identifier: "waiting", actions: [reply, later], intentIdentifiers: []), UNNotificationCategory(identifier: "remind", actions: [later], intentIdentifiers: [])])
    }
    static func ask() async -> Bool { (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false }
    static func send(_ id: String, title: String, body: String, link: String, after: TimeInterval? = nil, kind: String = "", chat: String = "") {
        let c = UNMutableNotificationContent(); c.title = title; c.body = body; c.sound = .default; c.userInfo = ["link": link, "chat": chat]; c.categoryIdentifier = kind; c.threadIdentifier = link
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: c, trigger: after.map { UNTimeIntervalNotificationTrigger(timeInterval: $0, repeats: false) }))
    }
    /// Names and words from visitors do not stay behind after the owner signs out.
    static func clear() { let c = UNUserNotificationCenter.current(); c.removeAllDeliveredNotifications(); c.removeAllPendingNotificationRequests() }
    static func allowed() async -> Bool { await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized }
    /// The owner is told when a visitor is waiting, unless that chat is already on screen.
    static func waiting(_ c: JSON, after: TimeInterval? = nil) { if Router.shared.ownerPath.last != .chat(c.sessionId.string) { send("wait-" + c.sessionId.string, title: c.visitorName.string + " is waiting to talk", body: c.messages.array.last?["text"].string ?? "", link: "owner/chat/" + c.sessionId.string, after: after, kind: "waiting", chat: c.sessionId.string) } }
    static func forget(_ message: String) { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["follow-" + message]) }
    static func followUp(_ m: JSON, _ d: Date) { let t = Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: d)?.timeIntervalSinceNow ?? 0; if t > 60 { send("follow-" + m.messageId.string, title: "Follow up with " + m.senderName.string, body: m.leadNextAction.text ?? m.subject.string, link: "owner/message/" + m.messageId.string, after: t, kind: "remind") } }
    static func chatReply(_ t: String) { if UIApplication.shared.applicationState != .active { send("chat", title: T("Mohammed replied"), body: t, link: "chat") } }
    // iOS insists that both replies come from the main thread; the shorter "async" forms answer from another one and crash.
    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async { done([.banner, .sound, .list]) }
    }
    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        let n = r.notification.request, link = n.content.userInfo["link"] as? String ?? "home", chat = n.content.userInfo["chat"] as? String ?? ""
        let action = r.actionIdentifier, words = (r as? UNTextInputNotificationResponse)?.userText
        Task { @MainActor in
            if action == "later", let c = n.content.mutableCopy() as? UNMutableNotificationContent {
                try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: n.identifier, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 300, repeats: false)))
            } else if let words, !chat.isEmpty { await Self.answer(chat, words, link) }
            else if action == UNNotificationDefaultActionIdentifier { Router.shared.open(link) }
            done()
        }
    }
    private static func answer(_ chat: String, _ t: String, _ link: String) async {
        do { try await OwnerStore.shared.say(chat, t) } catch { send("failed-" + chat, title: "Your reply was not sent", body: error.localizedDescription, link: link) }
    }
}
