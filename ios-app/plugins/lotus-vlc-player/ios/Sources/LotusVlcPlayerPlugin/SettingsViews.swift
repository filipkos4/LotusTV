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
        SettingsCategory(id: "izvori", title: "Izvori i addoni", symbol: "puzzlepiece.extension.fill", color: Color(hex: "#e11d48")),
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
        List {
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
            let p = ["vlc": "VLC player", "auto": "Automatski player", "web": "Ugrađeni player"][s.player] ?? s.player
            return "\(p) · \(s.preferredQuality)\(s.autoplayNext ? " · sljedeća sama" : "")"
        case "titlovi":
            let names = s.subLangs.prefix(2).map { code in st.subLangChoices.first { $0.code == code }?.name ?? code }
            let langs = names.joined(separator: ", ") + (s.subLangs.count > 2 ? "…" : "")
            return s.subAuto ? "\(langs) · \(Int(s.subSize)) %" : "Ručno · \(Int(s.subSize)) %"
        case "zvuk":
            return ["zh": "Mandarinski", "yue": "Kantonski", "en": "Engleski", "any": "Kako je u datoteci"][s.audioLang] ?? ""
        case "izgled":
            let name = st.accents.first { $0.value.lowercased() == s.accent.lowercased() }?.name ?? "Lotus"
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
                    Text("LotusTV").font(.title3.bold())
                    Text(model.state?.sync.connected == true ? "Sinkronizirano s GitHubom" : "Samo na ovom uređaju")
                        .font(.subheadline).foregroundColor(.secondary)
                }
            }
            .padding(.vertical, 6)

            HStack(spacing: 0) {
                stat(model.state?.stats.series ?? 0, "serija")
                Divider()
                stat(model.state?.stats.eps ?? 0, "epizoda")
                Divider()
                stat(model.state?.stats.hours ?? 0, "sati")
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

    private func stat(_ v: Double, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text("\(Int(v))").font(.title3.weight(.heavy)).monospacedDigit()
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

// MARK: Izvori i addoni

struct SourcesPage: View {
    @ObservedObject var model: SettingsModel
    @State private var key = ""
    @State private var url = ""
    @State private var confirmReset = false
    @State private var removeIndex: Int?

    var body: some View {
        List {
            Section {
                SecureField("API Read Access Token (eyJ…)", text: $key)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                Button("Spremi ključ") { model.action("tmdbSave", value: key) }
                    .disabled(key == model.state?.tmdb.key)
            } header: {
                Text("TMDB")
            } footer: {
                tmdbFooter
            }

            Section {
                TextField("https://…/manifest.json", text: $url)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                Button {
                    model.action("addonInstall", value: url)
                    url = ""
                } label: {
                    HStack {
                        Text(model.state?.addonBusy == true ? "Učitavam…" : "Instaliraj addon")
                        if model.state?.addonBusy == true { Spacer(); ProgressView() }
                    }
                }
                .disabled(url.trimmingCharacters(in: .whitespaces).isEmpty || model.state?.addonBusy == true)
                MessageView(model: model, page: "izvori")
            } header: {
                Text("Novi addon")
            } footer: {
                Text("Zalijepi URL do manifest.json bilo kojeg Stremio addona. Addoni i ključevi spremaju se samo na ovom uređaju.")
            }

            Section {
                ForEach(Array((model.state?.addons ?? []).enumerated()), id: \.element.key) { i, a in
                    AddonRow(model: model, addon: a, index: i)
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { removeIndex = i } label: { Label("Ukloni", systemImage: "trash") }
                            Button { model.action("addonRefresh", index: i) } label: { Label("Osvježi", systemImage: "arrow.clockwise") }
                                .tint(.blue)
                        }
                }
                .onMove { from, to in
                    guard let f = from.first else { return }
                    // onMove daje odredište prije micanja; JS očekuje konačni položaj
                    model.action("addonMove", value: String(to > f ? to - 1 : to), index: f)
                }
            } header: {
                Text("Addoni")
            } footer: {
                Text("Redoslijed određuje redoslijed izvora. Povuci desno ulijevo za brisanje, a „Uredi” za premještanje.")
            }

            Section {
                Button("Vrati zadane addone", role: .destructive) { confirmReset = true }
            }
        }
        .toolbar { EditButton() }
        .onAppear { key = model.state?.tmdb.key ?? "" }
        .confirmationDialog("Vratiti zadane addone?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("Vrati zadane", role: .destructive) { model.action("addonsReset") }
        }
        .confirmationDialog(
            "Ukloniti addon?",
            isPresented: Binding(get: { removeIndex != nil }, set: { if !$0 { removeIndex = nil } }),
            titleVisibility: .visible
        ) {
            Button("Ukloni", role: .destructive) {
                if let i = removeIndex { model.action("addonRemove", index: i) }
                removeIndex = nil
            }
        }
    }

    @ViewBuilder private var tmdbFooter: some View {
        switch model.state?.tmdb.status ?? "idle" {
        case "checking": Text("Provjeravam…")
        case "ok": Text("✓ TMDB radi. Posteri, opisi, glumci i slike epizoda.").foregroundColor(.green)
        case "bad": Text("Ključ ne radi. Provjeri je li ispravno kopiran.").foregroundColor(.red)
        default: Text("Besplatno: themoviedb.org → Settings → API → „API Read Access Token”.")
        }
    }
}

struct AddonRow: View {
    @ObservedObject var model: SettingsModel
    let addon: NAddon
    let index: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                logo
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(addon.name).font(.body.weight(.semibold)).lineLimit(1)
                        if let v = addon.version, !v.isEmpty { Text("v\(v)").font(.caption).foregroundColor(.secondary) }
                    }
                    if let h = addon.host, !h.isEmpty { Text(h).font(.caption).foregroundColor(.secondary).lineLimit(1) }
                    if let r = addon.resources, !r.isEmpty {
                        Text(r.joined(separator: " · ")).font(.caption2.weight(.medium)).foregroundColor(.secondary)
                    }
                }
                Spacer(minLength: 0)
                Toggle("Uključen", isOn: Binding(get: { addon.enabled }, set: { model.action("addonEnabled", value: $0 ? "1" : "0", index: index) }))
                    .labelsHidden()
            }
            if addon.hasCatalogs == true && addon.enabled {
                Toggle("Katalozi na početnoj", isOn: Binding(get: { addon.showCatalogs ?? false }, set: { model.action("addonCatalogs", value: $0 ? "1" : "0", index: index) }))
                    .font(.subheadline)
            }
        }
        .padding(.vertical, 4)
        .opacity(addon.enabled ? 1 : 0.55)
    }

    @ViewBuilder private var logo: some View {
        let fallback = Text(String(addon.name.prefix(1))).font(.headline)
            .frame(width: 42, height: 42)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.white.opacity(0.1)))
        if let l = addon.logo, let u = URL(string: l) {
            AsyncImage(url: u) { img in
                img.resizable().scaledToFit()
                    .frame(width: 42, height: 42)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            } placeholder: { fallback }
        } else {
            fallback
        }
    }
}

