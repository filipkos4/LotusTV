import SwiftUI

// MARK: Podaci (JSON iz aplikacije)

struct SrCard: Codable, Identifiable { var href: String; var title: String; var poster: String?; var sub: String?; var rating: String?; var id: String { href } }
struct SrSuggestItem: Codable, Identifiable { var id: String; var href: String; var title: String; var image: String?; var person: Bool; var rating: String?; var sub: String }
struct SrSuggest: Codable { var q: String; var items: [SrSuggestItem] }
struct SrTop: Codable { var href: String; var title: String; var image: String?; var meta: String; var rating: String? }
struct SrPerson: Codable, Identifiable { var href: String; var name: String; var photo: String?; var id: String { href } }
struct SrRow: Codable, Identifiable { var title: String; var items: [SrCard]; var id: String { title } }
struct SrResult: Codable { var empty: Bool; var top: SrTop?; var people: [SrPerson]; var dramas: [SrCard]; var addons: [SrRow] }
struct SrTile: Codable, Identifiable { var id: String; var label: String; var color: String; var art: String? }
struct SrOption: Codable, Identifiable, Hashable { var id: String; var label: String }
struct SrDiscover: Codable {
    var cat: String
    var genre: String
    var year: String
    var cats: [SrOption]
    var genres: [SrOption]
    var years: [String]
    var items: [SrCard]?
    var more: Bool
    var loading: Bool
}

struct SrState: ScreenState {
    var tmdb: Bool
    var query: String
    var recent: [String]
    var suggest: SrSuggest?
    var loading: Bool
    var result: SrResult?
    var tiles: [SrTile]
    var tile: String
    var discover: SrDiscover?
    var focus: Int
    var accent: String
    var inset: ScreenInset
}

// MARK: Ekran

