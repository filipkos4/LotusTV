import Foundation
import SwiftUI

// MARK: Stanje (dolazi iz JS-a kao JSON)

struct DrGenre: Codable, Hashable { var id: Int; var name: String }
struct DrResume: Codable { var label: String; var href: String }
struct DrStatus: Codable, Hashable { var id: String; var label: String; var color: String }
struct DrTrack: Codable {
    var status: String?
    var label: String?
    var color: String?
    var manual: Bool
    var count: Int
    var total: Int?
    var score: Double?
    var inLibrary: Bool
}
struct DrSimkl: Codable { var connected: Bool; var url: String? }
struct DrSeason: Codable, Hashable { var n: Int; var label: String }
struct DrEpisode: Codable, Identifiable {
    var videoId: String
    var number: Int
    var title: String
    var still: String?
    var overview: String
    var info: String
    var upcoming: Bool
    var watched: Bool
    var progress: Double
    var id: String { videoId }
}
struct DrCast: Codable, Identifiable { var id: Int; var name: String; var role: String; var photo: String? }
struct DrSimilar: Codable, Identifiable { var id: Int; var title: String; var poster: String?; var year: String; var rating: String? }
struct DrDetail: Codable, Hashable { var k: String; var v: String }

struct DrState: ScreenState {
    /// TMDB id; 0 = naslov poznat samo addonu (nema praćenja, glumaca ni sličnih)
    var id: Int
    var metaId: String
    var title: String
    var original: String?
    var logo: String?
    var backdrop: String?
    var poster: String?
    var tint: String?
    var rating: String?
    var meta: [String]
    var status: String?
    var returning: Bool
    var overview: String
    var genres: [DrGenre]
    var resume: DrResume?
    var trailer: String?
    var track: DrTrack
    var statuses: [DrStatus]
    var simkl: DrSimkl
    var seasons: [DrSeason]
    var season: Int
    var seasonLoading: Bool
    var seasonFailed: Bool?
    var episodes: [DrEpisode]
    var cast: [DrCast]
    var similar: [DrSimilar]
    var accent: String?
    var details: [DrDetail]
    var inset: ScreenInset
}

// MARK: Pomoćni prikazi

/// Slika s mreže koja popuni zadani okvir (bez rastezanja rasporeda).
struct DrImage: View {
    let url: String?
    var mode: ContentMode = .fill
    var body: some View {
        Color.white.opacity(0.06)
            .overlay(LtImage(url: url, mode: mode))
            .clipped()
    }
}

struct HalfSheet: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 16.0, *) {
            content.presentationDetents([.medium, .large])
        } else {
            content
        }
    }
}

// MARK: Ekran

private enum DrTab: String, CaseIterable { case episodes = "Epizode", cast = "Glumci", similar = "Slično", details = "Detalji" }