// MARK: Reprodukcija

struct PlaybackPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            Section {
                Picker("Player", selection: model.bind(\.player, "player")) {
                    Text("Uvijek VLC player").tag("vlc")
                    Text("Automatski").tag("auto")
                    Text("Ugrađeni player").tag("web")
                }
                .pickerStyle(.inline)
                .labelsHidden()
            } header: {
                Text("Player")
            } footer: {
                Text(playerFooter)
            }

            Section("Kontrole") {
                segmented("Preskakanje", model.bindInt(\.seekStep, "seekStep"), [5, 10, 15, 30]) { "\($0) s" }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Brzina reprodukcije")
                    Picker("Brzina", selection: model.bind(\.speed, "speed")) {
                        ForEach([0.75, 1.0, 1.25, 1.5, 2.0], id: \.self) { v in
                            Text(v == 1 ? "1×" : "\(String(format: "%g", v))×").tag(v)
                        }
                    }
                    .pickerStyle(.segmented)
                }
                .padding(.vertical, 4)
                VStack(alignment: .leading, spacing: 8) {
                    Text("Prikaz slike")
                    Picker("Prikaz slike", selection: model.bind(\.videoFit, "videoFit")) {
                        Text("Prilagodi").tag("fit")
                        Text("Popuni").tag("fill")
                    }
                    .pickerStyle(.segmented)
                    Text("Popuni: slika preko cijelog zaslona (rubovi se odrežu).").font(.caption).foregroundColor(.secondary)
                }
                .padding(.vertical, 4)
            }

            Section("Nastavak i epizode") {
                Toggle("Nastavi gdje sam stao", isOn: Binding(
                    get: { model.s.resume == "auto" },
                    set: { model.s.resume = $0 ? "auto" : "start"; model.set(["resume": $0 ? "auto" : "start"]) }
                ))
                Toggle("Automatski pusti sljedeću epizodu", isOn: model.bind(\.autoplayNext, "autoplayNext"))
                if model.s.autoplayNext {
                    segmented("Odbrojavanje prije sljedeće", model.bindInt(\.nextCountdown, "nextCountdown"), [0, 5, 10, 15, 30]) { $0 == 0 ? "Odmah" : "\($0) s" }
                    VStack(alignment: .leading, spacing: 4) {
                        Toggle("Preskoči odjavnu špicu", isOn: model.bind(\.outroAutoNext, "outroAutoNext"))
                        Text("Kad je poznato gdje počinje špica, sljedeća epizoda kreće odmah uz kratko odbrojavanje.")
                            .font(.caption).foregroundColor(.secondary)
                    }
                }
            }

            Section {
                Toggle("Automatski preskoči zapamćeni uvod", isOn: model.bind(\.introAutoSkip, "introAutoSkip"))
                segmented("Prvo preskakanje", model.bindInt(\.introDefault, "introDefault"), [60, 90, 120, 150]) { "\($0) s" }
            } header: {
                Text("Uvod (opening)")
            } footer: {
                Text("Gumb „Preskoči uvod” pojavi se u prvih 6 minuta. Točan uvod možeš označiti u VLC playeru (⋯ gore desno); pamti se za cijelu seriju.")
            }

            Section {
                Toggle("Automatski odaberi izvor", isOn: model.bind(\.autoPickSource, "autoPickSource"))
                VStack(alignment: .leading, spacing: 8) {
                    Text("Željena kvaliteta")
                    Picker("Željena kvaliteta", selection: model.bind(\.preferredQuality, "preferredQuality")) {
                        ForEach(["4K", "1080p", "720p"], id: \.self) { Text($0).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                .padding(.vertical, 4)
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Sakrij izvore koji se ne mogu pustiti", isOn: model.bind(\.hideUnplayable, "hideUnplayable"))
                    Text("Torrenti bez debrida i vanjske stranice").font(.caption).foregroundColor(.secondary)
                }
            } header: {
                Text("Izvori")
            } footer: {
                Text("Automatski odabir pušta najbolji izvor u željenoj kvaliteti čim se epizoda otvori.")
            }

            Section {
                segmented("Međuspremnik", model.bindInt(\.networkCache, "networkCache"), [1000, 3000, 6000, 10000]) { "\($0 / 1000) s" }
            } header: {
                Text("Mreža (VLC)")
            } footer: {
                Text("Veći međuspremnik: manje zastajkivanja na sporoj mreži, ali sporiji početak i premotavanje.")
            }
        }
    }

    private var playerFooter: String {
        switch model.s.player {
        case "auto": return "MP4 u ugrađenom playeru, a MKV/DTS u VLC playeru."
        case "web": return "Sustavni player. VLC samo ako izvor ne radi."
        default: return "Preporučeno. VLC pušta sve: MKV, HEVC, DTS, AC3 i titlove ugrađene u video."
        }
    }

    private func segmented(_ title: String, _ sel: Binding<Int>, _ values: [Int], _ label: @escaping (Int) -> String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
            Picker(title, selection: sel) {
                ForEach(values, id: \.self) { Text(label($0)).tag($0) }
            }
            .pickerStyle(.segmented)
        }
        .padding(.vertical, 4)
    }
}

