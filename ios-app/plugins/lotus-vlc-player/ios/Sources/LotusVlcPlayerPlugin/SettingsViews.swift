import SwiftUI
import UIKit
import UniformTypeIdentifiers

// Nativne Postavke (SwiftUI). Izgled kao iOS Postavke: grupirani popis, jednobojne ikone, pravi prekidači.

struct SettingsCategory: Identifiable {
    let id: String
    let title: String
    let symbol: String
}

let settingsCategories: [[SettingsCategory]] = [
    [
        SettingsCategory(id: "izvori", title: "Izvori i addoni", symbol: "puzzlepiece.extension.fill"),
        SettingsCategory(id: "player", title: "Reprodukcija", symbol: "play.rectangle.fill"),
        SettingsCategory(id: "titlovi", title: "Titlovi", symbol: "captions.bubble.fill"),
        SettingsCategory(id: "zvuk", title: "Zvuk", symbol: "speaker.wave.2.fill"),
    ],
    [
        SettingsCategory(id: "izgled", title: "Izgled i početna", symbol: "paintpalette.fill"),
        SettingsCategory(id: "povijest", title: "Nastavi gledati", symbol: "clock.arrow.circlepath"),
        SettingsCategory(id: "simkl", title: "Simkl", symbol: "tv.fill"),
        SettingsCategory(id: "obavijesti", title: "Obavijesti", symbol: "bell.badge.fill"),
    ],
    [
        SettingsCategory(id: "sync", title: "Sinkronizacija", symbol: "arrow.triangle.2.circlepath"),
        SettingsCategory(id: "podaci", title: "Podaci i kopija", symbol: "archivebox.fill"),
        SettingsCategory(id: "info", title: "O aplikaciji", symbol: "info.circle.fill"),
    ],
]

struct SettingsRoot: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        NavigationView {
            SettingsList(model: model)
        }
        .navigationViewStyle(.stack)
        .modifier(BottomFade())
        .tint(Color(hex: model.s.accent))
        .preferredColorScheme(.dark)
    }
}

// MARK: Ikona i zajednički dijelovi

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
            Image(systemName: category.symbol)
                .font(.system(size: 17, weight: .medium))
                .foregroundColor(Lt.ivory.opacity(0.85))
                .frame(width: 28)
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
                LotusShape().frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("LotusTV").font(Lt.title(20))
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
            Text("\(n)").font(Lt.title(21, .semibold)).monospacedDigit()
            Text(label).font(.footnote).foregroundColor(.secondary)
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
