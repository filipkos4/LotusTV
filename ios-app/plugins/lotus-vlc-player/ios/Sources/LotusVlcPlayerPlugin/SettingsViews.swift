import SwiftUI
import UIKit
import UniformTypeIdentifiers

// Nativne Postavke (SwiftUI). Izgled kao iOS Postavke: grupirani popis, ikone u boji, pravi prekidači.

struct SettingsCategory: Identifiable {
    let id: String
    let title: String
    let symbol: String
    let color: Color
}

let settingsCategories: [[SettingsCategory]] = [
    [
        SettingsCategory(id: "izvori", title: "Izvori i addoni", symbol: "puzzlepiece.extension.fill", color: Color(hex: "#d4472f")),
        SettingsCategory(id: "player", title: "Reprodukcija", symbol: "play.rectangle.fill", color: Color(hex: "#3b82f6")),
        SettingsCategory(id: "titlovi", title: "Titlovi", symbol: "captions.bubble.fill", color: Color(hex: "#f59e0b")),
        SettingsCategory(id: "zvuk", title: "Zvuk", symbol: "speaker.wave.2.fill", color: Color(hex: "#22c55e")),
    ],
    [
        SettingsCategory(id: "izgled", title: "Izgled i početna", symbol: "paintpalette.fill", color: Color(hex: "#a855f7")),
        SettingsCategory(id: "povijest", title: "Nastavi gledati", symbol: "clock.arrow.circlepath", color: Color(hex: "#ec4899")),
        SettingsCategory(id: "simkl", title: "Simkl", symbol: "tv.fill", color: Color(hex: "#14b8a6")),
        SettingsCategory(id: "obavijesti", title: "Obavijesti", symbol: "bell.badge.fill", color: Color(hex: "#f97316")),
    ],
    [
        SettingsCategory(id: "sync", title: "Sinkronizacija", symbol: "arrow.triangle.2.circlepath", color: Color(hex: "#0ea5e9")),
        SettingsCategory(id: "podaci", title: "Podaci i kopija", symbol: "archivebox.fill", color: Color(hex: "#64748b")),
        SettingsCategory(id: "info", title: "O aplikaciji", symbol: "info.circle.fill", color: Color(hex: "#6b7280")),
    ],
]

struct SettingsRoot: View {
    @ObservedObject var model: SettingsModel

    init(model: SettingsModel) {
        self.model = model
        // naslovi u serifnom fontu (New York), kao u ostatku aplikacije
        let nav = UINavigationBar.appearance()
        if let d = UIFont.systemFont(ofSize: 34, weight: .bold).fontDescriptor.withDesign(.serif) {
            nav.largeTitleTextAttributes = [.font: UIFont(descriptor: d, size: 34)]
        }
        if let d = UIFont.systemFont(ofSize: 17, weight: .semibold).fontDescriptor.withDesign(.serif) {
            nav.titleTextAttributes = [.font: UIFont(descriptor: d, size: 17)]
        }
    }

    var body: some View {
        NavigationView {
            SettingsList(model: model)
        }
        .navigationViewStyle(.stack)
        .tint(Color(hex: model.s.accent))
        .preferredColorScheme(.dark)
    }
}

// MARK: Ikona i zajednički dijelovi

struct CategoryTile: View {
    let symbol: String
    let color: Color
    var size: CGFloat = 29

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
                .fill(LinearGradient(colors: [color.opacity(0.82), color], startPoint: .top, endPoint: .bottom))
                .background(RoundedRectangle(cornerRadius: size * 0.24, style: .continuous).fill(Color.white))
            Image(systemName: symbol)
                .font(.system(size: size * 0.52, weight: .semibold))
                .foregroundColor(.white)
        }
        .frame(width: size, height: size)
    }
}

/// Lotus (isti crtež kao logo aplikacije)
struct LotusShape: View {
    var body: some View {
        GeometryReader { g in
            let k = min(g.size.width, g.size.height) / 32
            let p = { (x: CGFloat, y: CGFloat) in CGPoint(x: x * k, y: y * k) }
            ZStack {
                Path { d in
                    d.move(to: p(16, 5))
                    d.addCurve(to: p(16, 20), control1: p(19, 9), control2: p(20, 13))
                    d.addCurve(to: p(16, 5), control1: p(12, 13), control2: p(13, 9))
                }.fill(Color(hex: "#e11d48"))
                Path { d in
                    d.move(to: p(16, 20))
                    d.addCurve(to: p(3, 12), control1: p(12, 14), control2: p(8, 12))
                    d.addCurve(to: p(16, 20), control1: p(4, 18), control2: p(9, 21))
                }.fill(Color(hex: "#fb7185"))
                Path { d in
                    d.move(to: p(16, 20))
                    d.addCurve(to: p(29, 12), control1: p(20, 14), control2: p(24, 12))
                    d.addCurve(to: p(16, 20), control1: p(28, 18), control2: p(23, 21))
                }.fill(Color(hex: "#fb7185"))
                Path { d in
                    d.move(to: p(5, 23))
                    d.addCurve(to: p(27, 23), control1: p(9, 25), control2: p(23, 25))
                }.stroke(Color(hex: "#f5c56b"), style: StrokeStyle(lineWidth: 2 * k, lineCap: .round))
            }
        }
    }
}