// MARK: Titlovi

struct SubtitlesPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            Section {
                SubtitlePreview(s: model.s)
                    .listRowInsets(EdgeInsets())
            }

            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Automatski uključi titlove", isOn: model.bind(\.subAuto, "subAuto"))
                    Text("Prvi jezik s popisa ispod koji postoji, ili zadnji koji si sam odabrao.").font(.caption).foregroundColor(.secondary)
                }
            }

            Section {
                ForEach(Array(model.s.subLangs.enumerated()), id: \.element) { i, code in
                    HStack {
                        Text("\(i + 1).").foregroundColor(.secondary).monospacedDigit().frame(width: 26, alignment: .leading)
                        Text(langName(code))
                    }
                }
                .onMove { from, to in
                    var l = model.s.subLangs
                    l.move(fromOffsets: from, toOffset: to)
                    setLangs(l)
                }
                .onDelete { idx in
                    var l = model.s.subLangs
                    l.remove(atOffsets: idx)
                    if !l.isEmpty { setLangs(l) }
                }
                if !missing.isEmpty {
                    Menu {
                        ForEach(missing, id: \.code) { m in
                            Button(m.name) { setLangs(model.s.subLangs + [m.code]) }
                        }
                    } label: {
                        Label("Dodaj jezik", systemImage: "plus.circle.fill")
                    }
                }
            } header: {
                Text("Redoslijed jezika")
            } footer: {
                Text("Gore je jezik koji se prvi traži. „Uredi” za premještanje, povuci ulijevo za brisanje.")
            }

            Section {
                CommitSlider(title: "Veličina", value: model.s.subSize, range: 60...200, step: 10, format: { "\(Int($0)) %" }) { v in
                    model.s.subSize = v; model.set(["subSize": Int(v)])
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text("Boja")
                    SwatchRow(options: model.state?.subColors ?? [], selected: model.s.subColor) { v in
                        model.s.subColor = v; model.set(["subColor": v])
                    }
                }
                CommitSlider(title: "Tamna pozadina", value: model.s.subBg, range: 0...100, step: 10, format: { $0 == 0 ? "Bez" : "\(Int($0)) %" }) { v in
                    model.s.subBg = v; model.set(["subBg": Int(v)])
                }
                Toggle("Obrub slova", isOn: model.bind(\.subOutline, "subOutline"))
                Toggle("Podebljano", isOn: model.bind(\.subBold, "subBold"))
            } header: {
                Text("Izgled titla")
            } footer: {
                Text("Vrijedi za VLC player i ugrađeni player.")
            }
        }
        .toolbar { EditButton() }
    }

    private var missing: [NLang] {
        (model.state?.subLangChoices ?? []).filter { !model.s.subLangs.contains($0.code) }
    }

    private func langName(_ code: String) -> String {
        model.state?.subLangChoices.first { $0.code == code }?.name ?? code
    }

    private func setLangs(_ l: [String]) {
        model.s.subLangs = l
        model.set(["subLangs": l])
    }
}

