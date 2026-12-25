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
struct HmState: ScreenState {
    var slides: [HmSlide]
    var rows: [HmRow]
    var autoplay: Bool
    var accent: String
    var inset: ScreenInset
}

// MARK: Pomoćno

/// Slika s mreže koja popuni okvir; poravnanje odlučuje koji dio ostaje vidljiv.
struct HmImage: View {
    let url: String?
    var alignment: Alignment = .center
    var body: some View {
        Color.white.opacity(0.06)
            .overlay(LtImage(url: url, alignment: alignment))
            .clipped()
    }
}

struct HmPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

/// Sadržaj završi iznad donjeg izbornika: iza njega je čista podloga, pa se ništa ne nazire napola
struct BottomFade: ViewModifier {
    func body(content: Content) -> some View {
        content.ltPlainTop().overlay(
            GeometryReader { g in
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    LinearGradient(colors: [Lt.ink.opacity(0), Lt.ink], startPoint: .top, endPoint: .bottom).frame(height: 30)
                    Lt.ink.frame(height: g.safeAreaInsets.bottom + 4)
                }
                .ignoresSafeArea(edges: [.bottom, .horizontal])
            }
            .allowsHitTesting(false)
        )
    }
}

// MARK: Ekran

struct HomePage: View {
    @ObservedObject var model: HomeModel
    let s: HmState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var heroOff = false
    /// slika slajda koji je na ekranu: boja cijele početne
    @State private var ambient: String?

    private var wide: Bool { sizeClass == .regular }
    private var accent: Color { Color(hex: s.accent) }

    var body: some View {
        GeometryReader { geo in
            // vodoravni iPhone: naslovna kao na iPadu (uspravna bi odrezala gumbe)
            let wideHero = wide || geo.size.width > geo.size.height
            ZStack(alignment: .top) {
                LtAmbient(url: ambient ?? s.slides.first?.backdrop)
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if s.slides.isEmpty {
                            Color.clear.frame(height: geo.safeAreaInsets.top + 64)
                        } else {
                            HmHero(model: model, slides: s.slides, ambient: $ambient, autoplay: s.autoplay && model.visible && !heroOff, wide: wideHero, pad: wide ? 32 : 16, lead: geo.safeAreaInsets.leading,
                                   size: CGSize(width: geo.size.width + geo.safeAreaInsets.leading + geo.safeAreaInsets.trailing, height: geo.size.height), top: geo.safeAreaInsets.top)
                                // vodoravni iPhone: slika ide do oba ruba
                                .padding(.leading, -geo.safeAreaInsets.leading)
                                .padding(.trailing, -geo.safeAreaInsets.trailing)
                        }
                        LazyVStack(alignment: .leading, spacing: wide ? 44 : 38) {
                            ForEach(s.rows) { r in
                                HmRowView(model: model, row: r, width: geo.size.width, wide: wide, accent: accent)
                            }
                        }
                        .padding(.top, s.slides.isEmpty ? 0 : (wide ? -20 : wideHero ? -12 : 14))
                        .padding(.bottom, 32)
                    }
                }
                // naslovna većinom izvan ekrana: bez automatskog listanja
                .onScrollPast(geo.size.height * 0.5) { heroOff = $0 }
                .ignoresSafeArea(edges: .top)
                .refreshable { await model.refresh() }
            }
        }
        .modifier(BottomFade())
        .tint(accent)
    }
}

// MARK: Naslovna (vrtuljak)

struct HmHero: View {
    @ObservedObject var model: HomeModel
    let slides: [HmSlide]
    @Binding var ambient: String?
    let autoplay: Bool
    let wide: Bool
    /// lijeva margina, ista kao u redovima ispod
    let pad: CGFloat
    /// širina izreza s lijeve strane (vodoravni iPhone)
    let lead: CGFloat
    let size: CGSize
    let top: CGFloat
    @State private var page = 0
    /// promjenu slajda napravio je tajmer (ne korisnik)
    @State private var autoStep = false
    @State private var lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled

    private var height: CGFloat {
        wide ? (size.height < 480 ? size.height : min(max(size.height * 0.78, 480), 760)) + top : max(size.height * 0.84, 560) + top
    }

