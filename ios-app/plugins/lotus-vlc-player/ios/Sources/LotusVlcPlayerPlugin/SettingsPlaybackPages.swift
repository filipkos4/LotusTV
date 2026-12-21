import SwiftUI
import UIKit
import UniformTypeIdentifiers

// Postavke: izvori, reprodukcija, titlovi, zvuk i izgled

// MARK: Izvori i addoni

struct SourcesPage: View {
    @ObservedObject var model: SettingsModel
    @State private var key = ""
    @State private var url = ""
    @State private var confirmReset = false
    @State private var removeIndex: Int?

    var body: some View {
        LtList {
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
    @State private var picking = false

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
                if addon.showCatalogs == true, let cats = addon.catalogs, cats.count > 1 {
                    Button { picking = true } label: {
                        HStack {
                            Text("Odaberi kataloge")
                            Spacer()
                            Text("\(cats.filter { $0.on }.count) od \(cats.count)").foregroundColor(.secondary)
                            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundColor(.secondary)
                        }
                        .font(.subheadline)
                    }
                    .buttonStyle(.borderless)
                    .sheet(isPresented: $picking) { CatalogPicker(model: model, index: index) }
                }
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
        LtList {
            Section {
                Picker("Player", selection: model.bind(\.player, "player")) {
                    Text("Uvijek VLC player").tag("vlc")
                    Text("Infuse").tag("infuse")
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
        case "infuse": return "Izvori se otvaraju u aplikaciji Infuse (najnovija verzija), s odabranim titlom i nastavkom. Kad zatvoriš Infuse, LotusTV zapamti dokle si stigao."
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
        LtList {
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
        LtList {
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
        LtList {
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


/// Koji katalozi addona idu na početnu (veliki addoni imaju desetke kataloga)
struct CatalogPicker: View {
    @ObservedObject var model: SettingsModel
    let index: Int
    @Environment(\.dismiss) private var dismiss

    private var addon: NAddon? {
        guard let a = model.state?.addons, a.indices.contains(index) else { return nil }
        return a[index]
    }

    var body: some View {
        NavigationView {
            LtList {
                if let a = addon, let cats = a.catalogs {
                    Section {
                        Button("Uključi sve") { model.action("addonCatalog", value: "all|1", index: index) }
                        Button("Isključi sve") { model.action("addonCatalog", value: "all|0", index: index) }
                    } footer: {
                        Text("Svaki uključeni katalog je jedan red na početnoj i jedan zahtjev addonu kad se početna učita.")
                    }
                    Section("\(cats.filter { $0.on }.count) od \(cats.count) na početnoj") {
                        ForEach(cats) { c in
                            Toggle(c.name, isOn: Binding(get: { c.on }, set: { model.action("addonCatalog", value: "\(c.key)|\($0 ? "1" : "0")", index: index) }))
                        }
                    }
                }
            }
            .navigationTitle(addon?.name ?? "Katalozi")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Gotovo") { dismiss() } }
            }
        }
        .navigationViewStyle(.stack)
        .preferredColorScheme(.dark)
    }
}
