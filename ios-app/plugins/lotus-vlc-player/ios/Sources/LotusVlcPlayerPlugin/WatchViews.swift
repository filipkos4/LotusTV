import SwiftUI

// MARK: Podaci (JSON iz aplikacije)

struct WtStatus: Codable { var kind: String; var text: String; var sub: String? }
struct WtOption: Codable, Identifiable { var id: String; var label: String }
struct WtSource: Codable, Identifiable {
    var key: String
    var name: String
    var body: String
    var size: String?
    var tags: [String]
    var best: Bool
    var active: Bool
    var disabled: Bool
    var warn: String?
    var id: String { key }
}
struct WtGroup: Codable, Identifiable { var addon: String; var items: [WtSource]; var id: String { addon } }
struct WtEpisode: Codable, Identifiable {
    var id: String
    var label: String
    var title: String?
    var still: String?
    var current: Bool
    var done: Bool
    var progress: Double
}

struct WtState: ScreenState {
    var title: String
    var zh: String?
    var label: String?
    var episodeTitle: String?
    var backdrop: String?
    var poster: String?
    var logo: String?
    var next: String?
    var status: WtStatus?
    var filters: [WtOption]
    var filter: String
    var loading: Bool
    var groups: [WtGroup]
    var empty: Bool
    var failed: String?
    var episodes: [WtEpisode]
    var accent: String
    var inset: ScreenInset
}

// MARK: Ekran

/// Odabir izvora: mobitel ima sliku serije gore i izvore ispod; iPad/Mac sliku preko
/// cijelog zaslona, naslov i epizode lijevo, a izvore u stupcu desno.
struct WatchPage: View {
    @ObservedObject var model: WatchModel
    let s: WtState
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var wide: Bool { sizeClass == .regular }
    private var accent: Color { Color(hex: s.accent) }

    var body: some View {
        GeometryReader { geo in
            Group {
                if wide && geo.size.width > 760 {
                    wideLayout(geo)
                } else {
                    phoneLayout(geo)
                }
            }
            .overlay(alignment: .topLeading) { backButton.padding(.leading, wide ? 32 : 16).padding(.top, 6) }
        }
        .background(Lt.ink.ignoresSafeArea())
        .tint(accent)
    }

    private var backButton: some View {
        Button { model.act("back") } label: {
            Image(systemName: "chevron.left")
                .font(.system(size: 17, weight: .bold))
                .foregroundColor(Lt.ivory)
                .frame(width: 40, height: 40)
                .background(Circle().fill(.ultraThinMaterial))
                .overlay(Circle().stroke(Color.white.opacity(0.12), lineWidth: 1))
        }
        .accessibilityLabel("Natrag")
    }

    // MARK: Okrugla vrata

    private func gate(_ d: CGFloat) -> some View {
        MoonGate(size: d) {
            ZStack {
                HmImage(url: s.backdrop)
                LinearGradient(colors: [.clear, Lt.ink.opacity(0.3)], startPoint: .top, endPoint: .bottom)
                if let zh = ZhTitle.usable(s.zh) { ZhTitle(text: zh, width: d * 0.84) }
            }
        }
    }

    // MARK: Mobitel

    private func phoneLayout(_ geo: GeometryProxy) -> some View {
        let d = min(geo.size.width * 0.62, 260)
        let top = geo.safeAreaInsets.top
        return ScrollView {
            VStack(spacing: 0) {
                ZStack(alignment: .top) {
                    AmbientGlow(url: s.backdrop, opacity: 0.5)
                        .frame(width: geo.size.width, height: top + d + 120)
                    InkHills()
                        .frame(width: geo.size.width, height: d * 0.7)
                        .offset(y: top + 40 + d * 0.5)
                    gate(d).padding(.top, top + 40)
                }
                .frame(width: geo.size.width, height: top + 40 + d + 14, alignment: .top)
                titleBlock(center: false).padding(.horizontal, 24).padding(.top, 12)
                sources.padding(.horizontal, 12).padding(.top, 18)
                if !s.episodes.isEmpty {
                    episodes(width: geo.size.width, compact: false).padding(.top, 30)
                }
            }
            .padding(.bottom, 32)
        }
        .ignoresSafeArea(edges: .top)
        .modifier(BottomFade())
    }

    // MARK: iPad / Mac

