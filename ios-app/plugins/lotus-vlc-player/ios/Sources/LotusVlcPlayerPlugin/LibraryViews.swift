import Foundation
import SwiftUI

// MARK: Stanje (dolazi iz JS-a kao JSON)

struct LbEntry: Codable, Identifiable {
    var key: String
    var title: String
    var poster: String?
    var backdrop: String?
    var year: String?
    var status: String
    var statusLabel: String
    var color: String
    var manual: Bool
    var eps: Int
    var total: Int?
    var score: Double?
    var at: Double
    var href: String
    var playHref: String?
    var nextLabel: String?
    var simklUrl: String?
    var id: String { key }
}
struct LbSched: Codable, Identifiable {
    var id: String
    var href: String
    var title: String
    var image: String?
    var poster: String?
    var label: String
    var when: String
    var day: String
    var weekday: String
}
struct LbSimkl: Codable { var connected: Bool; var text: String; var busy: Bool; var error: Bool }
struct LbInset: Codable { var left: Double; var bottom: Double }
struct LbState: Codable {
    var entries: [LbEntry]
    var statuses: [DrStatus]
    var stats: String
    var simkl: LbSimkl
    var recent: [LbSched]
    var upcoming: [LbSched]
    var accent: String
    var inset: LbInset
}

final class LibraryModel: ObservableObject {
    @Published var state: LbState?
    @Published var loadError: String?
    private(set) var version = 0
    var emit: (String, [String: Any]) -> Void = { _, _ in }

    func load(_ json: String) {
        do {
            state = try JSONDecoder().decode(LbState.self, from: Data(json.utf8))
            loadError = nil
            version += 1
        } catch {
            loadError = "\(error)"
        }
    }

    func act(_ name: String, key: String? = nil, _ value: String? = nil) {
        var d: [String: Any] = ["name": name]
        if let k = key { d["key"] = k }
        if let v = value { d["value"] = v }
        emit("action", d)
    }

    @MainActor func refresh() async {
        let v = version
        act("refresh")
        for _ in 0..<24 {
            try? await Task.sleep(nanoseconds: 250_000_000)
            if version != v { break }
        }
    }
}

// MARK: Ekran

