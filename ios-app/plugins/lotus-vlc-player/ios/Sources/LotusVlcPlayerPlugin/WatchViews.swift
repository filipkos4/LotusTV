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
    @State private var titleGone = false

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
            .overlay(alignment: .top) {
                LtBackBar(title: [s.label, s.episodeTitle ?? s.title].compactMap { $0 }.joined(separator: " · "), shown: titleGone) { model.act("back") }
            }
        }
        .background(Lt.ink.ignoresSafeArea())
        .tint(accent)
    }

    // MARK: Mobitel

    private func phoneLayout(_ geo: GeometryProxy) -> some View {
        let heroH = max(220, geo.size.height * 0.34)
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                ZStack(alignment: .bottomLeading) {
                    HmImage(url: s.backdrop)
                        .frame(width: geo.size.width + geo.safeAreaInsets.leading + geo.safeAreaInsets.trailing, height: heroH + geo.safeAreaInsets.top)
                                                .overlay(LinearGradient(stops: [
                            .init(color: Lt.ink, location: 0),
                            .init(color: Lt.ink.opacity(0.5), location: 0.3),
                            .init(color: .clear, location: 0.7),
                        ], startPoint: .bottom, endPoint: .top))
                        // vodoravni iPhone: slika ide do oba ruba
                        .padding(.leading, -geo.safeAreaInsets.leading)
                        .padding(.trailing, -geo.safeAreaInsets.trailing)
                    titleBlock(center: false).padding(.horizontal, 16).padding(.bottom, 14)
                }
                sources.padding(.horizontal, 16).padding(.top, 6)
                if !s.episodes.isEmpty {
                    episodes(width: geo.size.width, compact: false).padding(.top, 30)
                }
            }
            .padding(.bottom, 32)
        }
        .ignoresSafeArea(edges: .top)
        .onScrollPast(heroH - 60) { titleGone = $0 }
        .modifier(BottomFade())
    }

    // MARK: iPad / Mac

    private func wideLayout(_ geo: GeometryProxy) -> some View {
        let side = min(600, max(420, geo.size.width * 0.42))
        return HStack(alignment: .top, spacing: 24) {
            // naslov i epizode dolje lijevo
            VStack(alignment: .leading, spacing: 28) {
                Spacer(minLength: 60)
                titleBlock(center: true).padding(.horizontal, 32)
                if !s.episodes.isEmpty {
                    episodes(width: geo.size.width - side - 44, compact: true)
                        .fixedSize(horizontal: false, vertical: true) // traka inače uzme svu visinu i gurne naslov na vrh
                }
            }
            .padding(.bottom, 24)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            ScrollView(showsIndicators: false) {
                sources.padding(.top, 20).padding(.bottom, 32)
            }
            .frame(width: side)
            .padding(.trailing, 20)
        }
        .background(
            HmImage(url: s.backdrop)
                .overlay(Lt.ink.opacity(0.3))
                .overlay(LinearGradient(colors: [Lt.ink.opacity(0.7), Lt.ink.opacity(0.2), Lt.ink.opacity(0.6)], startPoint: .leading, endPoint: .trailing))
                .overlay(LinearGradient(colors: [.clear, Lt.ink.opacity(0.85)], startPoint: .center, endPoint: .bottom))
                .ignoresSafeArea()
        )
    }

    // MARK: Naslov

    @ViewBuilder private func titleBlock(center: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if center, let logo = s.logo {
                LtImage(url: logo, mode: .fit, alignment: .leading)
                    .frame(maxWidth: 420, maxHeight: 150, alignment: .leading)
                    .frame(height: 150)
                    .shadow(color: .black.opacity(0.6), radius: 18, y: 4)
                    .accessibilityLabel(s.title)
                if let l = s.label {
                    Text([l, s.episodeTitle].compactMap { $0 }.joined(separator: " · "))
                        .font(.system(size: 17, weight: .medium))
                        .foregroundColor(.white.opacity(0.8))
                    .padding(.top, 14)
                }
            } else {
                Text(s.episodeTitle ?? s.title)
                    .font(Lt.title(center ? 42 : 30))
                    .foregroundColor(Lt.ivory)
                    .lineLimit(3)
                    .minimumScaleFactor(0.8)
                Button { model.act("back") } label: {
                    Text([s.episodeTitle == nil ? nil : s.title, s.label].compactMap { $0 }.joined(separator: " · "))
                        .font(.system(size: 15, weight: .medium)).foregroundColor(.white.opacity(0.65)).lineLimit(1)
                }
                .buttonStyle(.plain)
            }
            if let n = s.next {
                Button { model.act("next") } label: {
                    HStack(spacing: 3) {
                        Text("Sljedeća: \(n)")
                        Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold))
                    }
                    .font(.system(size: 15, weight: .medium))
                    .foregroundColor(.white.opacity(0.65))
                    .padding(.top, 6)
                }
                .buttonStyle(.plain)
            }
        }
    }

    // MARK: Izvori

    private var sources: some View {
        VStack(alignment: .leading, spacing: 10) {
            if s.filters.count > 2 {
                if let st = s.status { status(st) }
                filters
            } else {
                // bez filtera: osvježi stoji u istom redu
                HStack(spacing: 10) {
                    if let st = s.status { status(st).frame(maxWidth: .infinity, alignment: .leading) } else { Spacer(minLength: 0) }
                    refreshButton
                }
            }
            if s.loading && s.groups.isEmpty {
                ForEach(0..<3, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Lt.panel).frame(height: 92)
                }
            }
            ForEach(s.groups) { g in
                VStack(alignment: .leading, spacing: 8) {
                    Text(g.addon)
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(Lt.soft)
                        .padding(.top, 14)
                    ForEach(g.items) { src in card(src, addon: g.addon) }
                }
            }
            if s.empty {
                VStack(spacing: 4) {
                    Text("Nema izvora").font(Lt.title(17, .semibold)).foregroundColor(Lt.ivory)
                    Button("Provjeri addone ›") { model.act("addons") }.font(.system(size: 14, weight: .semibold)).foregroundColor(accent)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 20)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Lt.panel))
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
                VStack(spacing: 1) {
                    Label(st.text, systemImage: "play.fill").font(.system(size: 16, weight: .semibold)).lineLimit(1)
                    if let sub = st.sub { Text(sub).font(.system(size: 12)).opacity(0.6).lineLimit(1) }
                }
                .foregroundColor(Lt.ink)
                .padding(.horizontal, 16)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(Capsule().fill(Lt.ivory))
            }
            .buttonStyle(HmPress())
        case "resume":
            Button { model.act("resume") } label: {
                Label(st.text, systemImage: "play.fill")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(Lt.ink)
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background(Capsule().fill(Lt.ivory))
            }
            .buttonStyle(HmPress())
        default:
            HStack(spacing: 10) {
                ProgressView().scaleEffect(0.8)
                Text(st.text).font(.system(size: 15, weight: .medium)).foregroundColor(Lt.soft)
            }
            .frame(minHeight: 50)
        }
    }

    private var refreshButton: some View {
        Button { model.act("refresh") } label: {
            Image(systemName: "arrow.clockwise")
                .font(.system(size: 16, weight: .medium))
                .foregroundColor(Lt.ivory)
                .frame(width: s.filters.count > 2 ? 38 : 50, height: s.filters.count > 2 ? 38 : 50)
                .background(Circle().fill(chip))
        }
        .buttonStyle(HmPress())
        .disabled(s.loading)
        .opacity(s.loading ? 0.5 : 1)
        .accessibilityLabel("Osvježi izvore")
    }

    /// podloga malih gumba
    private let chip = Color.white.opacity(0.12)

    private var filters: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                refreshButton
                ForEach(s.filters) { f in
                        let on = f.id == s.filter
                        Button { model.act("filter", f.id) } label: {
                            Text(f.label)
                                .font(.system(size: 14, weight: .medium))
                                .foregroundColor(on ? Lt.ink : Lt.ivory)
                                .padding(.horizontal, 16)
                                .frame(height: 38)
                                .background(Capsule().fill(on ? Lt.ivory : chip))
                        }
                        .buttonStyle(HmPress())
                    }
            }
            .padding(.horizontal, 2)
            .padding(.vertical, 2)
        }
    }

    /// Jedan izvor: naslov, podaci u mirnim redovima, najbolji označen tekstom
    private func card(_ src: WtSource, addon: String) -> some View {
        let lines = SourceText.lines(src.body)
        return Button { model.act("play", key: src.key) } label: {
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(SourceText.name(src.name, addon: addon))
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundColor(Lt.ivory)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(((src.best ? ["Preporučeno"] : []) + src.tags.map { $0.uppercased() }).joined(separator: " · "))
                        .font(.system(size: 13, weight: .medium))
                        .foregroundColor(src.best ? Lt.ivory : Lt.soft)
                }
                if !lines.isEmpty {
                    Text(lines)
                        .font(.system(size: 14))
                        .lineSpacing(4)
                        .foregroundColor(.white.opacity(0.66))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let size = src.size { Text(size).font(.system(size: 14)).foregroundColor(.white.opacity(0.66)) }
                if let w = src.warn { Text(w).font(.system(size: 13, weight: .medium)).foregroundColor(accent) }
            }
            .multilineTextAlignment(.leading)
            .padding(16)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(src.active ? Color(hex: "#2c2c31") : Lt.panel.opacity(wide ? 0.88 : 1))
            )
            .opacity(src.disabled ? 0.5 : 1)
        }
        .buttonStyle(HmPress())
        .disabled(src.disabled)
    }

    // MARK: Epizode

    private func episodes(width: CGFloat, compact: Bool) -> some View {
        let w: CGFloat = compact ? 168 : min(240, width * 0.46)
        let pad: CGFloat = compact ? 32 : 16
        return VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: "Epizode", size: compact ? 17 : 20).padding(.horizontal, pad)
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 12) {
                        ForEach(s.episodes) { e in episode(e, width: w).id(e.id) }
                    }
                    .padding(.horizontal, pad)
                }
                .onAppear {
                    if let cur = s.episodes.first(where: { $0.current }) { proxy.scrollTo(cur.id, anchor: UnitPoint(x: pad / max(width - w, 1), y: 0)) }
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
                        LtNoImage(text: e.label.components(separatedBy: "E").last ?? "", number: true)
                            .opacity(e.done && !e.current ? 0.5 : 1)
                    }
                }
                .frame(width: width, height: width * 9 / 16)
                .overlay(alignment: .topTrailing) {
                    if e.done && !e.current {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 17)).foregroundStyle(Lt.ink, Lt.ivory).padding(7)
                    }
                }
                .overlay(alignment: .bottom) {
                    if !e.done && e.progress >= 0.03 {
                        LtProgress(value: e.progress, color: accent).padding(8)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: Lt.radius, style: .continuous))
                .overlay { if e.current { RoundedRectangle(cornerRadius: Lt.radius, style: .continuous).strokeBorder(Lt.ivory, lineWidth: 2) } }
                Text(e.title ?? e.label).font(.system(size: 14, weight: .medium)).foregroundColor(Lt.ivory).lineLimit(1).padding(.top, 5)
                Text([e.title == nil ? nil : e.label, e.current ? "Sada" : nil].compactMap { $0 }.joined(separator: " · ")).font(.system(size: 13)).foregroundColor(Lt.soft)
            }
            .frame(width: width, alignment: .leading)
        }
        .buttonStyle(HmPress())
    }
}