    var body: some View {
        pager
        .frame(height: height)
        .overlay(alignment: .bottomTrailing) { dots }
        // tajmer postoji samo dok se vrtuljak smije listati (ne budi procesor dok je
        // početna skrivena, odlistana, tijekom gledanja ili u načinu štednje energije)
        .task(id: autoplay && slides.count > 1 && !lowPower) {
            guard autoplay, slides.count > 1, !lowPower else { return }
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 8_000_000_000)
                if Task.isCancelled { return }
                autoStep = true
                withAnimation(.easeInOut(duration: 0.6)) { page = (page + 1) % slides.count }
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSProcessInfoPowerStateDidChange)) { _ in
            DispatchQueue.main.async { lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled }
        }
        .onChange(of: slides.count) { n in if page >= n { page = 0 } }
        .onChange(of: page) { p in
            if slides.indices.contains(p) { ambient = slides[p].backdrop }
            // "Pusti" kreće odmah: izvori se traže za slajd koji si sam otvorio
            // (ne za svaku automatsku promjenu, to bi stalno opterećivalo addone)
            if autoStep { autoStep = false; return }
            if !lowPower, slides.indices.contains(p), let h = slides[p].play?.href { model.act("prefetch", h) }
        }
    }

    @ViewBuilder private var pager: some View {
        if lead > 0 {
            // vodoravni iPhone: TabView zbog izreza kamere pomakne slajd pa se vidi rub susjednoga,
            // zato se ovdje slajdovi pretapaju, a prst u stranu mijenja slajd
            ZStack {
                if slides.indices.contains(page) { slide(slides[page]).id(slides[page].id).transition(.opacity) }
            }
            .simultaneousGesture(DragGesture(minimumDistance: 24).onEnded { g in
                guard abs(g.translation.width) > 50, abs(g.translation.width) > abs(g.translation.height) * 1.5 else { return }
                let n = page + (g.translation.width < 0 ? 1 : -1)
                if slides.indices.contains(n) { withAnimation(.easeInOut(duration: 0.4)) { page = n } }
            })
        } else {
            TabView(selection: $page) {
                ForEach(Array(slides.enumerated()), id: \.element.id) { i, sl in slide(sl).tag(i) }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
        }
    }

    @ViewBuilder private var dots: some View {
        if slides.count > 1 {
            HStack(spacing: 6) {
                ForEach(slides.indices, id: \.self) { n in
                    Circle()
                        .fill(Color.white.opacity(n == page ? 0.95 : 0.3))
                        .frame(width: 6, height: 6)
                        .onTapGesture { withAnimation { page = n } }
                }
            }
            .animation(.easeOut(duration: 0.25), value: page)
            .padding(.bottom, wide ? 61 : 41)
            .padding(.trailing, pad)
        }
    }

    private func slide(_ sl: HmSlide) -> some View {
        ZStack(alignment: .bottomLeading) {
            HmImage(url: wide ? sl.backdrop : sl.image, alignment: .top)
                .frame(width: size.width, height: height)
                // slika se pretapa u boju ekrana
                .mask(LinearGradient(stops: [.init(color: .black, location: 0.5), .init(color: .black.opacity(0.3), location: 0.78), .init(color: .clear, location: 1)],
                                     startPoint: .top, endPoint: .bottom))
                .contentShape(Rectangle())
                .onTapGesture { model.act("open", sl.href) }
            if wide {
                LinearGradient(colors: [Lt.ink.opacity(0.75), Lt.ink.opacity(0.3), Color.clear], startPoint: .leading, endPoint: UnitPoint(x: 0.75, y: 0.5))
                    .allowsHitTesting(false)
            }
            LinearGradient(stops: [.init(color: Lt.ink.opacity(0.3), location: 0), .init(color: .clear, location: 0.18), .init(color: .clear, location: 0.45),
                                   .init(color: Lt.ink.opacity(0.5), location: 0.8), .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .allowsHitTesting(false)
            if wide { wideInfo(sl) } else { phoneInfo(sl) }
        }
        .frame(width: size.width, height: height)
        .clipped()
    }

    @ViewBuilder private func logoOrTitle(_ sl: HmSlide, maxW: CGFloat, maxH: CGFloat) -> some View {
        let title = Text(sl.title)
            .font(Lt.title(wide ? 52 : 40))
            .foregroundColor(Lt.ivory)
            .lineLimit(3)
        if let l = sl.logo, let url = URL(string: l) {
            AsyncImage(url: url) { phase in
                if case .success(let img) = phase {
                    img.resizable().aspectRatio(contentMode: .fit)
                } else {
                    title
                }
            }
            .frame(maxWidth: maxW, maxHeight: maxH, alignment: .bottomLeading)
        } else {
            title
        }
    }

    private func line(_ sl: HmSlide) -> some View {
        Text([sl.rating.map { "★ \($0)" } ?? "", sl.line, sl.status ?? ""].filter { !$0.isEmpty }.joined(separator: "  ·  "))
            .font(.system(size: 15, weight: .medium))
            .foregroundColor(.white.opacity(0.72))
            .lineLimit(1)
    }

    private func phoneInfo(_ sl: HmSlide) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            logoOrTitle(sl, maxW: size.width * 0.7, maxH: 92)
            line(sl)
            if !sl.overview.isEmpty {
                Text(sl.overview).font(.system(size: 15)).lineSpacing(2).foregroundColor(.white.opacity(0.82)).lineLimit(3)
            }
            buttons(sl).padding(.top, 8)
        }
        .padding(.horizontal, pad)
        .padding(.bottom, 20)
    }

    private func wideInfo(_ sl: HmSlide) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            logoOrTitle(sl, maxW: 420, maxH: 120)
            line(sl)
            if !sl.overview.isEmpty {
                Text(sl.overview)
                    .font(.system(size: 16))
                    .lineSpacing(3)
                    .foregroundColor(.white.opacity(0.8))
                    .lineLimit(4)
            }
            buttons(sl).padding(.top, 8)
        }
        .frame(maxWidth: 520, alignment: .leading)
        .padding(.leading, pad + lead)
        .padding(.bottom, 40)
    }

    private func buttons(_ sl: HmSlide) -> some View {
        HStack(spacing: 10) {
            if let p = sl.play {
                Button { model.act("open", p.href) } label: {
                    Label(p.label, systemImage: "play.fill")
                        .lineLimit(1)
                        .padding(.horizontal, 24)
                        .frame(height: 48)
                        .background(Lt.ivory, in: Capsule())
                        .foregroundColor(Lt.ink)
                }
                .buttonStyle(HmPress())
            }
            Button { model.act("open", sl.href) } label: {
                Text("Detalji")
                    .padding(.horizontal, 22)
                    .frame(height: 48)
                    .foregroundColor(Lt.ivory)
                    .ltGlass(Capsule())
            }
            .buttonStyle(HmPress())
        }
        .font(.system(size: 16, weight: .semibold))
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
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                LtSectionTitle(text: row.title, size: wide ? 26 : 22)
                if let m = row.more {
                    Button("Sve") { model.act("open", m) }
                        .font(.system(size: 15, weight: .medium))
                        .foregroundColor(Lt.soft)
                }
            }
            .padding(.horizontal, pad)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: wide ? 16 : 12) {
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
        default: posterCard(c)
        }
    }

    private func open(_ c: HmCard) { model.act("open", c.href) }

    // Nastavi gledati
    private func continueCard(_ c: HmCard) -> some View {
        Button { open(c) } label: {
            LtWide(title: c.title, image: c.image, sub: [c.label, c.badge].compactMap { $0 }.joined(separator: " · "),
                   progress: c.progress, width: wide ? 320 : min(width * 0.78, 360), accent: accent)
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

    // Nove epizode
    private func wideCard(_ c: HmCard) -> some View {
        Button { open(c) } label: {
            LtWide(title: c.title, image: c.image, sub: [c.badge, c.label].compactMap { $0 }.joined(separator: " · "),
                   fresh: c.badgeAccent ?? false, width: wide ? 288 : min(width * 0.64, 300), accent: accent)
        }
        .buttonStyle(HmPress())
    }

    // Plakat (Top 10 ima i redni broj)
    private func posterCard(_ c: HmCard) -> some View {
        Button { open(c) } label: {
            LtPoster(title: c.title, image: c.image, sub: c.sub, rating: c.rating, rank: c.rank,
                     width: wide ? 176 : min(width * 0.38, 200), accent: accent)
        }
        .buttonStyle(HmPress())
        .accessibilityLabel([c.rank.map { "\($0)." }, c.title].compactMap { $0 }.joined(separator: " "))
    }
}