struct SubtitlePreview: View {
    let s: NSettings

    var body: some View {
        ZStack(alignment: .bottom) {
            LinearGradient(colors: [Color(hex: "#2b1830"), Color(hex: "#13202e"), Color(hex: "#0c0c10")], startPoint: .topLeading, endPoint: .bottomTrailing)
            RadialGradient(colors: [Color(red: 1, green: 0.78, blue: 0.47).opacity(0.25), .clear], center: UnitPoint(x: 0.3, y: 0.3), startRadius: 0, endRadius: 220)
            Text("Ovo je pregled titla – čćžšđ")
                .font(.system(size: 17 * s.subSize / 100, weight: s.subBold ? .bold : .medium))
                .foregroundColor(Color(hex: s.subColor))
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(Color.black.opacity(s.subBg / 100))
                .shadow(color: s.subOutline ? .black : .clear, radius: 1.2)
                .shadow(color: s.subOutline ? .black : .clear, radius: 1.2)
                .padding(.bottom, 18)
                .multilineTextAlignment(.center)
        }
        .frame(height: 190)
        .clipped()
    }
}

// MARK: Zvuk

struct AudioPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            Section {
                Picker("Zvuk", selection: model.bind(\.audioLang, "audioLang")) {
                    Text("Mandarinski (originalni)").tag("zh")
                    Text("Kantonski").tag("yue")
                    Text("Engleski (sinkronizacija)").tag("en")
                    Text("Kako je u datoteci").tag("any")
                }
                .pickerStyle(.inline)
                .labelsHidden()
            } header: {
                Text("Željeni zvučni zapis")
            } footer: {
                Text("Ako video ima više zvučnih zapisa, VLC player automatski odabire ovaj. Tijekom gledanja ga možeš promijeniti gumbom „Zvuk”.")
            }
        }
    }
}

// MARK: Izgled

