import SwiftUI
import WidgetKit

enum ThemeChoice: String, CaseIterable { case system, light, dark
    var label: String { ["system": "Automatic", "light": "Light", "dark": "Dark"][rawValue]! }
    var scheme: ColorScheme? { self == .system ? nil : self == .light ? .light : .dark }
}

@Observable final class Prefs {
    static let shared = Prefs()
    private let d = UserDefaults.standard
    var theme: ThemeChoice { didSet { d.set(theme.rawValue, forKey: "theme") } }
    var amber: Bool { didSet { d.set(amber, forKey: "amber"); AppGroup.defaults.set(amber, forKey: "amber"); WidgetCenter.shared.reloadAllTimelines() } }
    var haptics: Bool { didSet { d.set(haptics, forKey: "haptics") } }
    var sounds: Bool { didSet { d.set(sounds, forKey: "sounds") } }
    var festive: Bool { didSet { d.set(festive, forKey: "festive") } }
    /// Full technical detail, or the 30-second brief.
    var deep: Bool { didSet { d.set(deep, forKey: "readingDeep") } }

    private init() {
        d.register(defaults: ["haptics": true, "sounds": true, "festive": true, "readingDeep": true])
        theme = ThemeChoice(rawValue: d.string(forKey: "theme") ?? "") ?? .system
        amber = d.bool(forKey: "amber")
        haptics = d.bool(forKey: "haptics")
        sounds = d.bool(forKey: "sounds")
        festive = d.bool(forKey: "festive")
        deep = d.bool(forKey: "readingDeep")
    }
    var accentName: String { amber ? "amber" : "cyan" }
}

/// Palette from the approved screens. Every color follows light/dark and cyan/amber.
enum P {
    private static func c(_ light: UInt32, _ dark: UInt32, la: Double = 1, da: Double = 1) -> Color {
        Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(Color(hex: dark, da)) : UIColor(Color(hex: light, la)) })
    }
    private static func a(_ cl: UInt32, _ cd: UInt32, _ al: UInt32, _ ad: UInt32) -> Color { Prefs.shared.amber ? c(al, ad) : c(cl, cd) }
    /// A fixed hue for light and dark.
    static func hue(_ light: UInt32, _ dark: UInt32) -> Color { c(light, dark) }
    static var bg: Color { c(0xf8fafc, 0x06080d) }
    static var card: Color { c(0xffffff, 0x0d121f) }
    static var raised: Color { c(0xdfe6ee, 0x1b2332) }
    static var ink: Color { c(0x0b1220, 0xf4f7fb) }
    static var sub: Color { c(0x4d5a6c, 0xa0adc0) }
    static var line: Color { c(0x475569, 0x94a3b8, la: 0.18, da: 0.18) }
    static var past: Color { c(0xa3b0c0, 0x5d6b82) }
    static var tint: Color { a(0x0369a1, 0x22d3ee, 0xb45309, 0xfbbf24) }
    static var on: Color { a(0xffffff, 0x04222a, 0xffffff, 0x2a1a00) }
    static var soft: Color { a(0xd7ebf7, 0x0c2a36, 0xfef3c7, 0x33260c) }
    static var mid: Color { a(0x7db3d2, 0x1f8aa0, 0xdba25f, 0xa67c22) }
    static var warm: Color { a(0xb45309, 0xfbbf24, 0x0369a1, 0x22d3ee) }
    static var glow: Color { Prefs.shared.amber ? Color(hex: 0xfbbf24) : Color(hex: 0x22d3ee) }
    static var good: Color { c(0x047857, 0x34d399) }
    static var bad: Color { c(0xbe123c, 0xfda4af) }
    static var warn: Color { c(0xb45309, 0xfbbf24) }
    static var badSoft: Color { c(0xffe4e6, 0x3b1020) }
    static let night = Color(hex: 0x06080d)
    static let snow = Color(hex: 0xf4f7fb)
}
