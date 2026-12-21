import Foundation
import JavaScriptCore
import os

/// Runs the website's own rules (content, games, translations, settings) from the bundled core.js.
final class Core {
    static let shared = Core()
    private let ctx: JSContext
    private let core: JSValue
    private let gameStart: JSValue, gameAct: JSValue, translate: JSValue, callFn: JSValue
    private(set) var lastError: String?

    private init() {
        ctx = JSContext()!
        let url = Bundle.main.url(forResource: "core", withExtension: "js")!
        ctx.evaluateScript((try? String(contentsOf: url, encoding: .utf8)) ?? "", withSourceURL: url)
        ctx.evaluateScript("globalThis.Core = Core;")
        core = ctx.objectForKeyedSubscript("Core")
        let game = core.objectForKeyedSubscript("game")!
        gameStart = game.objectForKeyedSubscript("start")
        gameAct = game.objectForKeyedSubscript("act")
        translate = core.objectForKeyedSubscript("tr")
        callFn = core.objectForKeyedSubscript("call")
        ctx.exceptionHandler = { [weak self] _, e in
            self?.lastError = e?.toString()
            Logger(subsystem: "sufyan", category: "core").error("\(e?.toString() ?? "unknown", privacy: .public)")
        }
    }

    private func json(_ v: JSValue?) -> JSON { JSON(text: v?.isString == true ? v!.toString() : "null") }

    func siteData() -> JSON { json(core.invokeMethod("siteData", withArguments: [])) }
    func call(_ module: String, _ name: String, _ args: Any...) -> JSON {
        json(callFn.call(withArguments: [module, name, JSON(args).encoded]))
    }
    func activeFestival(_ settings: JSON, now: Date = .now) -> JSON {
        json(core.invokeMethod("activeFestival", withArguments: [settings.encoded, now.timeIntervalSince1970 * 1000]))
    }
    func festivalWindows(now: Date = .now) -> [JSON] {
        json(core.invokeMethod("festivalWindows", withArguments: [now.timeIntervalSince1970 * 1000])).array
    }
    func loadDictionary(_ locale: String, _ entries: String) { core.invokeMethod("loadDictionary", withArguments: [locale, entries]) }
    func message(_ locale: String, _ key: String) -> String { core.invokeMethod("message", withArguments: [locale, key, "{}"])?.toString() ?? "" }
    func tr(_ s: String) -> String { translate.call(withArguments: [s])?.toString() ?? s }

    func startGame(_ id: String, seed: Int = Int.random(in: 1...2_000_000_000), calm: Bool = false, _ extra: [String: Any] = [:]) -> JSON {
        json(gameStart.call(withArguments: [id, seed, calm, JSON(extra).encoded]))
    }
    func act(_ id: String, _ action: String, _ p: [String: Any] = [:]) -> JSON {
        json(gameAct.call(withArguments: [id, action, JSON(p).encoded]))
    }
}
