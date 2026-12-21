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
struct LbState: ScreenState {
    var entries: [LbEntry]
    var statuses: [DrStatus]
    var stats: String
    var simkl: LbSimkl
    var recent: [LbSched]
    var upcoming: [LbSched]
    var accent: String
    var inset: ScreenInset
}

// MARK: Ekran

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
            .refreshable { await model.refresh(seconds: 6) }
        }
        .background(Lt.ink.ignoresSafeArea())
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
                    .font(Lt.title(34))
                    .foregroundColor(Lt.ivory)
                if !s.entries.isEmpty {
                    Text(s.stats)
                        .font(.system(size: 15))
                        .foregroundColor(Lt.soft)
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
            .foregroundColor(Lt.ivory)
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
            .foregroundColor(s.simkl.error ? Color(hex: "#f0876d") : .white.opacity(0.7))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(Color.white.opacity(0.07), in: Capsule())
        }
        .buttonStyle(HmPress())
        .disabled(s.simkl.busy)
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip(id: "all", label: "Sve", n: s.entries.count)
                ForEach(s.statuses.filter { count($0.id) > 0 || tab == $0.id }, id: \.self) { st in
                    chip(id: st.id, label: st.label, n: count(st.id))
                }
            }
            .padding(.horizontal, pad)
        }
    }

    private func chip(id: String, label: String, n: Int) -> some View {
        let on = tab == id
        return Button { withAnimation(.easeOut(duration: 0.2)) { tab = id } } label: {
            HStack(spacing: 6) {
                Text(label)
                Text("\(n)").foregroundColor(on ? Lt.ink.opacity(0.45) : Color.white.opacity(0.45)).monospacedDigit()
            }
            .font(.system(size: 14, weight: .medium))
            .foregroundColor(on ? Lt.ink : Lt.ivory)
            .padding(.horizontal, 15).frame(height: 36)
            .background(on ? Lt.ivory : Color.white.opacity(0.08), in: Capsule())
        }
        .buttonStyle(HmPress())
    }

    // MARK: Sve

    private func sectionTitle(_ t: String) -> some View {
        LtSectionTitle(text: t, size: wide ? 24 : 20)
            .padding(.horizontal, pad)
    }

    private func allSections(width: CGFloat) -> some View {
        let watching = sorted.filter { $0.status == "watching" }
        return VStack(alignment: .leading, spacing: 38) {
            if let first = watching.first {
                // zadnja serija velika, ostale kao kompaktni redovi 
                VStack(alignment: .leading, spacing: 12) {
                    sectionTitle("Nastavi gledati")
                    let side = width > 900 && watching.count > 1
                    if side {
                        // iPad i Mac: velika lijevo, ostale u stupcu desno
                        HStack(alignment: .top, spacing: 14) {
                            watchingCard(first, width: (width - pad * 2 - 14) * 0.5)
                            VStack(spacing: 14) { ForEach(watching.dropFirst().prefix(3)) { e in upNextRow(e) } }
                        }
                        .padding(.horizontal, pad)
                    } else {
                        watchingCard(first, width: min(width - pad * 2, 760)).padding(.horizontal, pad)
                    }
                    if watching.count > (side ? 4 : 1) {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 310), spacing: 24)], spacing: 14) {
                            ForEach(watching.dropFirst(side ? 4 : 1).prefix(6)) { e in upNextRow(e) }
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
                        ForEach(s.upcoming.prefix(8)) { x in
                            upcomingRow(x)
                        }
                    }
                    .padding(.horizontal, pad)
                    .frame(maxWidth: 700 + pad * 2, alignment: .leading)
                }
            }
            ForEach(s.statuses.filter { $0.id != "watching" && count($0.id) > 0 }, id: \.self) { st in
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(st.label).font(Lt.title(wide ? 24 : 20)).foregroundColor(Lt.ivory)
                        Text("\(count(st.id))").font(.system(size: 15)).foregroundColor(Lt.soft)
                        Spacer(minLength: 0)
                        Button("Sve") { withAnimation { tab = st.id } }
                            .font(.system(size: 15, weight: .medium))
                            .foregroundColor(Lt.soft)
                    }
                    .padding(.horizontal, pad)
                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(alignment: .top, spacing: 12) {
                            ForEach(sorted.filter { $0.status == st.id }) { e in
                                posterTile(e, width: wide ? 160 : 128)
                            }
                        }
                        .padding(.horizontal, pad)
                    }
                }
            }
            statsCard
        }
    }

    /// "S1 E8 · 7 od 48"
    private func nextText(_ e: LbEntry) -> String {
        [e.nextLabel ?? "Nastavi", e.total.map { "\(e.eps) od \($0)" }].compactMap { $0 }.joined(separator: " · ")
    }

    /// Kompaktni red: sličica s napretkom, naslov, sljedeća epizoda
    private func upNextRow(_ e: LbEntry) -> some View {
        Button { model.act("open", e.playHref ?? e.href) } label: {
            HStack(spacing: 14) {
                HmImage(url: e.backdrop)
                    .frame(width: 128, height: 72)
                    .overlay(alignment: .bottom) { if e.total != nil && e.eps > 0 { progressBar(e).padding(7) } }
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(e.title).font(.system(size: 16, weight: .medium)).foregroundColor(Lt.ivory).lineLimit(1)
                    Text(nextText(e)).font(.system(size: 14)).foregroundColor(Lt.soft).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(HmPress())
        .contextMenu { entryMenu(e) }
    }

    /// Ulaz u statistiku i godišnji pregled
    private var statsCard: some View {
        Button { model.act("open", "/stats/") } label: {
            HStack(spacing: 12) {
                Text("Statistika i godišnji pregled").font(.system(size: 16, weight: .medium)).foregroundColor(Lt.ivory)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundColor(Lt.soft)
            }
            .padding(.horizontal, 16).frame(height: 54)
            .background(Lt.panel, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(HmPress())
        .padding(.horizontal, pad)
        .frame(maxWidth: 700 + pad * 2, alignment: .leading)
    }

    private func ratio(_ e: LbEntry) -> Double { e.total.map { $0 > 0 ? Double(e.eps) / Double($0) : 0 } ?? 0 }

    private func progressBar(_ e: LbEntry, height: CGFloat = 3) -> some View {
        LtProgress(value: ratio(e), color: accent, height: height)
    }

    /// "12/48 ep"; dok ništa nije pogledano samo broj epizoda ili godina
    private func epsText(_ e: LbEntry) -> String {
        if e.eps > 0 { return "\(e.eps)\(e.total.map { "/\($0)" } ?? "") ep" }
        return e.total.map { "\($0) ep" } ?? e.year ?? ""
    }

    private func watchingCard(_ e: LbEntry, width: CGFloat) -> some View {
        Button { model.act("open", e.playHref ?? e.href) } label: {
            LtWide(title: e.title, image: e.backdrop, sub: nextText(e), progress: e.total != nil ? ratio(e) : nil,
                   width: width, ratio: width > 600 ? 0.45 : 9 / 16, titleSize: 18, accent: accent)
        }
        .buttonStyle(HmPress())
        .contextMenu { entryMenu(e) }
    }

    private func newCard(_ x: LbSched, width: CGFloat) -> some View {
        Button { model.act("open", x.href) } label: {
            LtWide(title: x.title, image: x.image, sub: "\(x.when) · \(x.label)", fresh: true, width: width, accent: accent)
        }
        .buttonStyle(HmPress())
    }

    private func upcomingRow(_ x: LbSched) -> some View {
        Button { model.act("open", x.href) } label: {
            HStack(spacing: 14) {
                VStack(spacing: 0) {
                    Text(x.weekday).font(.system(size: 12)).foregroundColor(Lt.soft)
                    Text(x.day).font(Lt.title(22, .semibold)).foregroundColor(Lt.ivory).monospacedDigit()
                }
                .frame(width: 40, height: 48)
                VStack(alignment: .leading, spacing: 2) {
                    Text(x.title).font(.system(size: 16, weight: .medium)).foregroundColor(Lt.ivory).lineLimit(1)
                    Text(x.label).font(.system(size: 13)).foregroundColor(.white.opacity(0.55)).lineLimit(1)
                }
                Spacer(minLength: 8)
                Text(x.when).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.5))
            }
            .padding(.vertical, 9)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func posterTile(_ e: LbEntry, width: CGFloat?) -> some View {
        Button { model.act("open", e.href) } label: {
            LtPoster(
                title: e.title, image: e.poster, sub: epsText(e), rating: e.score.map { "\(Int($0))" },
                progress: e.total.flatMap { e.eps > 0 && e.eps < $0 ? ratio(e) : nil }, width: width, accent: accent
            )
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
                        Text(e.title).font(.system(size: 16, weight: .bold)).foregroundColor(Lt.ivory).lineLimit(1)
                        HStack(spacing: 5) {
                            Text(e.statusLabel)
                            if e.eps > 0 || e.total != nil { Text("· \(epsText(e))") }
                            if let sc = e.score { Text("· ★ \(Int(sc))") }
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
                        .foregroundColor(Lt.ivory)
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
        .background(Lt.panel, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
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
                .foregroundColor(Lt.ivory)
            Text("Biblioteka je prazna").font(Lt.title(22)).foregroundColor(Lt.ivory)
            Text("Serije koje gledaš pojave se ovdje same. Na stranici serije dodirni „Moja lista” za status i ocjenu. Spoji Simkl u Postavkama i sve se sinkronizira s tvojim računom.")
                .font(.subheadline)
                .foregroundColor(.white.opacity(0.55))
                .multilineTextAlignment(.center)
            Button { model.act("open", "/search/") } label: {
                Text("Otkrij drame")
                    .font(.headline)
                    .foregroundColor(Lt.ink)
                    .padding(.horizontal, 24).frame(height: 46)
                    .background(Lt.ivory, in: Capsule())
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