struct LooksPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            Section("Boja naglaska") {
                SwatchRow(options: model.state?.accents ?? [], selected: model.s.accent) { v in
                    model.s.accent = v; model.set(["accent": v])
                }
            }
            Section("Osjećaj") {
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Haptika", isOn: model.bind(\.haptics, "haptics"))
                    Text("Lagana vibracija na dodir").font(.caption).foregroundColor(.secondary)
                }
            }
            Section {
                Picker("Jezik opisa", selection: model.bind(\.descLang, "descLang")) {
                    Text("Hrvatski").tag("hr")
                    Text("Engleski").tag("en")
                }
                .pickerStyle(.segmented)
            } header: {
                Text("Jezik opisa serija")
            } footer: {
                Text("Ako hrvatski prijevod ne postoji, koristi se bosanski, srpski pa engleski.")
            }
            Section("Početna") {
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Trailer na velikoj slici", isOn: model.bind(\.heroTrailer, "heroTrailer"))
                    Text("Tihi trailer s YouTubea nakon 2–3 sekunde").font(.caption).foregroundColor(.secondary)
                }
                Toggle("Automatsko listanje velikih slika", isOn: model.bind(\.heroAutoplay, "heroAutoplay"))
                Toggle("Nastavi gledati", isOn: model.bind(\.cwShow, "cwShow"))
                ForEach(model.state?.homeRows ?? [], id: \.self) { row in
                    Toggle(row, isOn: Binding(
                        get: { !model.s.hiddenRows.contains(row) },
                        set: { on in
                            var h = model.s.hiddenRows.filter { $0 != row }
                            if !on { h.append(row) }
                            model.s.hiddenRows = h
                            model.set(["hiddenRows": h])
                        }
                    ))
                }
            }
        }
    }
}

// MARK: Nastavi gledati / povijest

struct HistoryPage: View {
    @ObservedObject var model: SettingsModel
    @State private var confirmClear = false

    var body: some View {
        List {
            Section("Nastavi gledati") {
                Toggle("Prikaži na početnoj", isOn: model.bind(\.cwShow, "cwShow"))
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Prikaži sljedeću epizodu", isOn: model.bind(\.cwShowNext, "cwShowNext"))
                    Text("Kad pogledaš epizodu, umjesto nje se pojavi sljedeća").font(.caption).foregroundColor(.secondary)
                }
                CommitSlider(title: "Epizoda je pogledana nakon", value: model.s.cwWatchedAt, range: 75...99, step: 1, format: { "\(Int($0)) %" }) { v in
                    model.s.cwWatchedAt = v; model.set(["cwWatchedAt": Int(v)])
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Najviše serija u redu")
                    Picker("Najviše serija", selection: model.bindInt(\.cwMax, "cwMax")) {
                        ForEach([5, 10, 20, 50], id: \.self) { Text("\($0)").tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                .padding(.vertical, 4)
            }

            let items = model.state?.history ?? []
            Section {
                if items.isEmpty {
                    Text("Još ništa nisi gledao.").foregroundColor(.secondary)
                }
                ForEach(items) { h in
                    HStack(spacing: 12) {
                        poster(h.poster)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(h.name).lineLimit(1)
                            Text("\(Int(h.watched)) pogledano · \(Int(h.started)) započeto · \(dateText(h.last))")
                                .font(.caption).foregroundColor(.secondary)
                        }
                    }
                    .swipeActions {
                        Button(role: .destructive) { model.action("historyRemove", value: h.metaId) } label: { Label("Obriši", systemImage: "trash") }
                    }
                }
                if !items.isEmpty {
                    Button("Obriši cijelu povijest", role: .destructive) { confirmClear = true }
                }
            } header: {
                Text("Povijest (\(items.count))")
            } footer: {
                Text("Povuci ulijevo za brisanje jedne serije. Pogledane epizode dobivaju kvačicu na stranici serije.")
            }
        }
        .confirmationDialog("Obrisati cijelu povijest gledanja?", isPresented: $confirmClear, titleVisibility: .visible) {
            Button("Obriši sve", role: .destructive) { model.action("historyClear") }
        }
    }

    @ViewBuilder private func poster(_ s: String?) -> some View {
        let box = RoundedRectangle(cornerRadius: 6, style: .continuous)
        if let s = s, let u = URL(string: s) {
            AsyncImage(url: u) { img in img.resizable().scaledToFill() } placeholder: { Color.white.opacity(0.08) }
                .frame(width: 64, height: 40).clipShape(box)
        } else {
            box.fill(Color.white.opacity(0.08)).frame(width: 64, height: 40)
        }
    }
}

// MARK: Simkl

struct SimklPage: View {
    @ObservedObject var model: SettingsModel
    @State private var client = ""
    @State private var copied = false
    @State private var confirmOff = false