struct LibraryRoot: View {
    @ObservedObject var model: LibraryModel
    var body: some View {
        Group {
            if let s = model.state {
                LibraryPage(model: model, s: s)
            } else {
                ZStack {
                    Color.black.ignoresSafeArea()
                    if let e = model.loadError {
                        Text("Greška prikaza: \(e)").font(.footnote).foregroundColor(.secondary).padding()
                    } else {
                        ProgressView()
                    }
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

private struct LbSort: Hashable { let id: String; let label: String }
private let lbSorts = [LbSort(id: "recent", label: "Nedavno"), LbSort(id: "name", label: "Naziv"), LbSort(id: "score", label: "Ocjena"), LbSort(id: "progress", label: "Napredak")]

struct LibraryPage: View {
    @ObservedObject var model: LibraryModel
    let s: LbState
    @AppStorage("lotus.lib.sort") private var sort = "recent"
    @AppStorage("lotus.lib.grid") private var grid = true
    @State private var tab = "all"
    @State private var editKey: String?
    @State private var removeKey: String?
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var wide: Bool { sizeClass == .regular }
    private var pad: CGFloat { wide ? 32 : 16 }
    private var accent: Color { Color(hex: s.accent) }

    private var sorted: [LbEntry] {
        let e = s.entries
        switch sort {
        case "name": return e.sorted { $0.title.localizedCompare($1.title) == .orderedAscending }
        case "score": return e.sorted { ($0.score ?? 0, $0.at) > ($1.score ?? 0, $1.at) }
        case "progress":
            func p(_ x: LbEntry) -> Double { x.total.map { $0 > 0 ? Double(x.eps) / Double($0) : 0 } ?? 0 }
            return e.sorted { (p($0), $0.at) > (p($1), $1.at) }
        default: return e.sorted { $0.at > $1.at }
        }
    }

    private func count(_ status: String) -> Int { s.entries.filter { $0.status == status }.count }
    private func entry(_ key: String?) -> LbEntry? { key.flatMap { k in model.state?.entries.first { $0.key == k } } }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    header.padding(.horizontal, pad).padding(.top, 8)
                    if s.simkl.connected { simklRow.padding(.horizontal, pad).padding(.top, 12) }
                    if s.entries.isEmpty {
                        empty
                    } else {
                        if Set(s.entries.map { $0.status }).count > 1 || tab != "all" { chips.padding(.top, 16) }
                        if tab == "all" {
                            allSections(width: geo.size.width).padding(.top, 22)
                        } else {
                            filtered.padding(.top, 18)
                        }
                    }
                }
                .padding(.bottom, 32)
            }
            .refreshable { await model.refresh() }
        }
        .background(Color.black.ignoresSafeArea())
        .modifier(BottomFade())
        .tint(accent)
        .onChange(of: s.entries.count) { _ in
            if tab != "all" && count(tab) == 0 { tab = "all" }
        }
        .sheet(isPresented: Binding(get: { editKey != nil }, set: { if !$0 { editKey = nil } })) {
            if let e = entry(editKey) {
                TrackEditor(title: e.title, statuses: s.statuses, status: e.status, manual: e.manual, count: e.eps, total: e.total,
                            score: e.score, inLibrary: true, simklUrl: e.simklUrl) { name, value in
                    model.act(name, key: e.key, value)
                }
                .modifier(HalfSheet())
            }
        }
        .confirmationDialog(
            "Makni „\(entry(removeKey)?.title ?? "")” iz Biblioteke?",
            isPresented: Binding(get: { removeKey != nil }, set: { if !$0 { removeKey = nil } }),
            titleVisibility: .visible
        ) {
            Button("Makni", role: .destructive) {
                if let k = removeKey { model.act("remove", key: k) }
                removeKey = nil
            }
            Button("Odustani", role: .cancel) { removeKey = nil }
        } message: {
            Text("Status i ocjena se brišu. Povijest gledanja ostaje.")
        }
    }

    // MARK: Zaglavlje

    private var header: some View {
        HStack(alignment: .center, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Biblioteka")
                    .font(.system(size: 34, weight: .heavy))
                    .foregroundColor(.white)
                if !s.entries.isEmpty {
                    Text(s.stats)
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(.white.opacity(0.5))
                }
            }
            Spacer(minLength: 0)
            if !s.entries.isEmpty {
                if tab != "all" {
                    Button { withAnimation(.easeOut(duration: 0.2)) { grid.toggle() } } label: {
                        circleIcon(grid ? "list.bullet" : "square.grid.2x2")
                    }
                    .accessibilityLabel(grid ? "Popis" : "Mreža")
                }
                Menu {
                    Picker("Poredaj", selection: $sort) {
                        ForEach(lbSorts, id: \.id) { Text($0.label).tag($0.id) }
                    }
                } label: {
                    circleIcon("arrow.up.arrow.down")
                }
                .accessibilityLabel("Poredaj")
            }
        }
    }

    private func circleIcon(_ name: String) -> some View {
        Image(systemName: name)
            .font(.system(size: 15, weight: .semibold))
            .foregroundColor(.white)
            .frame(width: 38, height: 38)
            .background(Color.white.opacity(0.1), in: Circle())
    }

