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