    var body: some View {
        List {
            if let sk = model.state?.simkl {
                if sk.connected {
                    connected(sk)
                } else if let l = sk.login {
                    loginView(l)
                } else {
                    setup
                }
            }
        }
        .onAppear { client = model.state?.simkl.client ?? "" }
        .confirmationDialog("Odspojiti Simkl?", isPresented: $confirmOff, titleVisibility: .visible) {
            Button("Odspoji", role: .destructive) { model.action("simklDisconnect") }
        } message: {
            Text("Podaci na uređaju i na Simklu ostaju.")
        }
    }

    @ViewBuilder private func connected(_ sk: NSimkl) -> some View {
        Section {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(stateTitle(sk))
                    Text(sk.error ?? "Zadnja sinkronizacija: \(agoText(sk.at))\(sk.pending > 0 ? " · čeka \(Int(sk.pending))" : "")")
                        .font(.caption).foregroundColor(sk.error != nil ? .red : .secondary)
                }
                Spacer()
                StatusDot(busy: sk.busy, error: sk.error != nil)
            }
            Button("Sinkroniziraj sada") { model.action("simklSync") }
            Link(destination: URL(string: "https://simkl.com/")!) {
                HStack { Text("Otvori Simkl"); Spacer(); Image(systemName: "arrow.up.right") }
            }
            Button("Odspoji Simkl", role: .destructive) { confirmOff = true }
            MessageView(model: model, page: "simkl")
        } header: {
            Text("Stanje")
        } footer: {
            Text("Šalje se: pogledane epizode, status (Gledam, Želim gledati, Pogledano, Na čekanju, Odustao) i ocjena. Sa Simkla dolaze statusi, ocjene i broj pogledanih epizoda. Brisanje se nikad ne šalje.")
        }
    }

    private func stateTitle(_ sk: NSimkl) -> String {
        if sk.busy { return "Sinkroniziram…" }
        if sk.error != nil { return "Greška" }
        if let u = sk.user { return "Spojeno: \(u)" }
        return "Spojeno"
    }

    @ViewBuilder private func loginView(_ l: NLogin) -> some View {
        Section {
            VStack(spacing: 10) {
                Text("Tvoj kod").font(.footnote).foregroundColor(.secondary)
                Button {
                    UIPasteboard.general.string = l.code
                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                    copied = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
                } label: {
                    Text(l.code).font(.system(size: 38, weight: .black, design: .monospaced)).kerning(6)
                }
                .buttonStyle(.plain)
                Text(copied ? "Kopirano" : "Dodirni za kopiranje").font(.caption).foregroundColor(.secondary)
                if let u = URL(string: l.url) {
                    Link(destination: u) {
                        Text("Otvori simkl.com").font(.headline)
                            .padding(.horizontal, 22).padding(.vertical, 11)
                            .background(Capsule().fill(Color.white))
                            .foregroundColor(.black)
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 4)
                }
                HStack(spacing: 8) {
                    ProgressView()
                    Text("Čekam potvrdu…").font(.subheadline).foregroundColor(.secondary)
                }
                .padding(.top, 6)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            Button("Odustani", role: .cancel) { model.action("simklCancel") }
        } header: {
            Text("Potvrdi na Simklu")
        } footer: {
            Text("Aplikacija čeka potvrdu i sama nastavlja. Kod vrijedi nekoliko minuta.")
        }
    }

    @ViewBuilder private var setup: some View {
        Section {
            VStack(alignment: .leading, spacing: 6) {
                Text("1. Napravi Simkl aplikaciju").font(.body.weight(.semibold))
                Text("Simkl → Settings → Developer → „Create new app”. Ime npr. LotusTV; za Redirect URI upiši https://localhost (ne koristi se). Kopiraj „Client ID”.")
                    .font(.caption).foregroundColor(.secondary)
            }
            .padding(.vertical, 4)
            Link(destination: URL(string: "https://simkl.com/settings/developer/")!) {
                HStack { Text("Otvori Simkl"); Spacer(); Image(systemName: "arrow.up.right") }
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("2. Upiši Client ID i prijavi se").font(.body.weight(.semibold))
                TextField("Client ID", text: $client)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .font(.body.monospaced())
            }
            .padding(.vertical, 4)
            Button("Prijava") { model.action("simklLogin", value: client.trimmingCharacters(in: .whitespaces)) }
                .disabled(client.trimmingCharacters(in: .whitespaces).isEmpty)
            MessageView(model: model, page: "simkl")
        } header: {
            Text("Spajanje")
        } footer: {
            Text("Client ID je oznaka tvoje Simkl aplikacije i ostaje samo na ovom uređaju. Prijava se potvrđuje na simkl.com, pa lozinku nikad ne upisuješ u aplikaciju.")
        }
    }
}

