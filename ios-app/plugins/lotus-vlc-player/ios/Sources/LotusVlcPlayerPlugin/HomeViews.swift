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
    var zh: String?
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

/// Tamni prijelaz ispod donje trake s karticama: sadržaj se ne vidi oštro ispod i oko nje
struct BottomFade: ViewModifier {
    func body(content: Content) -> some View {
        content.overlay(
            GeometryReader { g in
                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    LinearGradient(colors: [Lt.ink.opacity(0), Lt.ink.opacity(0.8), Lt.ink],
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
                Lt.ink.ignoresSafeArea()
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
                        .padding(.top, s.slides.isEmpty ? 0 : (wide ? 4 : 10))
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

    private var today: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "hr_HR")
        f.dateFormat = "EEEE, d. MMMM"
        return f.string(from: Date()).capitalized(with: Locale(identifier: "hr_HR"))
    }

    private var topBar: some View {
        HStack {
            Text("LOTUS")
                .font(.system(size: 14, weight: .heavy))
                .kerning(5)
                .foregroundColor(Lt.gold)
            Spacer()
            if !scrolled {
                Text(today).font(.system(size: 13, weight: .semibold)).foregroundColor(Lt.ivory.opacity(0.55))
            }
            Button { model.act("open", "/settings/") } label: {
                Image(systemName: "person")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(Lt.ivory)
                    .frame(width: 34, height: 34)
                    .overlay(Circle().stroke(Lt.gold.opacity(0.35), lineWidth: 1))
            }
            .accessibilityLabel("Postavke")
            .padding(.leading, 8)
        }
        .padding(.horizontal, 20)
        .frame(height: 48)
        .background(
            Group {
                if scrolled {
                    Rectangle().fill(.ultraThinMaterial)
                } else {
                    Color.clear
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
    @State private var lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled

    /// promjer vrata
    private var gate: CGFloat {
        wide ? min(size.height * 0.56, size.width * 0.4, 470) : min(size.width * 0.76, 330)
    }
    private var height: CGFloat {
        wide ? gate + 150 + top : top + 58 + gate + 210
    }
    private var current: HmSlide? { slides.indices.contains(page) ? slides[page] : slides.first }

    var body: some View {
        ZStack(alignment: .top) {
            // svjetlo iz trenutne serije i tuš-brda iza vrata
            AmbientGlow(url: current?.backdrop, opacity: 0.5)
                .frame(width: size.width, height: height)
                .id(current?.id)
                .transition(.opacity)
            InkHills()
                .frame(width: size.width, height: gate * 0.7)
                .offset(y: wide ? top + 40 + gate * 0.45 : top + 58 + gate * 0.5)
                .opacity(0.9)
            TabView(selection: $page) {
                ForEach(Array(slides.enumerated()), id: \.element.id) { i, sl in
                    slide(sl).tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .frame(height: height)
            .overlay(alignment: .bottom) { dots }
        }
        .frame(width: size.width, height: height)
        .clipped()
        .animation(.easeInOut(duration: 0.6), value: page)
        // tajmer postoji samo dok se vrtuljak smije listati (ne budi procesor dok je
        // početna skrivena, odlistana, tijekom gledanja ili u načinu štednje energije)
        .task(id: autoplay && slides.count > 1 && !lowPower) {
            guard autoplay, slides.count > 1, !lowPower else { return }
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 9_000_000_000)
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
            // "Pusti" kreće odmah: izvori se traže za slajd koji si sam otvorio
            // (ne za svaku automatsku promjenu, to bi stalno opterećivalo addone)
            if autoStep { autoStep = false; return }
            if !lowPower, slides.indices.contains(p), let h = slides[p].play?.href { model.act("prefetch", h) }
        }
    }

    @ViewBuilder private var dots: some View {
        if slides.count > 1 {
            HStack(spacing: 8) {
                ForEach(slides.indices, id: \.self) { n in
                    Circle()
                        .fill(n == page ? Lt.gold : Color.white.opacity(0.25))
                        .frame(width: n == page ? 8 : 5, height: n == page ? 8 : 5)
                        .overlay(Circle().stroke(Lt.gold.opacity(n == page ? 0.5 : 0), lineWidth: 1).padding(-3))
                        .onTapGesture { withAnimation { page = n } }
                }
            }
            .animation(.easeOut(duration: 0.25), value: page)
            .padding(.bottom, wide ? 26 : 8)
        }
    }

    private func gateView(_ sl: HmSlide) -> some View {
        MoonGate(size: gate) {
            ZStack {
                HmImage(url: sl.backdrop ?? sl.image)
                LinearGradient(colors: [.clear, Lt.ink.opacity(0.35)], startPoint: .top, endPoint: .bottom)
                if let zh = ZhTitle.usable(sl.zh) {
                    ZhTitle(text: zh, width: gate * 0.84)
                }
            }
        }
        .contentShape(Circle())
        .onTapGesture { model.act("open", sl.href) }
        .accessibilityElement()
        .accessibilityLabel(sl.title)
        .accessibilityAddTraits(.isButton)
    }

    @ViewBuilder private func slide(_ sl: HmSlide) -> some View {
        if wide {
            HStack(spacing: 48) {
                gateView(sl)
                info(sl, leading: true)
                    .frame(maxWidth: 480, alignment: .leading)
            }
            .padding(.top, top + 40)
            .padding(.horizontal, 40)
            .frame(width: size.width, height: height, alignment: .top)
        } else {
            VStack(spacing: 0) {
                gateView(sl).padding(.top, top + 58)
                info(sl, leading: false).padding(.top, 22).padding(.horizontal, 24)
                Spacer(minLength: 0)
            }
            .frame(width: size.width, height: height)
        }
    }

    private func info(_ sl: HmSlide, leading: Bool) -> some View {
        VStack(alignment: leading ? .leading : .center, spacing: 8) {
            if leading, let st = sl.status {
                Text(st.uppercased()).font(.system(size: 12, weight: .heavy)).kerning(3).foregroundColor(Lt.gold)
            }
            Text(sl.title)
                .font(Lt.serif(leading ? 46 : 30, .bold))
                .foregroundColor(Lt.ivory)
                .multilineTextAlignment(leading ? .leading : .center)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
            HStack(spacing: 8) {
                Text(([sl.genres.first].compactMap { $0 } + (sl.status.map { [$0] } ?? [])).joined(separator: " · ").uppercased())
                    .foregroundColor(Lt.ivory.opacity(0.6))
                if let r = sl.rating { Text("★ \(r)").foregroundColor(Lt.gold) }
            }
            .font(.system(size: 12, weight: .bold))
            .kerning(1.6)
            .lineLimit(1)
            if leading && !sl.overview.isEmpty {
                Text(sl.overview)
                    .font(.system(size: 16))
                    .foregroundColor(Lt.ivory.opacity(0.75))
                    .lineLimit(4)
                    .padding(.top, 4)
            }
            buttons(sl, leading: leading).padding(.top, 10)
        }
    }

    private func buttons(_ sl: HmSlide, leading: Bool) -> some View {
        HStack(spacing: 12) {
            if let p = sl.play {
                Button { model.act("open", p.href) } label: { GateButtonLabel(text: p.label) }
                    .buttonStyle(HmPress())
            }
            if leading || sl.play == nil {
                Button { model.act("open", sl.href) } label: {
                    Text("Detalji")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Lt.ivory.opacity(0.8))
                        .padding(.horizontal, 18)
                        .frame(height: 48)
                }
                .buttonStyle(HmPress())
            }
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
            HStack(alignment: .center, spacing: 12) {
                LtSectionTitle(text: row.title, size: wide ? 25 : 22)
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

    // Nastavi gledati: visoki luk, napredak unutar luka, naslov ispod
    private func continueCard(_ c: HmCard) -> some View {
        let w: CGFloat = wide ? 168 : min(width * 0.36, 150)
        return Button { open(c) } label: {
            VStack(alignment: .leading, spacing: 2) {
                ZStack(alignment: .bottom) {
                    HmImage(url: c.image)
                    LinearGradient(colors: [Lt.ink.opacity(0.85), .clear], startPoint: .bottom, endPoint: .center)
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.white.opacity(0.2))
                            Capsule().fill(Lt.jade).frame(width: g.size.width * CGFloat(min(max(c.progress ?? 0, 0), 1)))
                        }
                    }
                    .frame(height: 3)
                    .padding(.horizontal, 12)
                    .padding(.bottom, 12)
                }
                .frame(width: w, height: w * 1.45)
                .overlay(alignment: .top) { badge(c).padding(.top, w * 0.22) }
                .arch()
                Text(c.title).font(Lt.serif(15, .semibold)).foregroundColor(Lt.ivory).lineLimit(1).padding(.top, 8)
                Text([c.label, c.sub].compactMap { $0 }.joined(separator: " · "))
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(Lt.ivory.opacity(0.5))
                    .lineLimit(1)
            }
            .frame(width: w, alignment: .leading)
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
            if on {
                LtSeal(text: b, color: accent)
            } else {
                Text(b)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Lt.ivory)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Lt.ink.opacity(0.62)))
            }
        }
    }

    // Nove epizode
    private func wideCard(_ c: HmCard) -> some View {
        let w = wide ? 288 : min(width * 0.64, 300)
        return Button { open(c) } label: {
            ZStack(alignment: .bottomLeading) {
                HmImage(url: c.image)
                LinearGradient(colors: [Lt.ink.opacity(0.95), Lt.ink.opacity(0.2), Color.clear], startPoint: .bottom, endPoint: .top)
                VStack(alignment: .leading, spacing: 1) {
                    if let l = c.label { Text(l).font(.system(size: 12, weight: .heavy)).foregroundColor(.white.opacity(0.85)).lineLimit(1) }
                    Text(c.title).font(.system(size: 16, weight: .heavy)).foregroundColor(Lt.ivory).lineLimit(1)
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 10)
            }
            .frame(width: w, height: w * 9 / 16)
            .overlay(alignment: .top) { badge(c).padding(.top, 14) }
            .arch(top: w * 0.32, bottom: 12)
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
                        Text(c.title).font(.system(size: 14, weight: .bold)).foregroundColor(Lt.ivory).padding(10)
                    }
                }
                .frame(width: w, height: w * 1.5)
                .overlay(alignment: .bottomLeading) {
                    if let r = c.rating {
                        HStack(spacing: 2) {
                            Text("★").foregroundColor(Lt.gold)
                            Text(r).foregroundColor(Lt.ivory)
                        }
                        .font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Lt.ink.opacity(0.62), in: Capsule())
                        .padding(6)
                    }
                }
                .arch()
                Text(c.title)
                    .font(Lt.serif(15, .semibold))
                    .foregroundColor(Lt.ivory)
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
                    .arch()
            }
        }
        .buttonStyle(HmPress())
        .accessibilityLabel("\(c.rank ?? 0). \(c.title)")
    }

    /// Broj s obrubom: bijele kopije pomaknute oko crnog broja
    private func rank(_ n: Int, size: CGFloat) -> some View {
        let t = Text("\(n)").font(Lt.serif(size, .black)).kerning(-size * 0.06)
        let d: CGFloat = 1.6
        return ZStack {
            ForEach(0..<8, id: \.self) { i in
                let a = Double(i) * .pi / 4
                t.foregroundColor(Lt.gold.opacity(0.7))
                    .offset(x: CGFloat(cos(a)) * d, y: CGFloat(sin(a)) * d)
            }
            t.foregroundColor(Lt.ink)
        }
        .fixedSize()
        .offset(y: size * 0.12)
        .accessibilityHidden(true)
    }
}
