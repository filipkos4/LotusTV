import SwiftUI
import UIKit
import UniformTypeIdentifiers

// Postavke: povijest, Simkl, obavijesti, sinkronizacija, podaci i o aplikaciji

// MARK: Nastavi gledati / povijest

struct HistoryPage: View {
    @ObservedObject var model: SettingsModel
    @State private var confirmClear = false

    var body: some View {
        LtList {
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
        LtList {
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
        LtList {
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
        LtList {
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
    @State private var ask: (title: String, action: String, button: String)?

    var body: some View {
        LtList {
            Section {
                Button { model.action("export") } label: { Label("Izvezi kopiju", systemImage: "square.and.arrow.up") }
                Button { model.pickBackup() } label: { Label("Uvezi iz datoteke", systemImage: "doc") }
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
    }
}

// MARK: O aplikaciji

struct AboutPage: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        LtList {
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
                            Text("LotusTV").font(Lt.serif(20, .bold))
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