    private func wideLayout(_ geo: GeometryProxy) -> some View {
        let side = min(600, max(420, geo.size.width * 0.42))
        let d = min(geo.size.height * 0.42, (geo.size.width - side) * 0.55, 380)
        return ZStack {
            AmbientGlow(url: s.backdrop, opacity: 0.45)
                .frame(width: geo.size.width + geo.safeAreaInsets.leading + geo.safeAreaInsets.trailing,
                       height: geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom)
                .ignoresSafeArea()
            InkHills()
                .frame(width: geo.size.width - side, height: geo.size.height * 0.5)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .opacity(0.7)
            HStack(alignment: .top, spacing: 24) {
                VStack(spacing: 0) {
                    Spacer(minLength: 56)
                    gate(d)
                    titleBlock(center: true).padding(.horizontal, 40).padding(.top, 20)
                    Spacer(minLength: 20)
                    if !s.episodes.isEmpty {
                        episodes(width: geo.size.width - side, compact: true).padding(.bottom, 24)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                ScrollView(showsIndicators: false) {
                    sources.padding(.top, 20).padding(.bottom, 32)
                }
                .frame(width: side)
                .padding(.trailing, 20)
            }
        }
    }

    // MARK: Naslov

    private func titleBlock(center: Bool) -> some View {
        VStack(spacing: 5) {
            if let l = s.label {
                Text(l.uppercased()).font(.system(size: 12, weight: .heavy)).kerning(2.5).foregroundColor(Lt.gold)
            }
            Text(s.episodeTitle ?? s.title)
                .font(Lt.serif(center ? 34 : 27, .bold))
                .foregroundColor(Lt.ivory)
                .multilineTextAlignment(.center)
                .lineLimit(3)
                .minimumScaleFactor(0.8)
            if s.episodeTitle != nil {
                Button { model.act("back") } label: {
                    Text(s.title).font(Lt.serif(16, .regular)).foregroundColor(Lt.ivory.opacity(0.6)).lineLimit(1)
                }
                .buttonStyle(.plain)
            }
            if let n = s.next {
                Button { model.act("next") } label: {
                    HStack(spacing: 3) {
                        Text("Sljedeća: \(n)")
                        Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold))
                    }
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(Lt.gold.opacity(0.85))
                    .padding(.top, 4)
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Izvori

    private var sources: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let st = s.status { status(st) }
            filters
            if s.loading && s.groups.isEmpty {
                ForEach(0..<3, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.06)).frame(height: 130)
                }
            }
            ForEach(s.groups) { g in
                VStack(alignment: .leading, spacing: 10) {
                    Text(g.addon)
                        .font(Lt.serif(18, .bold))
                        .foregroundColor(Lt.ivory)
                        .padding(.horizontal, 6)
                        .padding(.top, 10)
                    ForEach(g.items) { src in card(src) }
                }
            }
            if s.empty {
                VStack(spacing: 4) {
                    Text("Nema izvora").font(Lt.serif(17, .bold)).foregroundColor(Lt.ivory)
                    Button("Provjeri addone ›") { model.act("addons") }.font(.system(size: 14, weight: .semibold)).foregroundColor(accent)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 20)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.07)))
            }
            if let f = s.failed {
                Text(f).font(.system(size: 12)).foregroundColor(.white.opacity(0.5)).padding(.horizontal, 4)
            }
        }
    }

    @ViewBuilder private func status(_ st: WtStatus) -> some View {
        switch st.kind {
        case "continue":
            Button { model.act("continue") } label: {
                HStack(spacing: 12) {
                    Image(systemName: "play.fill").font(.system(size: 18))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(st.text).font(.system(size: 16, weight: .heavy))
                        if let sub = st.sub { Text(sub).font(.system(size: 12, weight: .semibold)).opacity(0.6) }
                    }
                    Spacer(minLength: 0)
                }
                .foregroundColor(Lt.ivory)
                .padding(.horizontal, 18).padding(.vertical, 12)
                .background(Capsule().fill(Lt.gold.opacity(0.16)))
                .overlay(Capsule().stroke(Lt.gold, lineWidth: 1.2))
            }
            .buttonStyle(HmPress())
        case "resume":
            Button { model.act("resume") } label: { GateButtonLabel(text: st.text, height: 44) }
            .buttonStyle(HmPress())
        default:
            HStack(spacing: 10) {
                ProgressView().scaleEffect(0.8)
                Text(st.text).font(.system(size: 14, weight: .bold)).foregroundColor(Lt.ivory)
            }
            .padding(.horizontal, 16).padding(.vertical, 9)
            .background(Capsule().fill(.ultraThinMaterial))
        }
    }

    private var filters: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Button { model.act("refresh") } label: {
                    Image(systemName: "arrow.clockwise")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(Lt.ivory)
                        .frame(width: 40, height: 40)
                        .background(Circle().fill(.ultraThinMaterial))
                }
                .buttonStyle(HmPress())
                .disabled(s.loading)
                .accessibilityLabel("Osvježi izvore")
                if s.filters.count > 2 {
                    ForEach(s.filters) { f in
                        let on = f.id == s.filter
                        Button { model.act("filter", f.id) } label: {
                            Text(f.label)
                                .font(.system(size: 14, weight: .bold))
                                .foregroundColor(on ? Lt.ink : Lt.ivory.opacity(0.85))
                                .padding(.horizontal, 16)
                                .frame(height: 40)
                                .background(Capsule().fill(on ? AnyShapeStyle(Lt.ivory) : AnyShapeStyle(.ultraThinMaterial)))
                        }
                        .buttonStyle(HmPress())
                    }
                }
            }
            .padding(.horizontal, 2)
            .padding(.vertical, 2)
        }
    }

    /// Jedan izvor: tekst addona onakav kakav jest (AIOStreams ga već lijepo složi)
    private func card(_ src: WtSource) -> some View {
        Button { model.act("play", key: src.key) } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .top, spacing: 6) {
                    Text(src.name)
                        .font(.system(size: wide ? 15 : 17, weight: .heavy))
                        .foregroundColor(Lt.ivory)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                    if src.best { LtSeal(text: "Najbolje", color: accent, size: 11) }
                    ForEach(src.tags, id: \.self) { t in
                        Text(t.uppercased())
                            .font(.system(size: 10, weight: .black))
                            .foregroundColor(Lt.ivory.opacity(0.8))
                            .padding(.horizontal, 6).padding(.vertical, 3)
                            .background(RoundedRectangle(cornerRadius: 5, style: .continuous).fill(Color.white.opacity(0.15)))
                    }
                }
                if !src.body.isEmpty {
                    Text(src.body)
                        .font(.system(size: wide ? 13.5 : 15, weight: .semibold))
                        .lineSpacing(wide ? 3 : 4)
                        .foregroundColor(Lt.ivory.opacity(0.8))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let size = src.size {
                    Text("VELIČINA \(size)")
                        .font(.system(size: wide ? 11 : 12, weight: .black))
                        .foregroundColor(Lt.ivory.opacity(0.9))
                        .padding(.horizontal, 8).padding(.vertical, 4)
                        .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(Color.white.opacity(0.1)))
                        .padding(.top, 2)
                }
                if let w = src.warn {
                    Text(w).font(.system(size: 12, weight: .semibold)).foregroundColor(Lt.gold)
                }
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 16).padding(.vertical, 14)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(src.active ? AnyShapeStyle(accent.opacity(0.25)) : wide ? AnyShapeStyle(.ultraThinMaterial) : AnyShapeStyle(Lt.ink2))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .stroke(src.active ? accent : src.best ? Lt.gold.opacity(0.55) : Color.white.opacity(0.06), lineWidth: src.active ? 1.5 : 1)
            )
            .opacity(src.disabled ? 0.5 : 1)
        }
        .buttonStyle(HmPress())
        .disabled(src.disabled)
    }

    // MARK: Epizode

    private func episodes(width: CGFloat, compact: Bool) -> some View {
        let w: CGFloat = compact ? 168 : min(240, width * 0.46)
        let pad: CGFloat = compact ? 48 : 16
        return VStack(alignment: .leading, spacing: 12) {
            if compact {
                Text("Epizode").font(Lt.serif(16, .bold)).foregroundColor(Lt.ivory.opacity(0.85)).padding(.horizontal, pad)
            } else {
                LtSectionTitle(text: "Epizode", size: 22).padding(.horizontal, pad)
            }
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 12) {
                        ForEach(s.episodes) { e in episode(e, width: w).id(e.id) }
                    }
                    .padding(.horizontal, pad)
                }
                .onAppear {
                    if let cur = s.episodes.first(where: { $0.current }) { proxy.scrollTo(cur.id, anchor: .leading) }
                }
            }
        }
    }

    private func episode(_ e: WtEpisode, width: CGFloat) -> some View {
        Button { if !e.current { model.act("episode", e.id) } } label: {
            VStack(alignment: .leading, spacing: 4) {
                ZStack {
                    if let still = e.still {
                        HmImage(url: still).opacity(e.done && !e.current ? 0.6 : 1)
                    } else {
                        // TMDB često nema slike epizoda: zamućena slika serije i veliki broj epizode
                        HmImage(url: s.poster).blur(radius: 6).opacity(0.4)
                        Text(e.label.components(separatedBy: "E").last ?? "")
                            .font(Lt.serif(40, .bold))
                            .foregroundColor(Lt.ivory.opacity(e.done && !e.current ? 0.35 : 0.9))
                    }
                }
                .frame(width: width, height: width * 9 / 16)
                .overlay(alignment: .topLeading) { if e.current { LtSeal(text: "Sada", color: accent, size: 11).padding(8) } }
                .overlay(alignment: .topTrailing) {
                    if e.done && !e.current {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 20)).foregroundColor(.white).padding(8)
                    }
                }
                .overlay(alignment: .bottom) {
                    if !e.done && e.progress >= 0.03 {
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Capsule().fill(Color.white.opacity(0.25))
                                Capsule().fill(accent).frame(width: g.size.width * CGFloat(min(e.progress, 1)))
                            }
                        }
                        .frame(height: 3)
                        .padding(.horizontal, 8).padding(.bottom, 8)
                    }
                }
                .clipShape(ArchShape(top: width * 0.2, bottom: 8))
                .overlay(ArchShape(top: width * 0.2, bottom: 8).stroke(e.current ? Lt.gold : Color.white.opacity(0.1), lineWidth: e.current ? 2 : 1))
                Text(e.label).font(.system(size: 12, weight: .heavy)).foregroundColor(e.current ? accent : .white.opacity(0.5)).padding(.top, 4)
                if let t = e.title { Text(t).font(.system(size: 14, weight: .bold)).foregroundColor(Lt.ivory).lineLimit(1) }
            }
            .frame(width: width, alignment: .leading)
        }
        .buttonStyle(HmPress())
    }
}