    private var simklRow: some View {
        Button { model.act("simkl") } label: {
            HStack(spacing: 8) {
                Image(systemName: "arrow.triangle.2.circlepath")
                    .font(.system(size: 12, weight: .bold))
                    .rotationEffect(.degrees(s.simkl.busy ? 180 : 0))
                    .animation(s.simkl.busy ? .linear(duration: 0.8).repeatForever(autoreverses: false) : .default, value: s.simkl.busy)
                Text(s.simkl.text).lineLimit(1)
            }
            .font(.footnote.weight(.semibold))
            .foregroundColor(s.simkl.error ? Color(hex: "#fb7185") : .white.opacity(0.7))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(Color.white.opacity(0.07), in: Capsule())
        }
        .buttonStyle(HmPress())
        .disabled(s.simkl.busy)
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip(id: "all", label: "Sve", color: nil, n: s.entries.count)
                ForEach(s.statuses.filter { count($0.id) > 0 || tab == $0.id }, id: \.self) { st in
                    chip(id: st.id, label: st.label, color: st.color, n: count(st.id))
                }
            }
            .padding(.horizontal, pad)
        }
    }

    private func chip(id: String, label: String, color: String?, n: Int) -> some View {
        let on = tab == id
        return Button { withAnimation(.easeOut(duration: 0.2)) { tab = id } } label: {
            HStack(spacing: 6) {
                if let c = color { Circle().fill(Color(hex: c)).frame(width: 7, height: 7) }
                Text(label)
                Text("\(n)").foregroundColor(on ? Color.black.opacity(0.45) : Color.white.opacity(0.45)).monospacedDigit()
            }
            .font(.system(size: 14, weight: .bold))
            .foregroundColor(on ? .black : .white.opacity(0.85))
            .padding(.horizontal, 14).frame(height: 34)
            .background(on ? Color.white : Color.white.opacity(0.08), in: Capsule())
        }
        .buttonStyle(HmPress())
    }

    // MARK: Sve

    private func sectionTitle(_ t: String) -> some View {
        Text(t)
            .font(.system(size: wide ? 22 : 20, weight: .bold))
            .foregroundColor(.white)
            .padding(.horizontal, pad)
    }

    private func allSections(width: CGFloat) -> some View {
        let watching = sorted.filter { $0.status == "watching" }
        return VStack(alignment: .leading, spacing: 28) {
            if let first = watching.first {
                // zadnja serija velika, ostale kao kompaktni redovi (kao "Sljedeće" u aplikaciji TV)
                VStack(alignment: .leading, spacing: 12) {
                    sectionTitle("Nastavi gledati")
                    watchingCard(first, width: min(width - pad * 2, 640))
                        .padding(.horizontal, pad)
                    if watching.count > 1 {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 340), spacing: 10)], spacing: 10) {
                            ForEach(watching.dropFirst().prefix(6)) { e in upNextRow(e) }
                        }
                        .padding(.horizontal, pad)
                        if watching.count > 7 {
                            Button("Sve serije koje gledam (\(watching.count))") { withAnimation { tab = "watching" } }
                                .font(.subheadline.weight(.semibold))
                                .foregroundColor(.white.opacity(0.6))
                                .padding(.horizontal, pad)
                        }
                    }
                }
            }
            if !s.recent.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    sectionTitle("Nove epizode")
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 12) {
                            ForEach(s.recent) { x in newCard(x, width: wide ? 280 : min(width * 0.64, 290)) }
                        }
                        .padding(.horizontal, pad)
                    }
                }
            }
            if !s.upcoming.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    sectionTitle("Uskoro izlazi")
                    VStack(spacing: 0) {
                        ForEach(Array(s.upcoming.prefix(8).enumerated()), id: \.element.id) { i, x in
                            if i > 0 { Divider().background(Color.white.opacity(0.06)).padding(.leading, 72) }
                            upcomingRow(x)
                        }
                    }
                    .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .padding(.horizontal, pad)
                    .frame(maxWidth: 700 + pad * 2, alignment: .leading)
                }
            }
            ForEach(s.statuses.filter { $0.id != "watching" && count($0.id) > 0 }, id: \.self) { st in
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(st.label)
                            .font(.system(size: wide ? 22 : 20, weight: .bold))
                            .foregroundColor(.white)
                        Text("\(count(st.id))").font(.headline).foregroundColor(.white.opacity(0.4))
                        Spacer()
                        Button("Sve") { withAnimation { tab = st.id } }
                            .font(.subheadline.weight(.semibold))
                            .foregroundColor(.white.opacity(0.6))
                    }
                    .padding(.horizontal, pad)
                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(alignment: .top, spacing: 12) {
                            ForEach(sorted.filter { $0.status == st.id }) { e in
                                posterTile(e, width: wide ? 140 : 112)
                            }
                        }
                        .padding(.horizontal, pad)
                    }
                }
            }
            statsCard
        }
    }

    /// Kompaktni red: sličica, sljedeća epizoda, napredak, ▶
    private func upNextRow(_ e: LbEntry) -> some View {
        Button { model.act("open", e.playHref ?? e.href) } label: {
            HStack(spacing: 12) {
                HmImage(url: e.backdrop)
                    .frame(width: 112, height: 63)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(e.title).font(.system(size: 15, weight: .bold)).foregroundColor(.white).lineLimit(1)
                    Text([e.nextLabel.map { "Dalje: \($0)" } ?? "Nastavi", e.total.map { "\(e.eps) od \($0)" }].compactMap { $0 }.joined(separator: " · "))
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(.white.opacity(0.55))
                        .lineLimit(1)
                    if e.total != nil { progressBar(e, height: 3).frame(maxWidth: 160).padding(.top, 3) }
                }
                Spacer(minLength: 0)
                Image(systemName: "play.fill")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(.black)
                    .frame(width: 34, height: 34)
                    .background(Color.white, in: Circle())
            }
            .padding(10)
            .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(HmPress())
        .contextMenu { entryMenu(e) }
    }

    /// Ulaz u statistiku i godišnji pregled
    private var statsCard: some View {
        Button { model.act("open", "/stats/") } label: {
            HStack(spacing: 14) {
                Image(systemName: "chart.bar.xaxis")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(width: 44, height: 44)
                    .background(
                        LinearGradient(colors: [accent, Color(hex: "#7c3aed")], startPoint: .topLeading, endPoint: .bottomTrailing),
                        in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                    )
                VStack(alignment: .leading, spacing: 2) {
                    Text("Statistika i godišnji pregled").font(.system(size: 16, weight: .bold)).foregroundColor(.white)
                    Text(s.stats).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.5)).lineLimit(1)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundColor(.white.opacity(0.35))
            }
            .padding(12)
            .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(HmPress())
        .padding(.horizontal, pad)
        .frame(maxWidth: 700 + pad * 2, alignment: .leading)
    }

    private func progressBar(_ e: LbEntry, height: CGFloat = 4) -> some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.18))
                Capsule().fill(Color(hex: e.color))
                    .frame(width: g.size.width * CGFloat(e.total.map { $0 > 0 ? min(Double(e.eps) / Double($0), 1) : 0 } ?? 0))
            }
        }
        .frame(height: height)
    }

    private func epsText(_ e: LbEntry) -> String {
        "\(e.eps)\(e.total.map { "/\($0)" } ?? "") ep"
    }

    private func watchingCard(_ e: LbEntry, width: CGFloat) -> some View {
        Button { model.act("open", e.playHref ?? e.href) } label: {
            ZStack(alignment: .bottomLeading) {
                HmImage(url: e.backdrop)
                LinearGradient(colors: [Color.black.opacity(0.95), Color.black.opacity(0.3), Color.clear], startPoint: .bottom, endPoint: .top)
                HStack(alignment: .bottom, spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(e.title)
                            .font(.system(size: 20, weight: .heavy))
                            .foregroundColor(.white)
                            .lineLimit(2)
                        Text([e.nextLabel.map { "Dalje: \($0)" } ?? "Nastavi", e.total.map { "\(e.eps) od \($0)" }].compactMap { $0 }.joined(separator: " · "))
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(.white.opacity(0.7))
                        if e.total != nil { progressBar(e).padding(.top, 6) }
                    }
                    Image(systemName: "play.fill")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundColor(.black)
                        .frame(width: 46, height: 46)
                        .background(Color.white, in: Circle())
                }
                .padding(14)
            }
            .frame(width: width, height: width * 9 / 16)
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.08), lineWidth: 1))
        }
        .buttonStyle(HmPress())
        .contextMenu { entryMenu(e) }
    }

    private func newCard(_ x: LbSched, width: CGFloat) -> some View {
        Button { model.act("open", x.href) } label: {
            ZStack(alignment: .bottomLeading) {
                HmImage(url: x.image)
                LinearGradient(colors: [Color.black.opacity(0.95), Color.black.opacity(0.2), Color.clear], startPoint: .bottom, endPoint: .top)
                VStack(alignment: .leading, spacing: 1) {
                    Text(x.label).font(.system(size: 12, weight: .heavy)).foregroundColor(.white.opacity(0.85)).lineLimit(1)
                    Text(x.title).font(.system(size: 16, weight: .heavy)).foregroundColor(.white).lineLimit(1)
                }
                .padding(12)
            }
            .frame(width: width, height: width * 9 / 16)
            .overlay(alignment: .topLeading) {
                Text("Novo · \(x.when)")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(.white)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(accent, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .padding(12)
            }
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(HmPress())
    }

    private func upcomingRow(_ x: LbSched) -> some View {
        Button { model.act("open", x.href) } label: {
            HStack(spacing: 14) {
                VStack(spacing: 0) {
                    Text(x.weekday.uppercased()).font(.system(size: 11, weight: .bold)).foregroundColor(accent)
                    Text(x.day).font(.system(size: 22, weight: .bold)).foregroundColor(.white)
                }
                .frame(width: 44, height: 48)
                .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(x.title).font(.system(size: 16, weight: .semibold)).foregroundColor(.white).lineLimit(1)
                    Text(x.label).font(.system(size: 13)).foregroundColor(.white.opacity(0.55)).lineLimit(1)
                }
                Spacer(minLength: 8)
                Text(x.when).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.5))
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func posterTile(_ e: LbEntry, width: CGFloat?) -> some View {
        Button { model.act("open", e.href) } label: {
            VStack(alignment: .leading, spacing: 3) {
                Color.clear
                    .aspectRatio(2.0 / 3.0, contentMode: .fit)
                    .overlay(
                        ZStack(alignment: .bottom) {
                            if e.poster != nil {
                                HmImage(url: e.poster)
                            } else {
                                LinearGradient(colors: [accent.opacity(0.35), Color.white.opacity(0.06)], startPoint: .topLeading, endPoint: .bottomTrailing)
                                    .overlay(Text(e.title).font(.system(size: 13, weight: .bold)).foregroundColor(.white).padding(8), alignment: .bottomLeading)
                            }
                            if let t = e.total, e.eps > 0, e.eps < t {
                                progressBar(e, height: 3).padding(8)
                            }
                        }
                    )
                    .overlay(alignment: .topLeading) {
                        if let sc = e.score {
                            Text("★ \(Int(sc))")
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundColor(Color(hex: "#f5c56b"))
                                .padding(.horizontal, 6).padding(.vertical, 2)
                                .background(.ultraThinMaterial, in: Capsule())
                                .padding(6)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white.opacity(0.06), lineWidth: 1))
                Text(e.title).font(.system(size: 14, weight: .bold)).foregroundColor(.white).lineLimit(1).padding(.top, 5)
                Text(e.eps > 0 || e.total != nil ? epsText(e) : (e.year ?? ""))
                    .font(.system(size: 12, weight: .semibold)).foregroundColor(.white.opacity(0.5)).lineLimit(1)
            }
            .frame(width: width, alignment: .leading)
        }
        .buttonStyle(HmPress())
        .contextMenu { entryMenu(e) }
    }

    // MARK: Jedan status

    @ViewBuilder private var filtered: some View {
        let list = sorted.filter { $0.status == tab }
        if list.isEmpty {
            Text("Ovdje još nema serija.").foregroundColor(.secondary).padding(.horizontal, pad)
        } else if grid {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: wide ? 130 : 100), spacing: 12, alignment: .top)], spacing: 18) {
                ForEach(list) { e in posterTile(e, width: nil) }
            }
            .padding(.horizontal, pad)
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 340), spacing: 10)], spacing: 10) {
                ForEach(list) { e in listRow(e) }
            }
            .padding(.horizontal, pad)
        }
    }

    private func listRow(_ e: LbEntry) -> some View {
        HStack(spacing: 12) {
            Button { model.act("open", e.href) } label: {
                HStack(spacing: 12) {
                    HmImage(url: e.poster)
                        .frame(width: 52, height: 78)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(e.title).font(.system(size: 16, weight: .bold)).foregroundColor(.white).lineLimit(1)
                        HStack(spacing: 5) {
                            Circle().fill(Color(hex: e.color)).frame(width: 7, height: 7)
                            Text(e.statusLabel)
                            if e.eps > 0 || e.total != nil { Text("· \(epsText(e))") }
                            if let sc = e.score { Text("· ★ \(Int(sc))").foregroundColor(Color(hex: "#f5c56b")) }
                        }
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(.white.opacity(0.55))
                        .lineLimit(1)
                        if e.total != nil { progressBar(e, height: 3).frame(maxWidth: 220).padding(.top, 3) }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if let p = e.playHref {
                Button { model.act("open", p) } label: {
                    Image(systemName: "play.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(.white)
                        .frame(width: 38, height: 38)
                        .background(Color.white.opacity(0.1), in: Circle())
                }
                .buttonStyle(HmPress())
                .accessibilityLabel("Pusti")
            }
            Menu { entryMenu(e) } label: {
                Image(systemName: "ellipsis")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(.white.opacity(0.6))
                    .frame(width: 34, height: 38)
            }
            .accessibilityLabel("Više")
        }
        .padding(10)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contextMenu { entryMenu(e) }
    }

    // MARK: Izbornik serije

    @ViewBuilder private func entryMenu(_ e: LbEntry) -> some View {
        if let p = e.playHref {
            Button { model.act("open", p) } label: {
                Label(e.nextLabel.map { "Pusti \($0)" } ?? "Pusti", systemImage: "play.fill")
            }
        }
        Button { model.act("open", e.href) } label: { Label("Otvori seriju", systemImage: "info.circle") }
        Menu {
            ForEach(s.statuses, id: \.self) { st in
                Button { model.act("status", key: e.key, st.id) } label: {
                    if e.status == st.id { Label(st.label, systemImage: "checkmark") } else { Text(st.label) }
                }
            }
            // bez gledanja automatski status ne postoji (serija bi nestala iz Biblioteke)
            if e.manual && e.eps > 0 {
                Button { model.act("status", key: e.key, "") } label: { Label("Automatski", systemImage: "wand.and.stars") }
            }
        } label: {
            Label("Status: \(e.statusLabel)", systemImage: "circle.dashed")
        }
        Menu {
            ForEach(Array((1...10).reversed()), id: \.self) { n in
                Button { model.act("score", key: e.key, String(n)) } label: {
                    if Int(e.score ?? 0) == n { Label("\(n)", systemImage: "checkmark") } else { Text("\(n)") }
                }
            }
            if e.score != nil {
                Button { model.act("score", key: e.key, "0") } label: { Label("Bez ocjene", systemImage: "star.slash") }
            }
        } label: {
            Label(e.score.map { "Ocjena: \(Int($0))" } ?? "Ocijeni", systemImage: "star")
        }
        Button { editKey = e.key } label: { Label("Uredi epizode…", systemImage: "slider.horizontal.3") }
        Button(role: .destructive) { removeKey = e.key } label: { Label("Makni iz Biblioteke", systemImage: "trash") }
    }

    // MARK: Prazno

    private var empty: some View {
        VStack(spacing: 14) {
            Image(systemName: "books.vertical.fill")
                .font(.system(size: 34, weight: .semibold))
                .foregroundColor(.white)
                .frame(width: 80, height: 80)
                .background(
                    LinearGradient(colors: [accent, Color(hex: "#7c3aed")], startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: RoundedRectangle(cornerRadius: 24, style: .continuous)
                )
            Text("Biblioteka je prazna").font(.title3.weight(.heavy)).foregroundColor(.white)
            Text("Serije koje gledaš pojave se ovdje same. Na stranici serije dodirni „Moja lista” za status i ocjenu. Spoji Simkl u Postavkama i sve se sinkronizira s tvojim računom.")
                .font(.subheadline)
                .foregroundColor(.white.opacity(0.55))
                .multilineTextAlignment(.center)
            Button { model.act("open", "/search/") } label: {
                Text("Otkrij drame")
                    .font(.headline)
                    .foregroundColor(.black)
                    .padding(.horizontal, 24).frame(height: 46)
                    .background(Color.white, in: Capsule())
            }
            .buttonStyle(HmPress())
            .padding(.top, 6)
        }
        .frame(maxWidth: 420)
        .padding(.horizontal, 24)
        .padding(.top, 60)
        .frame(maxWidth: .infinity)
    }
}