// MARK: Obavijesti

struct NotificationsPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            Section {
                Toggle("Javi kad izađe nova epizoda", isOn: model.bind(\.notifyNew, "notifyNew"))
                VStack(alignment: .leading, spacing: 8) {
                    Text("Vrijeme obavijesti na dan izlaska")
                    Picker("Vrijeme", selection: model.bindInt(\.notifyHour, "notifyHour")) {
                        ForEach([10, 14, 18, 21], id: \.self) { Text("\($0):00").tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                .padding(.vertical, 4)
            } header: {
                Text("Nove epizode")
            } footer: {
                Text("Prate se serije koje si gledao u zadnja 4 mjeseca i one u Mojoj listi. Obavijest za epizodu koja tek izlazi zakaže se unaprijed, pa stigne i kad je aplikacija zatvorena.")
            }
            Section {
                Button("Pošalji probnu obavijest") { model.action("notifyTest") }
                Button("Provjeri sada") { model.action("notifyCheck") }
                    .disabled(!model.s.notifyNew)
                MessageView(model: model, page: "obavijesti")
            } footer: {
                Text("Raspored novih epizoda vidiš u Biblioteci („Nove epizode” i „Uskoro izlazi”).")
            }
        }
    }
}

// MARK: Sinkronizacija

struct SyncPage: View {
    @ObservedObject var model: SettingsModel
    @State private var token = ""
    @State private var confirmOff = false

    var body: some View {
        List {
            if let sy = model.state?.sync {
                if sy.connected {
                    Section {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(sy.busy ? "Sinkroniziram…" : (sy.error != nil ? "Greška" : "Spojeno"))
                                Text(sy.error ?? "Zadnja sinkronizacija: \(agoText(sy.at))")
                                    .font(.caption).foregroundColor(sy.error != nil ? .red : .secondary)
                            }
                            Spacer()
                            StatusDot(busy: sy.busy, error: sy.error != nil)
                        }
                        Button("Sinkroniziraj sada") { model.action("syncNow") }
                        Button("Odspoji ovaj uređaj", role: .destructive) { confirmOff = true }
                        MessageView(model: model, page: "sync")
                    } header: {
                        Text("Stanje")
                    } footer: {
                        Text("Sinkronizira se samo: Nastavi gledati, Moja lista, statusi i ocjene, i postavke po seriji (titl, uvod, odjavna špica). TMDB ključ i addoni (debrid) se NE šalju.")
                    }
                } else {
                    Section {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("1. Napravi token").font(.body.weight(.semibold))
                            Text("GitHub → Settings → Developer settings → Fine-grained token, dozvola „Gists: Read and write”. (Ili classic token s ovlasti „gist”.)")
                                .font(.caption).foregroundColor(.secondary)
                        }
                        .padding(.vertical, 4)
                        Link(destination: URL(string: "https://github.com/settings/personal-access-tokens/new")!) {
                            HStack { Text("Otvori GitHub"); Spacer(); Image(systemName: "arrow.up.right") }
                        }
                        VStack(alignment: .leading, spacing: 6) {
                            Text("2. Upiši token").font(.body.weight(.semibold))
                            SecureField("github_pat_… ili ghp_…", text: $token)
                                .textInputAutocapitalization(.never)
                                .disableAutocorrection(true)
                            Text("Isti token upiši na iPhoneu, iPadu i Macu.").font(.caption).foregroundColor(.secondary)
                        }
                        .padding(.vertical, 4)
                        Button {
                            model.action("syncConnect", value: token.trimmingCharacters(in: .whitespaces))
                            token = ""
                        } label: {
                            HStack { Text(sy.busy ? "Spajam…" : "Spoji"); if sy.busy { Spacer(); ProgressView() } }
                        }
                        .disabled(token.trimmingCharacters(in: .whitespaces).isEmpty || sy.busy)
                        MessageView(model: model, page: "sync")
                    } header: {
                        Text("Kako radi")
                    } footer: {
                        Text("Podaci se spremaju u tajni (secret) Gist na tvom GitHub računu: nije javno izlistan i ne pojavljuje se na profilu. Token ostaje samo na ovom uređaju.")
                    }
                }
            }
        }
        .confirmationDialog("Odspojiti ovaj uređaj?", isPresented: $confirmOff, titleVisibility: .visible) {
            Button("Odspoji", role: .destructive) { model.action("syncDisconnect") }
        } message: {
            Text("Podaci na uređaju ostaju.")
        }
    }
}

