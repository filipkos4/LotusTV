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
struct DrInset: Codable { var left: Double; var bottom: Double }

struct DrState: Codable {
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
    var inset: DrInset
}

final class DramaModel: ObservableObject {
    @Published var state: DrState?
    @Published var loadError: String?
    var emit: (String, [String: Any]) -> Void = { _, _ in }

    func load(_ json: String) {
        do {
            state = try JSONDecoder().decode(DrState.self, from: Data(json.utf8))
            loadError = nil
        } catch {
            loadError = "\(error)"
        }
    }

    func act(_ name: String, _ value: String? = nil) {
        var d: [String: Any] = ["name": name]
        if let v = value { d["value"] = v }
        emit("action", d)
    }
}

// MARK: Pomoćni prikazi

/// Slika s mreže koja popuni zadani okvir (bez rastezanja rasporeda).
struct DrImage: View {
    let url: String?
    var mode: ContentMode = .fill
    var body: some View {
        Color.white.opacity(0.06)
            .overlay(inner)
            .clipped()
    }

    @ViewBuilder private var inner: some View {
        if let u = url, let url = URL(string: u) {
            AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.2))) { phase in
                if case .success(let img) = phase {
                    img.resizable().aspectRatio(contentMode: mode)
                } else {
                    Color.clear
                }
            }
        }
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