struct DramaPage: View {
    @ObservedObject var model: DramaModel
    let s: DrState
    @State private var tab: DrTab = .episodes
    @State private var expanded = false
    @State private var showTrack = false
    @State private var titleGone = false
    @Environment(\.openURL) private var openURL
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.verticalSizeClass) private var heightClass

    private var accent: Color { Color(hex: s.accent ?? "#d4472f") }
    private var wide: Bool { sizeClass == .regular }
    private var pad: CGFloat { wide ? 32 : 16 }

    private var tabs: [DrTab] {
        DrTab.allCases.filter {
            switch $0 {
            // film iz addona nema epizode
            case .episodes: return s.id != 0 || !s.episodes.isEmpty
            case .cast: return !s.cast.isEmpty
            case .similar: return !s.similar.isEmpty
            case .details: return !s.details.isEmpty
            }
        }
    }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                LtAmbient(url: s.backdrop)
                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            hero(geo)
                                // vodoravni iPhone: slika ide do oba ruba
                                .padding(.leading, -geo.safeAreaInsets.leading)
                                .padding(.trailing, -geo.safeAreaInsets.trailing)
                                .id("top")
                            header.frame(maxWidth: 1200, alignment: .leading).padding(.horizontal, pad).padding(.top, -70)
                            content.frame(maxWidth: 1200, alignment: .leading).padding(.horizontal, pad).padding(.top, 14).padding(.bottom, 32)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .ignoresSafeArea(edges: .top)
                    .onScrollPast(heroHeight(geo) - 40) { titleGone = $0 }
                    .onChange(of: s.metaId) { _ in
                        tab = .episodes
                        expanded = false
                        withAnimation(nil) { proxy.scrollTo("top", anchor: .top) }
                    }
                }
                // povlačenje s lijevog ruba = natrag
                Color.clear
                    .frame(width: 16)
                    .frame(maxHeight: .infinity)
                    .contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 15).onEnded { g in
                        if g.translation.width > 70 && abs(g.translation.height) < 80 { model.act("back") }
                    })
                    .padding(.top, 60)
                LtBackBar(title: s.title, shown: titleGone) { model.act("back") }
            }
        }
        .modifier(BottomFade())
        .tint(accent)
        .sheet(isPresented: $showTrack) {
            DrTrackSheet(model: model, s: s).modifier(HalfSheet())
        }
    }

    // MARK: Zaglavlje

    private func hero(_ geo: GeometryProxy) -> some View {
        DrImage(url: s.backdrop)
            .frame(height: heroHeight(geo) + geo.safeAreaInsets.top)
            .frame(maxWidth: .infinity)
            .overlay(LinearGradient(colors: [Lt.ink.opacity(0.4), .clear], startPoint: .top, endPoint: .init(x: 0.5, y: 0.4)))
            // slika se pretapa u boju pozadine (bez ruba ispod naslova)
            .mask(LinearGradient(stops: [.init(color: .black, location: 0.45), .init(color: .black.opacity(0.35), location: 0.78), .init(color: .clear, location: 1)],
                                 startPoint: .top, endPoint: .bottom))
    }

    /// na niskom ekranu (vodoravno) naslov i gumbi moraju stati ispod slike
    private func heroHeight(_ geo: GeometryProxy) -> CGFloat {
        let h = min(max(geo.size.width * (wide ? 0.45 : 0.72), 280), 560)
        return geo.size.width > geo.size.height ? min(h, geo.size.height * 0.62) : h
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let logo = s.logo, let url = URL(string: logo) {
                AsyncImage(url: url) { phase in
                    if case .success(let img) = phase {
                        img.resizable().aspectRatio(contentMode: .fit)
                    } else {
                        titleText
                    }
                }
                .frame(maxWidth: wide ? 360 : 260, maxHeight: wide ? 120 : 90, alignment: .bottomLeading)
            } else {
                titleText
            }
            metaLine
            actions.padding(.top, 4)
            if !s.overview.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(s.overview)
                        .font(.system(size: 15))
                        .lineSpacing(3)
                        .foregroundColor(.white.opacity(0.78))
                        .lineLimit(expanded ? nil : 4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if s.overview.count > (wide ? 440 : 190) {
                        Button(expanded ? "Manje" : "Više") { withAnimation(.easeOut(duration: 0.2)) { expanded.toggle() } }
                            .font(.subheadline.weight(.semibold))
                            .foregroundColor(Lt.ivory)
                    }
                }
                .padding(.top, 6)
                .frame(maxWidth: 760, alignment: .leading)
            }
            if !s.genres.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(s.genres, id: \.self) { g in
                            Button { model.act("genre", String(g.id)) } label: {
                                Text(g.name)
                                    .font(.system(size: 14, weight: .medium))
                                    .padding(.horizontal, 14).frame(height: 36)
                                    .background(Lt.panel, in: Capsule())
                                    .foregroundColor(Lt.ivory)
                            }
                            .buttonStyle(HmPress())
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var titleText: some View {
        Text(s.title)
            .font(Lt.title(wide ? 48 : 38))
            .foregroundColor(Lt.ivory)
    }

    /// kineski naslov i podaci: dva mirna reda bez oznaka
    private var metaLine: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let o = s.original { Text(o) }
            Text(([s.rating.map { "★ \($0)" }] + s.meta.map { $0 } + [s.status]).compactMap { $0 }.joined(separator: " · "))
                .minimumScaleFactor(0.8)
        }
        .font(.system(size: 14, weight: .medium))
        .foregroundColor(.white.opacity(0.62))
        .lineLimit(1)
    }

    /// uspravni iPhone: veliki gumb u svom redu, ispod njega lista i trailer; drugdje sve u jednom redu
    @ViewBuilder private var actions: some View {
        Group {
            if wide || heightClass == .compact {
                HStack(spacing: 10) { playButton; trackButton; trailerButton }
            } else {
                VStack(spacing: 10) {
                    playButton
                    HStack(spacing: 10) { trackButton; trailerButton }
                }
            }
        }
        .font(.system(size: 16, weight: .semibold))
    }

    @ViewBuilder private var playButton: some View {
        if let r = s.resume {
            Button { model.act("play", r.href) } label: {
                Label(r.label, systemImage: "play.fill")
                    .lineLimit(1)
                    .frame(maxWidth: wide ? nil : .infinity)
                    .padding(.horizontal, wide ? 30 : 12)
                    .frame(height: 52)
                    .background(Lt.ivory, in: Capsule())
                    .foregroundColor(Lt.ink)
            }
            .buttonStyle(HmPress())
        }
    }

    @ViewBuilder private var trackButton: some View {
        if s.id != 0 {
            Button { showTrack = true } label: {
                glassLabel(s.track.label ?? "Moja lista", s.track.status == nil ? "plus" : "checkmark")
            }
            .buttonStyle(HmPress())
        }
    }

    @ViewBuilder private var trailerButton: some View {
        if let t = s.trailer, let url = URL(string: t) {
            Button { openURL(url) } label: { glassLabel("Trailer", "film") }.buttonStyle(HmPress())
        }
    }

    private func glassLabel(_ text: String, _ symbol: String) -> some View {
        Label(text, systemImage: symbol)
            .lineLimit(1)
            .frame(maxWidth: wide ? nil : .infinity)
            .padding(.horizontal, wide ? 22 : 10)
            .frame(height: 48)
            .foregroundColor(Lt.ivory)
            .ltGlass(Capsule())
    }

    // MARK: Kartice

    private var content: some View {
        VStack(alignment: .leading, spacing: 10) {
            if tabs.count > 1 {
                LtTabs(items: tabs.map { ($0, $0.rawValue) }, selection: $tab)
            }
            switch tabs.contains(tab) ? tab : tabs.first {
            case .none: EmptyView()
            case .episodes: episodes
            case .cast: castGrid
            case .similar: similarGrid
            case .details: detailsList
            }
        }
    }

    private var episodes: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                if s.seasons.count > 1 {
                    Menu {
                        ForEach(s.seasons, id: \.self) { x in
                            Button { model.act("season", String(x.n)) } label: {
                                if x.n == s.season { Label(x.label, systemImage: "checkmark") } else { Text(x.label) }
                            }
                        }
                    } label: {
                        HStack(spacing: 6) {
                            Text(s.seasons.first(where: { $0.n == s.season })?.label ?? "Sezona \(s.season)")
                            Image(systemName: "chevron.down").font(.caption.weight(.bold))
                        }
                        .font(.system(size: 15, weight: .medium))
                        .foregroundColor(Lt.soft)
                        .frame(height: 32)
                        .contentShape(Rectangle())
                    }
                }
                Spacer(minLength: 0)
                if s.seasonLoading { ProgressView() }
            }
            if s.seasonFailed == true {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Epizode se trenutno ne mogu učitati. Provjeri internetsku vezu.")
                        .foregroundColor(.secondary).font(.subheadline)
                    Button { model.act("seasonRetry") } label: {
                        Label("Pokušaj ponovno", systemImage: "arrow.clockwise").font(.subheadline.weight(.semibold))
                    }
                }
            } else if s.episodes.isEmpty && !s.seasonLoading {
                Text("Nema epizoda.").foregroundColor(.secondary).font(.subheadline)
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 330), spacing: 24, alignment: .top)], spacing: 20) {
                ForEach(s.episodes) { e in
                    DrEpisodeRow(e: e, accent: accent)
                        .contentShape(Rectangle())
                        .onTapGesture { model.act("episode", e.videoId) }
                        .contextMenu {
                            Button { model.act("episode", e.videoId) } label: { Label("Pusti", systemImage: "play.fill") }
                            if e.watched {
                                Button { model.act("unmarkWatched", e.videoId) } label: { Label("Označi kao nepogledano", systemImage: "eye.slash") }
                            } else {
                                Button { model.act("markWatched", e.videoId) } label: { Label("Označi kao pogledano", systemImage: "checkmark.circle") }
                            }
                        }
                }
            }
            .opacity(s.seasonLoading ? 0.5 : 1)
        }
    }

    private var castGrid: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 12, alignment: .top)], spacing: 16) {
            ForEach(s.cast) { c in
                Button { model.act("person", String(c.id)) } label: {
                    VStack(spacing: 6) {
                        DrImage(url: c.photo)
                            .frame(width: 84, height: 84)
                            .clipShape(Circle())
                            .overlay {
                                if c.photo == nil {
                                    Image(systemName: "person.fill").font(.title).foregroundColor(Color.white.opacity(0.4))
                                }
                            }
                        Text(c.name).font(.caption.weight(.semibold)).foregroundColor(Lt.ivory).lineLimit(2).multilineTextAlignment(.center)
                        if !c.role.isEmpty {
                            Text(c.role).font(.caption2).foregroundColor(.white.opacity(0.55)).lineLimit(1)
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var similarGrid: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 12, alignment: .top)], spacing: 16) {
            ForEach(s.similar) { t in
                Button { model.act("drama", String(t.id)) } label: {
                    LtPoster(title: t.title, image: t.poster, sub: t.year, rating: t.rating, accent: accent)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var detailsList: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(s.details, id: \.self) { d in
                HStack(alignment: .top) {
                    Text(d.k).foregroundColor(.white.opacity(0.55)).frame(width: 120, alignment: .leading)
                    Text(d.v).foregroundColor(Lt.ivory)
                    Spacer(minLength: 0)
                }
                .font(.subheadline)
                .padding(.vertical, 10)
            }
        }
        .frame(maxWidth: 620, alignment: .leading)
    }
}

// MARK: Epizoda

struct DrEpisodeRow: View {
    let e: DrEpisode
    let accent: Color
    private var started: Bool { e.progress > 0.02 && !e.watched }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Color.clear
                .frame(width: 150, height: 84)
                .overlay {
                    if e.still != nil { DrImage(url: e.still) } else { LtNoImage(text: "\(e.number)", number: true) }
                }
                .overlay(alignment: .bottom) {
                    if started { LtProgress(value: e.progress, color: accent).padding(7) }
                }
                .overlay(alignment: .topTrailing) {
                    if e.watched {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 17))
                            .foregroundStyle(Lt.ink, Lt.ivory)
                            .padding(6)
                    }
                }
                .ltCard(14)
                .opacity(e.watched ? 0.6 : e.upcoming ? 0.45 : 1)
            VStack(alignment: .leading, spacing: 3) {
                Text("\(e.number). \(e.title)")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundColor(Lt.ivory)
                    .lineLimit(2)
                if !e.info.isEmpty {
                    Text(e.info)
                        .font(.system(size: 13))
                        .foregroundColor(Lt.soft)
                }
                if !e.overview.isEmpty {
                    Text(e.overview)
                        .font(.system(size: 13))
                        .foregroundColor(.white.opacity(0.72))
                        .lineLimit(3)
                }
            }
            Spacer(minLength: 0)
        }
    }
}