struct SearchPage: View {
    @ObservedObject var model: SearchModel
    let s: SrState
    @State private var text = ""
    @FocusState private var focused: Bool
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var wide: Bool { sizeClass == .regular }
    private var pad: CGFloat { wide ? 32 : 16 }
    private var accent: Color { Color(hex: s.accent) }
    private var trimmed: String { text.trimmingCharacters(in: .whitespaces) }
    /// prijedlozi dok se tipka (dok upit još nije potvrđen)
    private var suggesting: Bool { focused && !trimmed.isEmpty && trimmed != s.query }

    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollViewReader { proxy in
                ScrollView {
                    Group {
                        if suggesting {
                            suggestions
                        } else if s.query.isEmpty {
                            browse
                        } else {
                            results
                        }
                    }
                    .padding(.bottom, 32)
                }
                .scrollDismissesKeyboardIfAvailable()
                .onChange(of: s.focus) { _ in
                    withAnimation(.easeInOut(duration: 0.35)) { proxy.scrollTo("discover", anchor: .top) }
                }
            }
        }
        .background(Lt.ink.ignoresSafeArea())
        .modifier(BottomFade())
        .tint(accent)
        .onAppear { text = s.query }
        .onChange(of: s.query) { q in if !focused || q.isEmpty { text = q } }
        .onChange(of: text) { model.act("type", $0) }
    }

    // MARK: Naslov i polje za pretragu

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Pretraga")
                .font(Lt.title(34))
                .foregroundColor(Lt.ivory)
            HStack(spacing: 12) {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").font(.system(size: 16, weight: .semibold)).foregroundColor(.white.opacity(0.5))
                    TextField("", text: $text, prompt: Text("Drame, glumci, kineski naziv…").foregroundColor(.white.opacity(0.4)))
                        .font(.system(size: 17))
                        .foregroundColor(Lt.ivory)
                        .focused($focused)
                        .submitLabel(.search)
                        .disableAutocorrection(true)
                        .textInputAutocapitalization(.never)
                        .onSubmit { submit(text) }
                    if !text.isEmpty {
                        Button { text = ""; focused = true } label: {
                            Image(systemName: "xmark.circle.fill").font(.system(size: 17)).foregroundColor(.white.opacity(0.45))
                        }
                        .accessibilityLabel("Obriši")
                    }
                }
                .padding(.horizontal, 12)
                .frame(height: 44)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(focused ? 0.12 : 0.09)))
                if focused || !s.query.isEmpty {
                    Button("Odustani") {
                        text = ""
                        focused = false
                        submit("")
                    }
                    .font(.system(size: 16, weight: .medium))
                    .foregroundColor(Lt.ivory)
                    .transition(.move(edge: .trailing).combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.2), value: focused)
        }
        .padding(.horizontal, pad)
        .padding(.top, 8)
        .padding(.bottom, 10)
        .background(Lt.ink)
    }

    private func submit(_ q: String) {
        let t = q.trimmingCharacters(in: .whitespaces)
        text = t
        focused = false
        model.act("search", t)
    }

    // MARK: Prijedlozi

    @ViewBuilder private var suggestions: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let sg = s.suggest, sg.q == trimmed {
                ForEach(sg.items) { i in
                    Button { focused = false; model.act("open", i.href) } label: {
                        HStack(spacing: 12) {
                            DrImage(url: i.image)
                                .frame(width: 38, height: i.person ? 38 : 56)
                                .clipShape(RoundedRectangle(cornerRadius: i.person ? 19 : 6, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                highlighted(i.title).font(.system(size: 16, weight: .semibold)).lineLimit(1)
                                Text(i.sub).font(.system(size: 13)).foregroundColor(.white.opacity(0.5)).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                            if let r = i.rating { Text("★ \(r)").font(.system(size: 13)).foregroundColor(Lt.soft) }
                        }
                        .padding(.vertical, 9)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            Button { submit(text) } label: {
                Label("Svi rezultati za „\(trimmed)”", systemImage: "magnifyingglass")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(accent)
                    .padding(.vertical, 12)
            }
        }
        .padding(.horizontal, pad)
    }

    private func highlighted(_ title: String) -> Text {
        guard let r = title.range(of: trimmed, options: [.caseInsensitive, .diacriticInsensitive]) else { return Text(title).foregroundColor(Lt.ivory) }
        return Text(title[..<r.lowerBound]).foregroundColor(Lt.ivory)
            + Text(title[r]).foregroundColor(accent)
            + Text(title[r.upperBound...]).foregroundColor(Lt.ivory)
    }

    // MARK: Bez upita: nedavno, žanrovi, Otkrij

    @ViewBuilder private var browse: some View {
        VStack(alignment: .leading, spacing: 38) {
            if !s.recent.isEmpty { recent }
            if !s.tiles.isEmpty { tiles }
            if let d = s.discover { discover(d).id("discover") }
            if !s.tmdb && s.recent.isEmpty {
                message("magnifyingglass", "Pretraži addone", "Upiši naziv serije ili filma.")
            }
        }
        .padding(.top, 6)
    }

    private var recent: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack {
                LtSectionTitle(text: "Nedavno")
                Button("Obriši") { model.act("recentClear") }
                    .font(.system(size: 15, weight: .medium))
                    .foregroundColor(Lt.soft)
            }
            ForEach(s.recent, id: \.self) { r in
                HStack(spacing: 12) {
                    Button { submit(r) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "clock.arrow.circlepath").foregroundColor(.white.opacity(0.45))
                            Text(r).foregroundColor(Lt.ivory).lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .font(.system(size: 16))
                        .padding(.vertical, 11)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    Button { text = r; focused = true } label: {
                        Image(systemName: "arrow.up.left").font(.system(size: 15, weight: .semibold)).foregroundColor(.white.opacity(0.45))
                    }
                    .accessibilityLabel("Upiši")
                }
            }
        }
        .padding(.horizontal, pad)
    }

    private var tiles: some View {
        VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: "Žanrovi", size: wide ? 24 : 20)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: wide ? 14 : 10), count: wide ? 4 : 2), spacing: wide ? 14 : 10) {
                ForEach(s.tiles) { t in tile(t) }
            }
        }
        .padding(.horizontal, pad)
    }

    private func tile(_ t: SrTile) -> some View {
        let on = s.tile == t.id
        return Button { model.act("genre", t.id) } label: {
            Color.clear
                .aspectRatio(16 / 9, contentMode: .fit)
                .background(Lt.panel)
                .overlay(LtImage(url: t.art))
                .overlay(LinearGradient(colors: [.black.opacity(0.1), .black.opacity(0.7)], startPoint: .top, endPoint: .bottom))
                .overlay(alignment: .bottomLeading) {
                    Text(t.label)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(.white)
                        .padding(.horizontal, 12).padding(.bottom, 10)
                }
                .overlay(alignment: .topTrailing) {
                    if on {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 22)).foregroundColor(.white).padding(9)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: Lt.radius, style: .continuous))
        }
        .buttonStyle(HmPress())
    }

    private func discover(_ d: SrDiscover) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            LtSectionTitle(text: "Otkrij kineske drame", size: wide ? 24 : 20).padding(.horizontal, pad)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(d.cats) { c in
                        chip(c.label, on: d.cat == c.id) { model.act("cat", c.id) }
                    }
                    Menu {
                        Button("Svi žanrovi") { model.act("dgenre", "") }
                        ForEach(d.genres) { g in
                            Button { model.act("dgenre", g.id) } label: { if d.genre == g.id { Label(g.label, systemImage: "checkmark") } else { Text(g.label) } }
                        }
                    } label: {
                        menuChip(d.genres.first { $0.id == d.genre }?.label ?? "Žanr", on: !d.genre.isEmpty)
                    }
                    Menu {
                        Button("Sve godine") { model.act("year", "") }
                        ForEach(d.years, id: \.self) { y in
                            Button { model.act("year", y) } label: { if d.year == y { Label(y, systemImage: "checkmark") } else { Text(y) } }
                        }
                    } label: {
                        menuChip(d.year.isEmpty ? "Godina" : d.year, on: !d.year.isEmpty)
                    }
                }
                .padding(.horizontal, pad)
            }
            Group {
                if let items = d.items {
                    if items.isEmpty {
                        Text("Nema drama za ovaj odabir.").foregroundColor(.white.opacity(0.5)).frame(maxWidth: .infinity).padding(.vertical, 30)
                    } else {
                        grid(items)
                        if d.more {
                            Button { model.act("more") } label: {
                                HStack(spacing: 8) {
                                    if d.loading { ProgressView().scaleEffect(0.8) }
                                    Text("Prikaži još")
                                }
                                .font(.system(size: 15, weight: .bold))
                                .foregroundColor(Lt.ivory)
                                .padding(.horizontal, 26).padding(.vertical, 11)
                                .background(Capsule().fill(Color.white.opacity(0.08)))
                            }
                            .buttonStyle(HmPress())
                            .disabled(d.loading)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 10)
                        }
                    }
                } else {
                    skeleton
                }
            }
            .padding(.horizontal, pad)
        }
    }

    private func chip(_ label: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 14, weight: .medium))
                .foregroundColor(on ? Lt.ink : Lt.ivory)
                .padding(.horizontal, 14).padding(.vertical, 9)
                .background(Capsule().fill(on ? Lt.ivory : Color.white.opacity(0.1)))
        }
        .buttonStyle(HmPress())
    }

    private func menuChip(_ label: String, on: Bool) -> some View {
        HStack(spacing: 4) {
            Text(label)
            Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).opacity(0.7)
        }
        .font(.system(size: 14, weight: .medium))
        .foregroundColor(on ? Lt.ink : Lt.ivory)
        .padding(.leading, 14).padding(.trailing, 11).padding(.vertical, 9)
        .background(Capsule().fill(on ? Lt.ivory : Color.white.opacity(0.1)))
    }

    // MARK: Rezultati

    @ViewBuilder private var results: some View {
        if s.loading || s.result == nil {
            skeleton.padding(.horizontal, pad).padding(.top, 8)
        } else if let r = s.result {
            if r.empty {
                message("magnifyingglass", "Nema rezultata za „\(s.query)”", "Probaj engleski ili kineski naziv, ili ime glumca.")
            } else {
                VStack(alignment: .leading, spacing: 38) {
                    if let t = r.top { top(t) }
                    if !r.people.isEmpty { people(r.people) }
                    if !r.dramas.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            LtSectionTitle(text: "Drame", size: wide ? 24 : 20)
                            grid(r.dramas)
                        }
                        .padding(.horizontal, pad)
                    }
                    ForEach(r.addons) { row in addonRow(row) }
                }
                .padding(.top, 6)
            }
        }
    }

    private func top(_ t: SrTop) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: "Najbolji rezultat", size: wide ? 24 : 20)
            Button { model.act("open", t.href) } label: {
                VStack(alignment: .leading, spacing: 10) {
                    Color.clear
                        .aspectRatio(16 / 9, contentMode: .fit)
                        .overlay(HmImage(url: t.image))
                        .clipShape(RoundedRectangle(cornerRadius: Lt.radius, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t.title).font(.system(size: 18, weight: .semibold)).foregroundColor(Lt.ivory).lineLimit(2).multilineTextAlignment(.leading)
                        Text([t.rating.map { "★ \($0)" } ?? "", t.meta].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.system(size: 14)).foregroundColor(Lt.soft).lineLimit(1)
                    }
                }
                    .frame(maxWidth: wide ? 560 : .infinity, alignment: .leading)
            }
            .buttonStyle(HmPress())
        }
        .padding(.horizontal, pad)
    }

    private func people(_ list: [SrPerson]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: "Glumci", size: wide ? 24 : 20).padding(.horizontal, pad)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 14) {
                    ForEach(list) { p in
                        Button { model.act("open", p.href) } label: {
                            VStack(spacing: 7) {
                                DrImage(url: p.photo)
                                    .frame(width: wide ? 112 : 88, height: wide ? 112 : 88)
                                    .clipShape(Circle())
                                Text(p.name)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundColor(Lt.ivory)
                                    .lineLimit(2)
                                    .multilineTextAlignment(.center)
                                    .frame(width: wide ? 112 : 88)
                            }
                        }
                        .buttonStyle(HmPress())
                    }
                }
                .padding(.horizontal, pad)
            }
        }
    }

    private func addonRow(_ row: SrRow) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: row.title, size: wide ? 24 : 20).padding(.horizontal, pad)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(row.items) { c in poster(c).frame(width: wide ? 160 : 128) }
                }
                .padding(.horizontal, pad)
            }
        }
    }

    // MARK: Plakati

    private var columns: [GridItem] { [GridItem(.adaptive(minimum: wide ? 150 : 104), spacing: wide ? 16 : 12, alignment: .top)] }

    private func grid(_ items: [SrCard]) -> some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 18) {
            ForEach(items) { c in poster(c) }
        }
    }

    private func poster(_ c: SrCard) -> some View {
        Button { model.act("open", c.href) } label: {
            LtPoster(title: c.title, image: c.poster, sub: c.sub, rating: c.rating, accent: accent)
        }
        .buttonStyle(HmPress())
    }

    private var skeleton: some View {
        LazyVGrid(columns: columns, spacing: 18) {
            ForEach(0..<9, id: \.self) { _ in
                RoundedRectangle(cornerRadius: Lt.radius, style: .continuous)
                    .fill(Color.white.opacity(0.06))
                    .aspectRatio(2 / 3, contentMode: .fit)
            }
        }
    }

    private func message(_ icon: String, _ title: String, _ sub: String) -> some View {
        VStack(spacing: 8) {
            Image(systemName: icon)
                .font(.system(size: 26, weight: .semibold))
                .foregroundColor(.white.opacity(0.5))
                .frame(width: 64, height: 64)
                .background(Circle().fill(Color.white.opacity(0.07)))
            Text(title).font(Lt.title(19)).foregroundColor(Lt.ivory).multilineTextAlignment(.center)
            Text(sub).font(.system(size: 15)).foregroundColor(.white.opacity(0.55)).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, pad)
        .padding(.vertical, 40)
    }
}

extension View {
    /// Povlačenje popisa skriva tipkovnicu (iOS 16+)
    @ViewBuilder func scrollDismissesKeyboardIfAvailable() -> some View {
        if #available(iOS 16.0, *) {
            self.scrollDismissesKeyboard(.immediately)
        } else {
            self
        }
    }
}