// MARK: Podaci i kopija

struct DataPage: View {
    @ObservedObject var model: SettingsModel
    @State private var pasting = false
    @State private var text = ""
    @State private var picking = false
    @State private var ask: (title: String, action: String, button: String)?

    var body: some View {
        List {
            Section {
                Button { model.action("export") } label: { Label("Izvezi kopiju", systemImage: "square.and.arrow.up") }
                Button { picking = true } label: { Label("Uvezi iz datoteke", systemImage: "doc") }
                Button { pasting.toggle() } label: { Label("Uvezi zalijepljeni tekst", systemImage: "doc.on.clipboard") }
                if pasting {
                    TextEditor(text: $text)
                        .font(.caption.monospaced())
                        .frame(minHeight: 110)
                    Button("Uvezi") { ask = ("Uvesti kopiju? Trenutne postavke, addoni i povijest bit će zamijenjeni.", "import", "Uvezi") }
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                MessageView(model: model, page: "podaci")
            } header: {
                Text("Sigurnosna kopija")
            } footer: {
                Text("Kopija sadrži postavke, addone (s tvojim ključevima!), TMDB ključ, moju listu i povijest. Ne dijeli je s drugima.")
            }

            Section("Brisanje") {
                Button("Vrati postavke na zadano") { ask = ("Vratiti sve postavke na zadano?", "resetSettings", "Vrati") }
                Button("Zaboravi zadnji titl i izvor") { ask = ("Zaboraviti zadnji odabrani jezik titla i izvor?", "forgetLast", "Zaboravi") }
                Button("Isprazni Moju listu", role: .destructive) { ask = ("Isprazniti Moju listu?", "clearList", "Isprazni") }
                Button("Obriši sve podatke", role: .destructive) { ask = ("Obrisati SVE podatke aplikacije (ključeve, addone, povijest, listu)?", "wipeAll", "Obriši sve") }
            }
        }
        .confirmationDialog(
            ask?.title ?? "",
            isPresented: Binding(get: { ask != nil }, set: { if !$0 { ask = nil } }),
            titleVisibility: .visible
        ) {
            if let a = ask {
                Button(a.button, role: a.action == "resetSettings" || a.action == "forgetLast" ? nil : .destructive) {
                    model.action(a.action, value: a.action == "import" ? text : nil)
                    ask = nil
                }
            }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: [.json, .plainText, .data]) { result in
            guard case .success(let url) = result else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            if let s = try? String(contentsOf: url, encoding: .utf8) {
                text = s
                ask = ("Uvesti kopiju? Trenutne postavke, addoni i povijest bit će zamijenjeni.", "import", "Uvezi")
            }
        }
    }
}

// MARK: O aplikaciji

struct AboutPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        List {
            if let i = model.state?.info {
                Section {
                    HStack(spacing: 14) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 13, style: .continuous)
                                .fill(LinearGradient(colors: [Color(hex: "#5a0f26"), Color(hex: "#16060c")], startPoint: .topLeading, endPoint: .bottomTrailing))
                            LotusShape().frame(width: 38, height: 38)
                        }
                        .frame(width: 58, height: 58)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("LotusTV").font(.title3.bold())
                            Text("Verzija \(i.build)").font(.subheadline).foregroundColor(.secondary)
                        }
                    }
                    .padding(.vertical, 6)
                }
                Section {
                    row("Platforma", i.native ? "iOS aplikacija" : "Preglednik")
                    row("VLC player", i.native ? "✓ dostupan" : "nije dostupan", good: i.native)
                    row("TMDB", i.tmdb ? "✓ povezan" : "nema ključa", good: i.tmdb)
                    row("Addoni", "\(Int(i.enabled)) uključeno od \(Int(i.addons))")
                    row("Povijest", "\(Int(i.progress)) epizoda")
                    row("Moja lista", "\(Int(i.list)) naslova")
                } footer: {
                    Text("Sve (ključevi, addoni, povijest) sprema se samo na ovom uređaju. Zadane vrijednosti: \(Int(i.settingsCount)) postavki.")
                }
            }
        }
    }

    private func row(_ label: String, _ value: String, good: Bool? = nil) -> some View {
        HStack {
            Text(label)
            Spacer()
            Text(value).foregroundColor(good == true ? .green : good == false ? .red : .secondary)
        }
    }
}
