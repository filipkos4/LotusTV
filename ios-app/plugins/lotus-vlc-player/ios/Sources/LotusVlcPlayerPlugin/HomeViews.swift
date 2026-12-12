import Foundation
import SwiftUI
import Combine

// MARK: Stanje (dolazi iz JS-a kao JSON)

struct HmPlay: Codable { var label: String; var href: String }
struct HmSlide: Codable, Identifiable {
    var id: String
    var href: String
    var title: String
    var image: String?
    var backdrop: String?
    var logo: String?
    var line: String
    var status: String?
    var rating: String?
    var overview: String
    var genres: [String]
    var play: HmPlay?
}
struct HmCw: Codable {
    var videoId: String
    var metaId: String
    var seriesHref: String
    var playLabel: String
    var canMark: Bool
    var markLabel: String
    var canRestart: Bool
}
struct HmCard: Codable, Identifiable {
    var id: String
    var href: String
    var title: String
    var image: String?
    var label: String?
    var sub: String?
    var badge: String?
    var badgeAccent: Bool?
    var progress: Double?
    var rating: String?
    var rank: Int?
    var cw: HmCw?
}
struct HmRow: Codable, Identifiable {
    var id: String
    var title: String
    var style: String
    var more: String?
    var items: [HmCard]
}
struct HmInset: Codable { var left: Double; var bottom: Double }
struct HmState: Codable {
    var slides: [HmSlide]
    var rows: [HmRow]
    var autoplay: Bool
    var accent: String
    var inset: HmInset
}

final class HomeModel: ObservableObject {
    @Published var state: HmState?
    @Published var loadError: String?
    /// false dok je početna skrivena (druga kartica, serija, video): vrtuljak miruje
    @Published var visible = true
    private(set) var version = 0
    var emit: (String, [String: Any]) -> Void = { _, _ in }

    func load(_ json: String) {
        do {
            state = try JSONDecoder().decode(HmState.self, from: Data(json.utf8))
            loadError = nil
            version += 1
        } catch {
            loadError = "\(error)"
        }
    }

    func act(_ name: String, _ value: String? = nil) {
        var d: [String: Any] = ["name": name]
        if let v = value { d["value"] = v }
        emit("action", d)
    }

    /// Povuci za osvježavanje: čekaj nove podatke (najviše 10 s)
    @MainActor func refresh() async {
        let v = version
        act("refresh")
        for _ in 0..<40 {
            try? await Task.sleep(nanoseconds: 250_000_000)
            if version != v { break }
        }
    }
}

// MARK: Pomoćno

/// Slika s mreže koja popuni okvir; poravnanje odlučuje koji dio ostaje vidljiv.
struct HmImage: View {
    let url: String?
    var alignment: Alignment = .center
    var body: some View {
        Color.white.opacity(0.06)
            .overlay(inner, alignment: alignment)
            .clipped()
    }

    @ViewBuilder private var inner: some View {
        if let u = url, let url = URL(string: u) {
            AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.25))) { phase in
                if case .success(let img) = phase {
                    img.resizable().aspectRatio(contentMode: .fill)
                } else {
                    Color.clear
                }
            }
        }
    }
}

struct HmPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

/// Tamni prijelaz ispod donje trake s karticama: sadržaj se ne vidi oštro ispod i oko nje
struct BottomFade: ViewModifier {
    func body(content: Content) -> some View {
        content.overlay(
            GeometryReader { g in
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    LinearGradient(colors: [Color.black.opacity(0), Color.black.opacity(0.8), Color.black],
                                   startPoint: .top, endPoint: .bottom)
                        .frame(height: g.safeAreaInsets.bottom * 0.8 + 28)
                }
                .ignoresSafeArea(edges: .bottom)
            }
            .allowsHitTesting(false)
        )
    }
}