struct MessageView: View {
    @ObservedObject var model: SettingsModel
    let page: String

    var body: some View {
        if let m = model.message(for: page) {
            Label(m.text, systemImage: m.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                .font(.footnote)
                .foregroundColor(m.ok ? .green : .red)
        }
    }
}

struct StatusDot: View {
    let busy: Bool
    let error: Bool

    var body: some View {
        if busy {
            ProgressView()
        } else {
            Circle().fill(error ? Color.red : Color.green).frame(width: 10, height: 10)
        }
    }
}

/// Klizač koji promjenu šalje tek kad ga pustiš (ne pri svakom pomaku)
struct CommitSlider: View {
    let title: String
    let value: Double
    let range: ClosedRange<Double>
    let step: Double
    let format: (Double) -> String
    let commit: (Double) -> Void
    @State private var live: Double?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(title)
                Spacer()
                Text(format(live ?? value)).foregroundColor(.secondary).monospacedDigit()
            }
            Slider(
                value: Binding(get: { live ?? value }, set: { live = $0 }),
                in: range,
                step: step,
                onEditingChanged: { editing in
                    if !editing, let v = live {
                        commit(v)
                        live = nil
                    }
                }
            )
        }
        .padding(.vertical, 4)
    }
}

/// Krugovi boja (naglasak, boja titla)
struct SwatchRow: View {
    let options: [NSwatch]
    let selected: String
    let pick: (String) -> Void

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 40), spacing: 12)], spacing: 12) {
            ForEach(options, id: \.value) { o in
                Button {
                    UISelectionFeedbackGenerator().selectionChanged()
                    pick(o.value)
                } label: {
                    ZStack {
                        Circle().fill(Color(hex: o.value)).frame(width: 34, height: 34)
                        if o.value.lowercased() == selected.lowercased() {
                            Circle().strokeBorder(Color.white, lineWidth: 2.5).frame(width: 42, height: 42)
                            Image(systemName: "checkmark")
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(o.value.lowercased() == "#ffffff" ? .black : .white)
                        }
                    }
                    .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(o.name)
            }
        }
        .padding(.vertical, 6)
    }
}

// MARK: Glavni popis