// MARK: Praćenje (Moja lista, epizode, ocjena)

/// Stranica serije: uređivač praćenja s podacima iz stanja serije
struct DrTrackSheet: View {
    @ObservedObject var model: DramaModel
    let s: DrState

    /// uvijek najnovije stanje (sheet ostaje otvoren dok JS šalje promjene)
    private var cur: DrState { model.state ?? s }

    var body: some View {
        TrackEditor(
            title: cur.title,
            statuses: cur.statuses,
            status: cur.track.status,
            manual: cur.track.manual,
            count: cur.track.count,
            total: cur.track.total,
            score: cur.track.score,
            inLibrary: cur.track.inLibrary,
            simklUrl: cur.simkl.connected ? cur.simkl.url : nil
        ) { name, value in
            switch name {
            case "status": model.act("trackStatus", value)
            case "eps": model.act("trackEps", value)
            case "score": model.act("trackScore", value)
            case "remove": model.act("trackRemove")
            default: break
            }
        }
    }
}

/// Status, broj pogledanih epizoda, ocjena i uklanjanje. Javlja radnje
/// "status" / "eps" / "score" / "remove" s vrijednošću.
struct TrackEditor: View {
    let title: String
    let statuses: [DrStatus]
    let status: String?
    let manual: Bool
    let count: Int
    let total: Int?
    let score: Double?
    let inLibrary: Bool
    let simklUrl: String?
    let act: (String, String?) -> Void

