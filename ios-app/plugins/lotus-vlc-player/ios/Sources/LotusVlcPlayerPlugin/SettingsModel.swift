import Foundation
import SwiftUI

// Podaci za nativne Postavke: isti oblik kao state() u lib/nativeSettings.ts.
// Brojevi su Double da dekodiranje nikad ne padne na decimalnoj vrijednosti.

struct NSettings: Codable, Equatable {
    var player = "vlc"
    var resume = "auto"
    var autoplayNext = true
    var nextCountdown: Double = 10
    var outroAutoNext = true
    var seekStep: Double = 10
    var speed: Double = 1
    var videoFit = "fit"
    var networkCache: Double = 3000
    var autoPickSource = false
    var preferredQuality = "1080p"
    var hideUnplayable = false
    var introAutoSkip = true
    var introDefault: Double = 90
    var notifyNew = true
    var notifyHour: Double = 18
    var subAuto = true
    var subLangs: [String] = ["hrv", "bos", "srp", "eng"]
    var subSize: Double = 100
    var subColor = "#ffffff"
    var subBg: Double = 0
    var subBold = false
    var subOutline = true
    var audioLang = "zh"
    var accent = "#d4472f"
    var descLang = "hr"
    var heroAutoplay = true
    var heroTrailer = true
    var haptics = true
    var hiddenRows: [String] = []
    var cwShow = true
    var cwWatchedAt: Double = 92
    var cwMax: Double = 20
    var cwShowNext = true
}

struct NSwatch: Codable, Hashable { var name: String; var value: String }
struct NLang: Codable, Hashable { var code: String; var name: String }
struct NStats: Codable { var series: Double; var eps: Double; var hours: Double }
struct NTmdb: Codable { var key: String; var status: String }
struct NAddon: Codable, Identifiable {
    var key: String
    var name: String
    var version: String?
    var host: String?
    var logo: String?
    var enabled: Bool
    var showCatalogs: Bool?
    var hasCatalogs: Bool?
    var catalogs: [NCatalog]?
    var resources: [String]?
    var id: String { key }
}
struct NCatalog: Codable, Identifiable { var key: String; var name: String; var on: Bool; var id: String { key } }
struct NLogin: Codable { var code: String; var url: String }
struct NSimkl: Codable {
    var client: String
    var connected: Bool
    var user: String?
    var at: Double?
    var error: String?
    var busy: Bool
    var pending: Double
    var login: NLogin?
}
struct NSync: Codable { var connected: Bool; var at: Double?; var error: String?; var busy: Bool }
struct NHistory: Codable, Identifiable {
    var metaId: String
    var name: String
    var poster: String?
    var watched: Double
    var started: Double
    var last: Double
    var id: String { metaId }
}
struct NInfo: Codable {
    var build: String
    var native: Bool
    var tmdb: Bool
    var addons: Double
    var enabled: Double
    var progress: Double
    var list: Double
    var settingsCount: Double
}
struct NMessage: Codable, Equatable { var id: Double; var page: String; var text: String; var ok: Bool }

struct NState: Codable {
    var settings: NSettings
    var accents: [NSwatch]
    var subColors: [NSwatch]
    var subLangChoices: [NLang]
    var homeRows: [String]
    var stats: NStats
    var tmdb: NTmdb
    var addons: [NAddon]
    var addonBusy: Bool
    var simkl: NSimkl
    var sync: NSync
    var history: [NHistory]
    var info: NInfo
    var message: NMessage?
    var inset: ScreenInset
}

final class SettingsModel: ObservableObject, ScreenHostModel {
    /// Postavke (mijenjaju se odmah na dodir, a aplikaciji se šalje samo promjena)
    @Published var s = NSettings()
    @Published var state: NState?
    @Published var loadError: String?
    /// otvorena kategorija (za izravan ulaz, npr. „Provjeri addone”)
    @Published var page: String?
    var screenInset: ScreenInset?
    var emit: (String, [String: Any]) -> Void = { _, _ in }
    /// otvori sistemski odabir datoteke za uvoz kopije
    var pickBackup: () -> Void = {}

    func load(_ json: String) {
        do {
            let st = try JSONDecoder().decode(NState.self, from: Data(json.utf8))
            state = st
            if st.settings != s { s = st.settings }
            screenInset = st.inset
            loadError = nil
        } catch {
            loadError = "Postavke se ne mogu prikazati: \(error.localizedDescription)"
        }
    }

    func setVisible(_ visible: Bool) {}

    /// Promjena postavke: odmah na ekranu, a JS je spremi
    func set(_ patch: [String: Any]) {
        emit("change", ["patch": patch])
    }

    func action(_ name: String, value: String? = nil, index: Int? = nil) {
        var d: [String: Any] = ["name": name]
        if let v = value { d["value"] = v }
        if let i = index { d["index"] = i }
        emit("action", d)
    }

    func bind<T>(_ kp: WritableKeyPath<NSettings, T>, _ key: String, encode: @escaping (T) -> Any = { $0 }) -> Binding<T> {
        Binding(
            get: { self.s[keyPath: kp] },
            set: { v in
                self.s[keyPath: kp] = v
                self.set([key: encode(v)])
            }
        )
    }

    /// Cijeli broj (u podacima je Double)
    func bindInt(_ kp: WritableKeyPath<NSettings, Double>, _ key: String) -> Binding<Int> {
        Binding(
            get: { Int(self.s[keyPath: kp].rounded()) },
            set: { v in
                self.s[keyPath: kp] = Double(v)
                self.set([key: v])
            }
        )
    }

    func message(for page: String) -> NMessage? {
        guard let m = state?.message, m.page == page else { return nil }
        return m
    }
}

// MARK: Pomoćno

extension Color {
    init(hex: String) {
        var h = hex.trimmingCharacters(in: .whitespaces)
        if h.hasPrefix("#") { h.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: h).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
}

func agoText(_ t: Double?) -> String {
    guard let t = t, t > 0 else { return "još nije" }
    let date = Date(timeIntervalSince1970: t / 1000)
    let m = Int((Date().timeIntervalSince(date) / 60).rounded())
    if m < 1 { return "upravo sada" }
    if m < 60 { return "prije \(m) min" }
    let f = DateFormatter()
    f.locale = Locale(identifier: "hr_HR")
    f.dateFormat = "d. MMM HH:mm"
    return f.string(from: date)
}

func dateText(_ t: Double) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "hr_HR")
    f.dateFormat = "d.M.yyyy."
    return f.string(from: Date(timeIntervalSince1970: t / 1000))
}
