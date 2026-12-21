import SwiftUI

/// Vizualni identitet: tinta, bjelokost, zlato, žad, cinober; naslovi u serifnom fontu (New York)
enum Lt {
    /// pozadina (topla tinta umjesto čiste crne)
    static let ink = Color(hex: "#0c0a09")
    static let ink2 = Color(hex: "#171312")
    static let ivory = Color(hex: "#f3ece0")
    static let gold = Color(hex: "#d6a95c")
    static let jade = Color(hex: "#5bb394")
    static let vermilion = Color(hex: "#d4472f")

    static func serif(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }
}

/// Tanka zlatna linija koja se gubi udesno (uz naslove sekcija)
struct GoldRule: View {
    var body: some View {
        LinearGradient(colors: [Lt.gold.opacity(0.55), Lt.gold.opacity(0)], startPoint: .leading, endPoint: .trailing)
            .frame(height: 1)
            .frame(minWidth: 24)
            .accessibilityHidden(true)
    }
}

/// Naslov sekcije: serif + zlatna linija
struct LtSectionTitle: View {
    let text: String
    var size: CGFloat = 21

    var body: some View {
        HStack(spacing: 12) {
            Text(text)
                .font(Lt.serif(size, .bold))
                .foregroundColor(Lt.ivory)
                .lineLimit(1)
                .layoutPriority(1)
            GoldRule().padding(.top, 3)
        }
    }
}

/// Pečat: oznaka u boji naglaska sa serifnim slovima ("Novo", "Sljedeća"…)
struct LtSeal: View {
    let text: String
    let color: Color
    var size: CGFloat = 12

    var body: some View {
        Text(text)
            .font(Lt.serif(size, .bold))
            .kerning(0.4)
            .foregroundColor(Color(hex: "#fbf3e6"))
            .padding(.horizontal, 9).padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 4, style: .continuous).fill(color))
            .overlay(RoundedRectangle(cornerRadius: 4, style: .continuous).stroke(Color(hex: "#fff0dc").opacity(0.25), lineWidth: 1))
    }
}

// MARK: Zajednički dijelovi (isti na svim ekranima)

extension Lt {
    /// ploha kartice i retka na tintanoj pozadini
    static let panel = Color(hex: "#1b1614")
}

/// Ocjena na plakatu
struct LtRating: View {
    let text: String

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "star.fill").font(.system(size: 8, weight: .bold)).foregroundColor(Lt.gold)
            Text(text).foregroundColor(Lt.ivory)
        }
        .font(.system(size: 11, weight: .bold))
        .padding(.horizontal, 7).padding(.vertical, 3)
        .background(Lt.ink.opacity(0.72), in: Capsule())
    }
}

/// Traka napretka (0–1)
struct LtProgress: View {
    let value: Double
    let color: Color
    var height: CGFloat = 3

    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.22))
                Capsule().fill(color).frame(width: g.size.width * CGFloat(min(max(value, 0), 1)))
            }
        }
        .frame(height: height)
    }
}

/// Zamjena za sliku koje nema: prijelaz u boji naglaska i tekst (naslov ili broj epizode)
struct LtNoImage: View {
    let text: String
    let accent: Color
    var number = false

    var body: some View {
        LinearGradient(colors: [accent.opacity(0.35), Lt.ink2], startPoint: .topLeading, endPoint: .bottomTrailing)
            .overlay(alignment: number ? .center : .bottomLeading) {
                Text(text)
                    .font(Lt.serif(number ? 32 : 15, .bold))
                    .foregroundColor(Lt.ivory.opacity(0.9))
                    .padding(number ? 0 : 10)
            }
    }
}

/// Plakat s naslovom: početna, Pretraga, Biblioteka i slične serije
struct LtPoster: View {
    let title: String
    let image: String?
    var sub: String?
    var rating: String?
    var progress: Double?
    var width: CGFloat?
    let accent: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Color.clear
                .aspectRatio(2 / 3, contentMode: .fit)
                .overlay {
                    if image != nil { HmImage(url: image) } else { LtNoImage(text: title, accent: accent) }
                }
                .overlay(alignment: .topLeading) { if let r = rating { LtRating(text: r).padding(7) } }
                .overlay(alignment: .bottom) { if let p = progress { LtProgress(value: p, color: accent).padding(9) } }
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white.opacity(0.08), lineWidth: 1))
            Text(title)
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(Lt.ivory)
                .lineLimit(1)
                .padding(.top, 6)
            if let s = sub, !s.isEmpty {
                Text(s).font(.system(size: 12.5, weight: .medium)).foregroundColor(.white.opacity(0.5)).lineLimit(1)
            }
        }
        .frame(width: width, alignment: .leading)
    }
}

/// Okrugli gumb Natrag i traka s naslovom koja se pojavi kad se naslovna slika odlista
struct LtBackBar: View {
    let title: String
    let shown: Bool
    var lead: CGFloat = 12
    let back: () -> Void

    var body: some View {
        ZStack(alignment: .leading) {
            Text(title)
                .font(Lt.serif(17, .bold))
                .foregroundColor(Lt.ivory)
                .lineLimit(1)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 64)
                .opacity(shown ? 1 : 0)
            Button(action: back) {
                Image(systemName: "chevron.left")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundColor(Lt.ivory)
                    .frame(width: 40, height: 40)
                    .background(Lt.ink.opacity(shown ? 0 : 0.5), in: Circle())
                    .contentShape(Circle())
            }
            .accessibilityLabel("Natrag")
            .padding(.leading, lead)
        }
        .frame(height: 52)
        .background(
            Lt.ink.opacity(0.96)
                .overlay(alignment: .bottom) { Lt.gold.opacity(0.18).frame(height: 1) }
                .ignoresSafeArea(edges: .top)
                .opacity(shown ? 1 : 0)
        )
        .animation(.easeOut(duration: 0.18), value: shown)
    }
}

extension View {
    /// Javlja prelazak zadane visine pri listanju (samo promjenu, ne svaki pomak; iOS 18+)
    @ViewBuilder func onScrollPast(_ y: CGFloat, _ action: @escaping (Bool) -> Void) -> some View {
        if #available(iOS 18.0, *) {
            onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y + $0.contentInsets.top > y } action: { _, past in action(past) }
        } else {
            self
        }
    }
}

/// Popis u Postavkama: topla tinta umjesto sistemske crne i sive
struct LtList<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        let list = List { Group(content: content).listRowBackground(Lt.panel) }
        if #available(iOS 16.0, *) {
            list.scrollContentBackground(.hidden).background(Lt.ink.ignoresSafeArea())
        } else {
            list
        }
    }
}