struct SettingsList: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        LtList {
            if let err = model.loadError {
                Section { Text(err).foregroundColor(.red) }
            }
            ProfileSection(model: model)
            ForEach(Array(settingsCategories.enumerated()), id: \.offset) { _, group in
                Section {
                    ForEach(group) { c in
                        NavigationLink(destination: CategoryPage(model: model, category: c), tag: c.id, selection: $model.page) {
                            CategoryRow(category: c, summary: summary(c.id))
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Postavke")
    }

    private func summary(_ id: String) -> String {
        let s = model.s
        guard let st = model.state else { return "" }
        switch id {
        case "izvori":
            let n = st.addons.filter { $0.enabled }.count
            return "\(st.tmdb.key.isEmpty ? "Nema TMDB ključa" : "TMDB spojen") · \(n) \(n == 1 ? "addon" : "addona")"
        case "player":
            let p = ["vlc": "VLC player", "infuse": "Infuse", "auto": "Automatski player", "web": "Ugrađeni player"][s.player] ?? s.player
            return "\(p) · \(s.preferredQuality)\(s.autoplayNext ? " · sljedeća sama" : "")"
        case "titlovi":
            let names = s.subLangs.prefix(2).map { code in st.subLangChoices.first { $0.code == code }?.name ?? code }
            let langs = names.joined(separator: ", ") + (s.subLangs.count > 2 ? "…" : "")
            return s.subAuto ? "\(langs) · \(Int(s.subSize)) %" : "Ručno · \(Int(s.subSize)) %"
        case "zvuk":
            return ["zh": "Mandarinski", "yue": "Kantonski", "en": "Engleski", "any": "Kako je u datoteci"][s.audioLang] ?? ""
        case "izgled":
            let name = st.accents.first { $0.value.lowercased() == s.accent.lowercased() }?.name ?? "Cinober"
            return "\(name) · opisi \(s.descLang == "hr" ? "na hrvatskom" : "na engleskom")"
        case "povijest":
            return s.cwShow ? "Pogledano nakon \(Int(s.cwWatchedAt)) %" : "Skriveno na početnoj"
        case "simkl":
            if !st.simkl.connected { return "Nije spojeno" }
            if st.simkl.error != nil { return "Greška pri sinkronizaciji" }
            return st.simkl.user.map { "Spojeno: \($0)" } ?? "Spojeno"
        case "obavijesti":
            return s.notifyNew ? "Uključeno · u \(Int(s.notifyHour)):00" : "Isključeno"
        case "sync":
            if !st.sync.connected { return "Nije spojeno" }
            return st.sync.error != nil ? "Greška pri sinkronizaciji" : "Spojeno s GitHubom"
        case "podaci":
            return "Izvoz, uvoz, brisanje"
        default:
            return "Verzija \(st.info.build)"
        }
    }
}

struct CategoryRow: View {
    let category: SettingsCategory
    let summary: String

    var body: some View {
        HStack(spacing: 14) {
            CategoryTile(symbol: category.symbol, color: category.color)
            VStack(alignment: .leading, spacing: 2) {
                Text(category.title)
                if !summary.isEmpty {
                    Text(summary).font(.footnote).foregroundColor(.secondary).lineLimit(1)
                }
            }
        }
        .padding(.vertical, 2)
    }
}

struct ProfileSection: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        Section {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(LinearGradient(colors: [Color(hex: "#5a0f26"), Color(hex: "#16060c")], startPoint: .topLeading, endPoint: .bottomTrailing))
                    LotusShape().frame(width: 34, height: 34)
                }
                .frame(width: 58, height: 58)
                .overlay(Circle().stroke(Color.white.opacity(0.15), lineWidth: 1))
                VStack(alignment: .leading, spacing: 2) {
                    Text("LotusTV").font(Lt.serif(20, .bold))
                    Text(model.state?.sync.connected == true ? "Sinkronizirano s GitHubom" : "Samo na ovom uređaju")
                        .font(.subheadline).foregroundColor(.secondary)
                }
            }
            .padding(.vertical, 6)

            HStack(spacing: 0) {
                stat(model.state?.stats.series ?? 0, "serija", "serije", "serija")
                Divider()
                stat(model.state?.stats.eps ?? 0, "epizoda", "epizode", "epizoda")
                Divider()
                stat(model.state?.stats.hours ?? 0, "sat", "sata", "sati")
            }
            .padding(.vertical, 4)

            Button {
                model.action("stats")
            } label: {
                HStack {
                    Label("Statistika i godišnji pregled", systemImage: "chart.bar.fill")
                    Spacer()
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundColor(Color(UIColor.tertiaryLabel))
                }
            }
            .foregroundColor(.primary)
        }
    }

    /// 1 serija, 2 serije, 5 serija
    private func stat(_ v: Double, _ one: String, _ few: String, _ many: String) -> some View {
        let n = Int(v), a = n % 10, b = n % 100
        let label = a == 1 && b != 11 ? one : (2...4).contains(a) && !(12...14).contains(b) ? few : many
        return VStack(spacing: 2) {
            Text("\(n)").font(Lt.serif(21, .bold)).monospacedDigit()
            Text(label.uppercased()).font(.caption2.weight(.semibold)).foregroundColor(.secondary)
        }
        .frame(maxWidth: .infinity)
    }
}

struct CategoryPage: View {
    @ObservedObject var model: SettingsModel
    let category: SettingsCategory

    var body: some View {
        content
            .listStyle(.insetGrouped)
            .navigationTitle(category.title)
            .navigationBarTitleDisplayMode(.inline)
    }

    @ViewBuilder private var content: some View {
        switch category.id {
        case "izvori": SourcesPage(model: model)
        case "player": PlaybackPage(model: model)
        case "titlovi": SubtitlesPage(model: model)
        case "zvuk": AudioPage(model: model)
        case "izgled": LooksPage(model: model)
        case "povijest": HistoryPage(model: model)
        case "simkl": SimklPage(model: model)
        case "obavijesti": NotificationsPage(model: model)
        case "sync": SyncPage(model: model)
        case "podaci": DataPage(model: model)
        default: AboutPage(model: model)
        }
    }
}