struct DramaRoot: View {
    @ObservedObject var model: DramaModel
    var body: some View {
        Group {
            if let s = model.state {
                DramaPage(model: model, s: s)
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

private enum DrTab: String, CaseIterable { case episodes = "Epizode", cast = "Glumci", similar = "Slično", details = "Detalji" }

struct DramaPage: View {
    @ObservedObject var model: DramaModel
    let s: DrState
    @State private var tab: DrTab = .episodes
    @State private var expanded = false
    @State private var showTrack = false
    @Environment(\.openURL) private var openURL
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var tint: Color { Color(hex: s.tint ?? "#1a1a1a") }
    private var accent: Color { Color(hex: s.accent ?? "#e11d48") }
    private var wide: Bool { sizeClass == .regular }

    private var tabs: [DrTab] {
        DrTab.allCases.filter {
            switch $0 {
            case .episodes: return true
            case .cast: return !s.cast.isEmpty
            case .similar: return !s.similar.isEmpty
            case .details: return !s.details.isEmpty
            }
        }
    }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                LinearGradient(colors: [tint.opacity(0.9), .black], startPoint: .top, endPoint: .init(x: 0.5, y: 0.7))
                    .ignoresSafeArea()
                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            hero(width: geo.size.width, top: geo.safeAreaInsets.top).id("top")
                            header.padding(.horizontal, 16).padding(.top, -70)
                            content.padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 32)
                        }
                        .frame(maxWidth: 1100, alignment: .leading)
                        .frame(maxWidth: .infinity)
                    }
                    .ignoresSafeArea(edges: .top)
                    .onChange(of: s.id) { _ in
                        tab = .episodes
                        expanded = false
                        withAnimation(nil) { proxy.scrollTo("top", anchor: .top) }
                    }
                }
                backButton.padding(.leading, 12).padding(.top, 6)
                // povlačenje s lijevog ruba = natrag
                Color.clear
                    .frame(width: 16)
                    .frame(maxHeight: .infinity)
                    .contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 15).onEnded { g in
                        if g.translation.width > 70 && abs(g.translation.height) < 80 { model.act("back") }
                    })
                    .padding(.top, 60)
            }
        }
        .modifier(BottomFade())
        .tint(accent)
        .sheet(isPresented: $showTrack) {
            DrTrackSheet(model: model, s: s).modifier(HalfSheet())
        }
    }

    // MARK: Zaglavlje

    private func hero(width: CGFloat, top: CGFloat) -> some View {
        let h = min(max(width * (wide ? 0.45 : 0.72), 280), 560) + top
        return DrImage(url: s.backdrop)
            .frame(height: h)
            .frame(maxWidth: .infinity)
            .overlay(
                LinearGradient(colors: [.black.opacity(0.35), .clear, tint.opacity(0.6), .black],
                               startPoint: .top, endPoint: .bottom)
            )
    }

    private var backButton: some View {
        Button { model.act("back") } label: {
            Image(systemName: "chevron.left")
                .font(.system(size: 17, weight: .semibold))
                .foregroundColor(.white)
                .frame(width: 40, height: 40)
                .background(.ultraThinMaterial, in: Circle())
        }
        .accessibilityLabel("Natrag")
    }

    private var header: some View {
        VStack(alignment: wide ? .leading : .center, spacing: 10) {
            if let logo = s.logo, let url = URL(string: logo) {
                AsyncImage(url: url) { phase in
                    if case .success(let img) = phase {
                        img.resizable().aspectRatio(contentMode: .fit)
                    } else {
                        titleText
                    }
                }
                .frame(maxWidth: wide ? 360 : 260, maxHeight: wide ? 120 : 90)
                .shadow(color: .black.opacity(0.6), radius: 12)
            } else {
                titleText
            }
            if let o = s.original {
                Text(o).font(.subheadline).foregroundColor(.white.opacity(0.6))
            }
            metaLine
            actions.padding(.top, 4)
            if !s.overview.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(s.overview)
                        .font(.subheadline)
                        .foregroundColor(.white.opacity(0.85))
                        .lineLimit(expanded ? nil : 3)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if s.overview.count > 140 {
                        Button(expanded ? "Manje" : "Više") { withAnimation(.easeOut(duration: 0.2)) { expanded.toggle() } }
                            .font(.subheadline.weight(.semibold))
                            .foregroundColor(.white)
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
                                    .font(.footnote.weight(.medium))
                                    .padding(.horizontal, 12).padding(.vertical, 6)
                                    .background(.ultraThinMaterial, in: Capsule())
                                    .foregroundColor(.white)
                            }
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: wide ? .leading : .center)
    }

    private var titleText: some View {
        Text(s.title)
            .font(.system(size: wide ? 40 : 30, weight: .heavy))
            .multilineTextAlignment(wide ? .leading : .center)
            .foregroundColor(.white)
            .shadow(color: .black.opacity(0.5), radius: 8)
    }

    private var metaLine: some View {
        HStack(spacing: 6) {
            if let r = s.rating {
                Label(r, systemImage: "star.fill")
                    .labelStyle(.titleAndIcon)
                    .foregroundColor(Color(hex: "#facc15"))
                Text("·").foregroundColor(.white.opacity(0.4))
            }
            Text(s.meta.joined(separator: " · ")).foregroundColor(.white.opacity(0.75))
            if let st = s.status {
                Text(st)
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 7).padding(.vertical, 3)
                    .background((s.returning ? Color.green : Color.white).opacity(0.18), in: Capsule())
                    .foregroundColor(s.returning ? Color.green : Color.white.opacity(0.8))
            }
        }
        .font(.footnote.weight(.medium))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }

    private var actions: some View {
        HStack(spacing: 10) {
            if let r = s.resume {
                Button { model.act("play", r.href) } label: {
                    Label(r.label, systemImage: "play.fill")
                        .font(.headline)
                        .lineLimit(1)
                        .frame(maxWidth: wide ? nil : .infinity)
                        .padding(.horizontal, wide ? 28 : 12)
                        .frame(height: 48)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .foregroundColor(.black)
                }
            }
            Button { showTrack = true } label: {
                HStack(spacing: 6) {
                    Image(systemName: s.track.status == nil ? "plus" : "checkmark.circle.fill")
                        .foregroundColor(s.track.color.map { Color(hex: $0) } ?? .white)
                    Text(s.track.label ?? "Moja lista").lineLimit(1)
                }
                .font(.subheadline.weight(.semibold))
                .padding(.horizontal, 14)
                .frame(height: 48)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .foregroundColor(.white)
            }
            if let t = s.trailer, let url = URL(string: t) {
                Button { openURL(url) } label: {
                    Image(systemName: "film")
                        .font(.system(size: 17, weight: .semibold))
                        .frame(width: 48, height: 48)
                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .foregroundColor(.white)
                }
                .accessibilityLabel("Trailer")
            }
        }
        .frame(maxWidth: wide ? nil : .infinity, alignment: .leading)
    }

    // MARK: Kartice

    private var content: some View {
        VStack(alignment: .leading, spacing: 16) {
            if tabs.count > 1 {
                Picker("", selection: $tab) {
                    ForEach(tabs, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 520)
            }
            switch tab {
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
                        .font(.headline)
                        .foregroundColor(.white)
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .background(.ultraThinMaterial, in: Capsule())
                    }
                } else {
                    Text("Epizode").font(.title3.weight(.bold))
                }
                Spacer()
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
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 330), spacing: 14, alignment: .top)], spacing: 14) {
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
                        Text(c.name).font(.caption.weight(.semibold)).foregroundColor(.white).lineLimit(2).multilineTextAlignment(.center)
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
                    VStack(alignment: .leading, spacing: 5) {
                        Color.clear
                            .aspectRatio(2.0 / 3.0, contentMode: .fit)
                            .overlay(DrImage(url: t.poster))
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .overlay(alignment: .topTrailing) {
                                if let r = t.rating {
                                    Text("★ \(r)")
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 5).padding(.vertical, 2)
                                        .background(Color.black.opacity(0.6), in: Capsule())
                                        .foregroundColor(.white)
                                        .padding(5)
                                }
                            }
                        Text(t.title).font(.caption.weight(.semibold)).foregroundColor(.white).lineLimit(2)
                        if !t.year.isEmpty { Text(t.year).font(.caption2).foregroundColor(.white.opacity(0.55)) }
                    }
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
                    Text(d.v).foregroundColor(.white)
                    Spacer(minLength: 0)
                }
                .font(.subheadline)
                .padding(.vertical, 10)
                Divider().background(Color.white.opacity(0.1))
            }
        }
        .frame(maxWidth: 620, alignment: .leading)
    }
}