private struct HmOffsetKey: PreferenceKey {
    static let defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

// MARK: Ekran

struct HomeRoot: View {
    @ObservedObject var model: HomeModel
    var body: some View {
        Group {
            if let s = model.state {
                HomePage(model: model, s: s)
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

struct HomePage: View {
    @ObservedObject var model: HomeModel
    let s: HmState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var scrolled = false
    @State private var heroOff = false

    private var wide: Bool { sizeClass == .regular }
    private var accent: Color { Color(hex: s.accent) }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .top) {
                Color.black.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if s.slides.isEmpty {
                            Color.clear.frame(height: geo.safeAreaInsets.top + 64)
                        } else {
                            HmHero(model: model, slides: s.slides, autoplay: s.autoplay && model.visible && !heroOff, wide: wide, size: geo.size, top: geo.safeAreaInsets.top)
                        }
                        LazyVStack(alignment: .leading, spacing: wide ? 40 : 30) {
                            ForEach(s.rows) { r in
                                HmRowView(model: model, row: r, width: geo.size.width, wide: wide, accent: accent)
                            }
                        }
                        .padding(.top, s.slides.isEmpty ? 0 : (wide ? -36 : 6))
                        .padding(.bottom, 32)
                    }
                    // položaj sadržaja u odnosu na ekran (ne na ScrollView): za gornju traku
                    .background(
                        GeometryReader { g in
                            Color.clear.preference(key: HmOffsetKey.self, value: g.frame(in: .named("homeRoot")).minY)
                        }
                    )
                }
                .onPreferenceChange(HmOffsetKey.self) { y in
                    let v = y + geo.safeAreaInsets.top < -40
                    if v != scrolled { withAnimation(.easeOut(duration: 0.2)) { scrolled = v } }
                    // naslovna većinom izvan ekrana: bez automatskog listanja
                    let off = y + geo.safeAreaInsets.top < -geo.size.height * 0.5
                    if off != heroOff { heroOff = off }
                }
                .ignoresSafeArea(edges: .top)
                .refreshable { await model.refresh() }
                if !wide { topBar }
            }
            .coordinateSpace(name: "homeRoot")
        }
        .modifier(BottomFade())
        .tint(accent)
    }

    private var topBar: some View {
        HStack {
            HStack(spacing: 8) {
                LotusShape().frame(width: 28, height: 28)
                (Text("Lotus") + Text("TV").foregroundColor(accent))
                    .font(.system(size: 20, weight: .bold))
                    .foregroundColor(.white)
            }
            Spacer()
            Button { model.act("open", "/settings/") } label: {
                Image(systemName: "person")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(width: 36, height: 36)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("Postavke")
        }
        .padding(.horizontal, 16)
        .frame(height: 48)
        .background(
            Group {
                if scrolled {
                    Rectangle().fill(.ultraThinMaterial)
                } else {
                    LinearGradient(colors: [Color.black.opacity(0.6), Color.clear], startPoint: .top, endPoint: .bottom)
                }
            }
            .ignoresSafeArea(edges: .top)
        )
    }
}

// MARK: Naslovna (vrtuljak)

struct HmHero: View {
    @ObservedObject var model: HomeModel
    let slides: [HmSlide]
    let autoplay: Bool
    let wide: Bool
    let size: CGSize
    let top: CGFloat
    @State private var page = 0
    /// promjenu slajda napravio je tajmer (ne korisnik)
    @State private var autoStep = false
    private let timer = Timer.publish(every: 8, on: .main, in: .common).autoconnect()

    private var height: CGFloat {
        wide ? min(max(size.height * 0.78, 480), 760) + top : max(size.height * 0.84, 540) + top
    }

    var body: some View {
        TabView(selection: $page) {
            ForEach(Array(slides.enumerated()), id: \.element.id) { i, sl in
                slide(sl).tag(i)
            }
        }
        .tabViewStyle(.page(indexDisplayMode: .never))
        .frame(height: height)
        .overlay(alignment: wide ? .bottomTrailing : .bottom) { dots }
        .onReceive(timer) { _ in
            guard autoplay, slides.count > 1 else { return }
            autoStep = true
            withAnimation(.easeInOut(duration: 0.6)) { page = (page + 1) % slides.count }
        }
        .onChange(of: slides.count) { n in if page >= n { page = 0 } }
        .onChange(of: page) { p in
            // "Pusti" kreće odmah: izvori se traže za slajd koji si sam otvorio
            // (ne za svaku automatsku promjenu, to bi stalno opterećivalo addone)
            if autoStep { autoStep = false; return }
            if slides.indices.contains(p), let h = slides[p].play?.href { model.act("prefetch", h) }
        }
    }

    @ViewBuilder private var dots: some View {
        if slides.count > 1 {
            HStack(spacing: 7) {
                ForEach(slides.indices, id: \.self) { n in
                    Capsule()
                        .fill(Color.white.opacity(n == page ? 1 : 0.45))
                        .frame(width: n == page ? 26 : 7, height: 7)
                        .onTapGesture { withAnimation { page = n } }
                }
            }
            .animation(.easeOut(duration: 0.25), value: page)
            .padding(.bottom, wide ? 60 : 22)
            .padding(.trailing, wide ? 40 : 0)
        }
    }