// MARK: Tekst addona

/// Addoni opis izvora slažu od emojija ("🎥 WEB-DL 🎞️ HEVC"). Ovdje postaje običan tekst:
/// ukrasni znakovi odvajaju podatke točkom, a oni koji nose značenje dobiju riječ.
/// Zastave i oznake predmemorije (⚡ ⏳ ✅ ❌) ostaju.
enum SourceText {
    private static let words: [Character: String] = [
        "🗣": "Zvuk ", "🎙": "Zvuk ", "📝": "Titlovi ", "💬": "Titlovi ", "👤": "Seederi ", "👥": "Seederi ", "🌱": "Seederi ",
    ]
    private static let keep: Set<Character> = ["⚡", "⏳", "✅", "❌"]

    /// bez oznaka prikaza (FE0F), da "🗣️" i "🗣" budu isti znak
    private static func bare(_ s: String) -> String {
        String(String.UnicodeScalarView(s.unicodeScalars.filter { $0.value != 0xFE0F && $0.value != 0xFE0E }))
    }

    private static func isFlag(_ c: Character) -> Bool {
        c.unicodeScalars.allSatisfy { (0x1F1E6...0x1F1FF).contains($0.value) } || c.unicodeScalars.first?.value == 0x1F3F4
    }

    private static func isIcon(_ c: Character) -> Bool {
        guard let u = c.unicodeScalars.first, u.value > 0x238C else { return false }
        return u.properties.isEmoji && !isFlag(c) && !keep.contains(c)
    }

    static func lines(_ body: String) -> String {
        body.components(separatedBy: .newlines).compactMap { raw -> String? in
            var parts = [""]
            for c in bare(raw) {
                if isIcon(c) { parts.append(words[c] ?? "") } else if c == "|" { parts.append("") } else { parts[parts.count - 1].append(c) }
            }
            let clean = parts.map { $0.split(separator: " ").joined(separator: " ") }.filter { !$0.isEmpty }
            return clean.isEmpty ? nil : clean.joined(separator: " · ")
        }.joined(separator: "\n")
    }

    /// naziv u jednom redu, bez imena addona (ono je već naslov skupine)
    static func name(_ name: String, addon: String) -> String {
        let one = bare(name).components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
        let rest = one.replacingOccurrences(of: addon, with: "").split(separator: " ").joined(separator: " ")
        return rest.rangeOfCharacter(from: .alphanumerics) == nil ? one : rest
    }
}