// MARK: Epizoda

struct DrEpisodeRow: View {
    let e: DrEpisode
    let accent: Color
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Color.clear
                .frame(width: 150, height: 84)
                .overlay(DrImage(url: e.still))
                .overlay(alignment: .bottom) {
                    if e.progress > 0.02 && !e.watched {
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Rectangle().fill(Color.white.opacity(0.25))
                                Rectangle().fill(accent).frame(width: g.size.width * CGFloat(min(e.progress, 1)))
                            }
                        }
                        .frame(height: 3)
                    }
                }
                .overlay(alignment: .topTrailing) {
                    if e.watched {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 18))
                            .foregroundStyle(Color.white, accent)
                            .padding(5)
                    }
                }
                .overlay {
                    if !e.upcoming {
                        Image(systemName: "play.fill")
                            .font(.system(size: 14))
                            .foregroundColor(.white)
                            .frame(width: 32, height: 32)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                .opacity(e.watched ? 0.7 : 1)
            VStack(alignment: .leading, spacing: 3) {
                Text("\(e.number). \(e.title)")
                    .font(.subheadline.weight(.semibold))
                    .foregroundColor(.white)
                    .lineLimit(2)
                if !e.info.isEmpty {
                    Text(e.info)
                        .font(.caption)
                        .foregroundColor(e.upcoming ? accent : Color.white.opacity(0.55))
                }
                if !e.overview.isEmpty {
                    Text(e.overview)
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.65))
                        .lineLimit(2)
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
                        .foregroundColor(.white)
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
                .foregroundColor(.white)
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
                            .foregroundColor(on ? Color(hex: "#facc15") : Color.white.opacity(0.35))
                            .frame(maxWidth: .infinity, minHeight: 36)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