    private func slide(_ sl: HmSlide) -> some View {
        ZStack(alignment: wide ? .bottomLeading : .bottom) {
            HmImage(url: wide ? sl.backdrop : sl.image, alignment: .top)
                .frame(width: size.width, height: height)
                .contentShape(Rectangle())
                .onTapGesture { model.act("open", sl.href) }
            if wide {
                LinearGradient(colors: [Color.black.opacity(0.9), Color.black.opacity(0.4), Color.clear], startPoint: .leading, endPoint: UnitPoint(x: 0.75, y: 0.5))
                    .allowsHitTesting(false)
            }
            LinearGradient(colors: [Color.black.opacity(0.45), Color.clear, Color.clear, Color.black.opacity(0.55), Color.black],
                           startPoint: .top, endPoint: .bottom)
                .allowsHitTesting(false)
            if wide { wideInfo(sl) } else { phoneInfo(sl) }
        }
        .frame(width: size.width, height: height)
        .clipped()
    }

    @ViewBuilder private func logoOrTitle(_ sl: HmSlide, maxW: CGFloat, maxH: CGFloat, leading: Bool) -> some View {
        let title = Text(sl.title)
            .font(.system(size: wide ? 52 : 36, weight: .black))
            .multilineTextAlignment(leading ? .leading : .center)
            .foregroundColor(.white)
            .shadow(color: .black.opacity(0.6), radius: 10)
        if let l = sl.logo, let url = URL(string: l) {
            AsyncImage(url: url) { phase in
                if case .success(let img) = phase {
                    img.resizable().aspectRatio(contentMode: .fit)
                        .shadow(color: .black.opacity(0.8), radius: 14, y: 4)
                } else {
                    title
                }
            }
            .frame(maxWidth: maxW, maxHeight: maxH, alignment: leading ? .leading : .center)
        } else {
            title
        }
    }

    private func phoneInfo(_ sl: HmSlide) -> some View {
        VStack(spacing: 10) {
            logoOrTitle(sl, maxW: size.width * 0.78, maxH: 96, leading: false)
                .padding(.bottom, 6)
            Text(sl.line)
                .font(.system(size: 15, weight: .semibold))
                .foregroundColor(.white.opacity(0.95))
            HStack(spacing: 10) {
                if let st = sl.status {
                    Text(st.uppercased())
                        .font(.system(size: 12, weight: .bold))
                        .kerning(1.4)
                        .padding(.horizontal, 9).padding(.vertical, 3)
                        .overlay(RoundedRectangle(cornerRadius: 7).stroke(Color.white.opacity(0.6), lineWidth: 1))
                }
                if sl.status != nil && sl.rating != nil { Text("•").foregroundColor(.white.opacity(0.5)) }
                if let r = sl.rating { ratingBadge(r) }
            }
            buttons(sl).padding(.top, 10)
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 52)
    }

    private func wideInfo(_ sl: HmSlide) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("POPULARNO U KINI")
                .font(.system(size: 12, weight: .bold))
                .kerning(3)
                .foregroundColor(Color(hex: "#f5c56b"))
            logoOrTitle(sl, maxW: 440, maxH: 130, leading: true)
            HStack(spacing: 8) {
                if let r = sl.rating { ratingBadge(r) }
                ForEach(sl.genres, id: \.self) { g in
                    Text(g)
                        .font(.caption.weight(.medium))
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background(Color.white.opacity(0.08), in: Capsule())
                        .overlay(Capsule().stroke(Color.white.opacity(0.2), lineWidth: 1))
                }
            }
            if !sl.overview.isEmpty {
                Text(sl.overview)
                    .font(.body)
                    .foregroundColor(.white.opacity(0.85))
                    .lineLimit(3)
            }
            buttons(sl).padding(.top, 6)
        }
        .frame(maxWidth: 560, alignment: .leading)
        .padding(.leading, 40)
        .padding(.bottom, 90)
    }

    private func ratingBadge(_ r: String) -> some View {
        HStack(spacing: 5) {
            Text("TMDB")
                .font(.system(size: 10, weight: .black))
                .foregroundColor(.black)
                .padding(.horizontal, 4).padding(.vertical, 1)
                .background(Color(hex: "#f5c56b"), in: RoundedRectangle(cornerRadius: 3))
            Text(r).font(.system(size: 14, weight: .bold)).foregroundColor(Color(hex: "#f5c56b"))
        }
    }

    private func buttons(_ sl: HmSlide) -> some View {
        HStack(spacing: 12) {
            if let p = sl.play {
                Button { model.act("open", p.href) } label: {
                    Label(p.label, systemImage: "play.fill")
                        .font(.system(size: 17, weight: .bold))
                        .lineLimit(1)
                        .padding(.horizontal, 26)
                        .frame(height: 48)
                        .background(Color.white, in: Capsule())
                        .foregroundColor(.black)
                }
                .buttonStyle(HmPress())
            }
            Button { model.act("open", sl.href) } label: {
                Text("Detalji")
                    .font(.system(size: 17, weight: .bold))
                    .padding(.horizontal, 26)
                    .frame(height: 48)
                    .background(.ultraThinMaterial, in: Capsule())
                    .overlay(Capsule().stroke(Color.white.opacity(0.18), lineWidth: 1))
                    .foregroundColor(.white)
            }
            .buttonStyle(HmPress())
        }
    }
}