    @Environment(\.presentationMode) private var presentation
    @Environment(\.openURL) private var openURL
    @State private var confirmRemove = false

    init(title: String, statuses: [DrStatus], status: String?, manual: Bool, count: Int, total: Int?, score: Double?,
         inLibrary: Bool, simklUrl: String?, act: @escaping (String, String?) -> Void) {
        self.title = title
        self.statuses = statuses
        self.status = status
        self.manual = manual
        self.count = count
        self.total = total
        self.score = score
        self.inLibrary = inLibrary
        self.simklUrl = simklUrl
        self.act = act
    }

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    statusGrid
                    episodesStepper
                    scoreRow
                    if let u = simklUrl, let url = URL(string: u) {
                        Button { openURL(url) } label: {
                            Label("Otvori na Simklu", systemImage: "arrow.up.right.square")
                                .font(.subheadline.weight(.semibold))
                        }
                    }
                    if inLibrary {
                        Button(role: .destructive) { confirmRemove = true } label: {
                            Label("Makni iz Biblioteke", systemImage: "trash")
                                .font(.subheadline.weight(.semibold))
                        }
                        .confirmationDialog("Makni „\(title)” iz Biblioteke?", isPresented: $confirmRemove, titleVisibility: .visible) {
                            Button("Makni", role: .destructive) {
                                act("remove", nil)
                                presentation.wrappedValue.dismiss()
                            }
                            Button("Odustani", role: .cancel) {}
                        } message: {
                            Text("Status i ocjena se brišu. Povijest gledanja ostaje.")
                        }
                    }
                }
                .padding(20)
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gotovo") { presentation.wrappedValue.dismiss() }
                }
            }
        }
        .navigationViewStyle(.stack)
        .preferredColorScheme(.dark)
    }

    private var statusGrid: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Status").font(.headline)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(statuses, id: \.self) { st in
                    let on = status == st.id
                    Button { act("status", on && manual ? "" : st.id) } label: {
                        HStack(spacing: 8) {
                            Circle().fill(Color(hex: st.color)).frame(width: 10, height: 10)
                            Text(st.label).font(.subheadline.weight(.semibold)).lineLimit(1)
                            Spacer(minLength: 0)
                            if on { Image(systemName: "checkmark").font(.caption.weight(.bold)) }
                        }
                        .padding(.horizontal, 12)
                        .frame(height: 44)
                        .background(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(on ? Color(hex: st.color).opacity(0.25) : Color.white.opacity(0.07))
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .stroke(on ? Color(hex: st.color) : Color.clear, lineWidth: 1.5)
                        )
                        .foregroundColor(Lt.ivory)
                    }
                    .buttonStyle(.plain)
                }
            }
            if status != nil && !manual {
                Text("Status je zaključen iz gledanja.").font(.caption).foregroundColor(.secondary)
            } else if manual {
                Button("Vrati automatski status") { act("status", "") }.font(.caption.weight(.semibold))
            }
        }
    }

    private var episodesStepper: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Pogledane epizode").font(.headline)
            HStack(spacing: 16) {
                stepButton("minus", enabled: count > 0) { act("eps", String(count - 1)) }
                Text(total.map { "\(count) / \($0)" } ?? "\(count)")
                    .font(.title3.monospacedDigit().weight(.bold))
                    .frame(minWidth: 90)
                stepButton("plus", enabled: total.map { count < $0 } ?? true) { act("eps", String(count + 1)) }
            }
        }
    }

    private func stepButton(_ symbol: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 16, weight: .bold))
                .frame(width: 44, height: 44)
                .background(Color.white.opacity(0.1), in: Circle())
                .foregroundColor(Lt.ivory)
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.35)
    }

    private var scoreRow: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Ocjena").font(.headline)
                Spacer()
                if let sc = score { Text("\(Int(sc))/10").font(.subheadline.weight(.semibold)).foregroundColor(.secondary) }
            }
            HStack(spacing: 4) {
                ForEach(1...10, id: \.self) { n in
                    let on = Int(score ?? 0) >= n
                    Button { act("score", Int(score ?? 0) == n ? "0" : String(n)) } label: {
                        Image(systemName: on ? "star.fill" : "star")
                            .font(.system(size: 20))
                            .foregroundColor(on ? Lt.ivory : Color.white.opacity(0.35))
                            .frame(maxWidth: .infinity, minHeight: 36)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