// MARK: Redovi

struct HmRowView: View {
    @ObservedObject var model: HomeModel
    let row: HmRow
    let width: CGFloat
    let wide: Bool
    let accent: Color

    private var pad: CGFloat { wide ? 32 : 16 }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text(row.title)
                    .font(.system(size: wide ? 24 : 21, weight: .bold))
                    .foregroundColor(.white)
                    .lineLimit(1)
                Spacer(minLength: 8)
                if let m = row.more {
                    Button { model.act("open", m) } label: {
                        HStack(spacing: 3) {
                            Text("Sve")
                            Image(systemName: "chevron.right").font(.caption.weight(.bold))
                        }
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(.white.opacity(0.6))
                    }
                }
            }
            .padding(.horizontal, pad)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: row.style == "top" ? 6 : 12) {
                    ForEach(row.items) { c in card(c) }
                }
                .padding(.horizontal, pad)
                .padding(.vertical, 2)
            }
        }
    }

    @ViewBuilder private func card(_ c: HmCard) -> some View {
        switch row.style {
        case "continue": continueCard(c)
        case "wide": wideCard(c)
        case "top": topCard(c)
        default: posterCard(c)
        }
    }

    private func open(_ c: HmCard) { model.act("open", c.href) }

    // Nastavi gledati
    private func continueCard(_ c: HmCard) -> some View {
        let w = wide ? 320 : min(width * 0.8, 360)
        return Button { open(c) } label: {
            ZStack(alignment: .bottomLeading) {
                HmImage(url: c.image)
                LinearGradient(colors: [Color.black.opacity(0.95), Color.black.opacity(0.35), Color.clear], startPoint: .bottom, endPoint: .top)
                VStack(alignment: .leading, spacing: 1) {
                    if let l = c.label { Text(l).font(.system(size: 12, weight: .heavy)).foregroundColor(.white.opacity(0.9)) }
                    Text(c.title).font(.system(size: 18, weight: .heavy)).foregroundColor(.white).lineLimit(1)
                    if let s = c.sub { Text(s).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.6)).lineLimit(1) }
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.white.opacity(0.15))
                            Capsule().fill(Color.white).frame(width: g.size.width * CGFloat(min(max(c.progress ?? 0, 0), 1)))
                        }
                    }
                    .frame(height: 3)
                    .padding(.top, 7)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 12)
            }
            .frame(width: w, height: w / 16 * 9.4)
            .overlay(alignment: .topTrailing) { badge(c).padding(12) }
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
            .shadow(color: .black.opacity(0.5), radius: 12, y: 6)
        }
        .buttonStyle(HmPress())
        .contextMenu {
            if let cw = c.cw {
                Button { open(c) } label: { Label(cw.playLabel, systemImage: "play.fill") }
                Button { model.act("open", cw.seriesHref) } label: { Label("Otvori seriju", systemImage: "info.circle") }
                if cw.canMark {
                    Button { model.act("cwMark", cw.videoId) } label: { Label(cw.markLabel, systemImage: "checkmark.circle") }
                }
                if cw.canRestart {
                    Button { model.act("cwRestart", cw.videoId) } label: { Label("Počni epizodu ispočetka", systemImage: "arrow.counterclockwise") }
                }
                Button(role: .destructive) { model.act("cwRemove", cw.metaId) } label: { Label("Ukloni iz „Nastavi gledati”", systemImage: "xmark.circle") }
            }
        }
    }

    @ViewBuilder private func badge(_ c: HmCard) -> some View {
        if let b = c.badge {
            let on = c.badgeAccent ?? false
            Text(b)
                .font(.system(size: 12, weight: .bold))
                .foregroundColor(.white)
                .padding(.horizontal, 10).padding(.vertical, 4)
                .background(
                    Group {
                        if on {
                            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(accent)
                        } else {
                            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(.ultraThinMaterial)
                        }
                    }
                )
        }
    }

    // Nove epizode
    private func wideCard(_ c: HmCard) -> some View {
        let w = wide ? 288 : min(width * 0.64, 300)
        return Button { open(c) } label: {
            ZStack(alignment: .bottomLeading) {
                HmImage(url: c.image)
                LinearGradient(colors: [Color.black.opacity(0.95), Color.black.opacity(0.2), Color.clear], startPoint: .bottom, endPoint: .top)
                VStack(alignment: .leading, spacing: 1) {
                    if let l = c.label { Text(l).font(.system(size: 12, weight: .heavy)).foregroundColor(.white.opacity(0.85)).lineLimit(1) }
                    Text(c.title).font(.system(size: 16, weight: .heavy)).foregroundColor(.white).lineLimit(1)
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 10)
            }
            .frame(width: w, height: w * 9 / 16)
            .overlay(alignment: .topLeading) { badge(c).padding(12) }
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
        }
        .buttonStyle(HmPress())
    }

    // Plakat
    private func posterCard(_ c: HmCard) -> some View {
        let w = wide ? 176 : min(width * 0.34, 200)
        return Button { open(c) } label: {
            VStack(alignment: .leading, spacing: 3) {
                ZStack(alignment: .bottomLeading) {
                    if c.image != nil {
                        HmImage(url: c.image)
                    } else {
                        LinearGradient(colors: [accent.opacity(0.35), Color.white.opacity(0.06)], startPoint: .topLeading, endPoint: .bottomTrailing)
                        Text(c.title).font(.system(size: 14, weight: .bold)).foregroundColor(.white).padding(10)
                    }
                }
                .frame(width: w, height: w * 1.5)
                .overlay(alignment: .topLeading) {
                    if let r = c.rating {
                        HStack(spacing: 2) {
                            Text("★").foregroundColor(Color(hex: "#f5c56b"))
                            Text(r).foregroundColor(.white)
                        }
                        .font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(.ultraThinMaterial, in: Capsule())
                        .padding(6)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Color.white.opacity(0.05), lineWidth: 1))
                .shadow(color: .black.opacity(0.4), radius: 8, y: 4)
                Text(c.title)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(.white)
                    .lineLimit(1)
                    .padding(.top, 5)
                if let s = c.sub, !s.isEmpty {
                    Text(s).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.55)).lineLimit(1)
                }
            }
            .frame(width: w, alignment: .leading)
        }
        .buttonStyle(HmPress())
    }

    // Top 10: veliki broj uz plakat
    private func topCard(_ c: HmCard) -> some View {
        let w = wide ? 144 : min(width * 0.28, 150)
        let size: CGFloat = wide ? 150 : 118
        return Button { open(c) } label: {
            HStack(alignment: .bottom, spacing: -18) {
                rank(c.rank ?? 0, size: size)
                HmImage(url: c.image)
                    .frame(width: w, height: w * 1.5)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
                    .shadow(color: .black.opacity(0.5), radius: 8, y: 4)
            }
        }
        .buttonStyle(HmPress())
        .accessibilityLabel("\(c.rank ?? 0). \(c.title)")
    }

    /// Broj s obrubom: bijele kopije pomaknute oko crnog broja
    private func rank(_ n: Int, size: CGFloat) -> some View {
        let t = Text("\(n)").font(.system(size: size, weight: .black)).kerning(-size * 0.08)
        let d: CGFloat = 1.6
        return ZStack {
            ForEach(0..<8, id: \.self) { i in
                let a = Double(i) * .pi / 4
                t.foregroundColor(Color.white.opacity(0.55))
                    .offset(x: CGFloat(cos(a)) * d, y: CGFloat(sin(a)) * d)
            }
            t.foregroundColor(.black)
        }
        .fixedSize()
        .offset(y: size * 0.12)
        .accessibilityHidden(true)
    }
}
