import SwiftUI

/// Vizualni identitet: tinta, bjelokost, zlato, žad, cinober; naslovi u serifnom fontu (New York)
enum Lt {
    /// pozadina (topla tinta umjesto čiste crne)
    static let ink = Color(hex: "#0c0a09")
    static let ink2 = Color(hex: "#171312")
    static let ivory = Color(hex: "#f3ece0")
    static let gold = Color(hex: "#d6a95c")
    static let jade = Color(hex: "#5bb394")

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

// MARK: Mjesečeva vrata (月门): krugovi i lukovi kineskih vrtova

/// Luk: zaobljen vrh (polumjer `top`, najviše pola širine = polukrug), blago zaobljeno dno
struct ArchShape: Shape {
    var top: CGFloat? = nil
    var bottom: CGFloat = 10

    func path(in r: CGRect) -> Path {
        let t = min(top ?? r.width / 2, r.width / 2, r.height)
        let b = min(bottom, r.width / 2, max(0, r.height - t))
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.maxY - b))
        p.addLine(to: CGPoint(x: r.minX, y: r.minY + t))
        // kutovi rastu u smjeru kazaljke na ekranu (180° → 270° → 360°)
        p.addArc(center: CGPoint(x: r.minX + t, y: r.minY + t), radius: t, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
        p.addLine(to: CGPoint(x: r.maxX - t, y: r.minY))
        p.addArc(center: CGPoint(x: r.maxX - t, y: r.minY + t), radius: t, startAngle: .degrees(270), endAngle: .degrees(360), clockwise: false)
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY - b))
        p.addQuadCurve(to: CGPoint(x: r.maxX - b, y: r.maxY), control: CGPoint(x: r.maxX, y: r.maxY))
        p.addLine(to: CGPoint(x: r.minX + b, y: r.maxY))
        p.addQuadCurve(to: CGPoint(x: r.minX, y: r.maxY - b), control: CGPoint(x: r.minX, y: r.maxY))
        p.closeSubpath()
        return p
    }
}

extension View {
    /// Sadržaj u obliku luka, s tankim rubom
    func arch(top: CGFloat? = nil, bottom: CGFloat = 10, border: Color = Color.white.opacity(0.1)) -> some View {
        clipShape(ArchShape(top: top, bottom: bottom))
            .overlay(ArchShape(top: top, bottom: bottom).stroke(border, lineWidth: 1))
    }
}

/// Okrugla vrata: slika u krugu s dvostrukim zlatnim prstenom
struct MoonGate<Content: View>: View {
    let size: CGFloat
    @ViewBuilder var content: () -> Content

    var body: some View {
        content()
            .frame(width: size, height: size)
            .clipShape(Circle())
            .overlay(Circle().stroke(Lt.gold.opacity(0.5), lineWidth: 1))
            .padding(size * 0.03)
            .overlay(Circle().stroke(Lt.gold.opacity(0.2), lineWidth: 1))
            // sjena kao gradijent (crta se jednom), ne .shadow koji se računa pri svakom listanju
            .background(
                Circle()
                    .fill(RadialGradient(colors: [Color.black.opacity(0.6), .clear], center: .center, startRadius: size * 0.42, endRadius: size * 0.66))
                    .padding(-size * 0.16)
                    .offset(y: size * 0.06)
            )
    }
}

/// Kineski naziv (Songti), ako ga ima i stane u vrata
struct ZhTitle: View {
    let text: String
    let width: CGFloat
    var vertical = false

    static func usable(_ s: String?) -> String? {
        guard let s = s?.trimmingCharacters(in: .whitespaces), !s.isEmpty, s.count <= 10,
              s.unicodeScalars.contains(where: { (0x4E00...0x9FFF).contains($0.value) }) else { return nil }
        return s
    }

    var body: some View {
        let n = max(CGFloat(text.count), 2)
        let size = vertical ? min(width, 44) : min(width / n * 0.92, width * 0.24)
        Group {
            if vertical {
                VStack(spacing: size * 0.08) {
                    ForEach(Array(text.enumerated()), id: \.offset) { _, ch in Text(String(ch)) }
                }
            } else {
                Text(text).kerning(size * 0.06)
            }
        }
        .font(.custom("STSongti-SC-Black", size: size))
        .foregroundColor(Color(hex: "#fff8ee").opacity(0.95))
        .shadow(color: .black.opacity(0.6), radius: 18, y: 4)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .accessibilityHidden(true)
    }
}

/// Tuš-pejzaž: dva sloja brda u pozadini
struct InkHills: View {
    var body: some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            ZStack {
                Path { p in
                    p.move(to: CGPoint(x: 0, y: h * 0.62))
                    p.addCurve(to: CGPoint(x: w * 0.36, y: h * 0.28), control1: CGPoint(x: w * 0.12, y: h * 0.3), control2: CGPoint(x: w * 0.24, y: h * 0.48))
                    p.addCurve(to: CGPoint(x: w * 0.7, y: h * 0.32), control1: CGPoint(x: w * 0.48, y: h * 0.05), control2: CGPoint(x: w * 0.58, y: h * 0.42))
                    p.addCurve(to: CGPoint(x: w, y: h * 0.2), control1: CGPoint(x: w * 0.82, y: h * 0.2), control2: CGPoint(x: w * 0.9, y: h * 0.36))
                    p.addLine(to: CGPoint(x: w, y: h)); p.addLine(to: CGPoint(x: 0, y: h)); p.closeSubpath()
                }
                .fill(LinearGradient(colors: [Color(hex: "#2a2421"), Color(hex: "#2a2421").opacity(0)], startPoint: .top, endPoint: .bottom))
                Path { p in
                    p.move(to: CGPoint(x: 0, y: h * 0.82))
                    p.addCurve(to: CGPoint(x: w * 0.46, y: h * 0.56), control1: CGPoint(x: w * 0.18, y: h * 0.6), control2: CGPoint(x: w * 0.3, y: h * 0.7))
                    p.addCurve(to: CGPoint(x: w, y: h * 0.5), control1: CGPoint(x: w * 0.62, y: h * 0.4), control2: CGPoint(x: w * 0.8, y: h * 0.66))
                    p.addLine(to: CGPoint(x: w, y: h)); p.addLine(to: CGPoint(x: 0, y: h)); p.closeSubpath()
                }
                .fill(LinearGradient(colors: [Color(hex: "#1a1614"), Lt.ink], startPoint: .top, endPoint: .bottom))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Glavni gumb: zlatni obrub i topla zlatna ispuna
struct GateButtonLabel: View {
    let text: String
    var icon: String? = "play.fill"
    var height: CGFloat = 48

    var body: some View {
        HStack(spacing: 8) {
            if let i = icon { Image(systemName: i).font(.system(size: 14, weight: .bold)) }
            Text(text).lineLimit(1)
        }
        .font(.system(size: 16, weight: .bold))
        .foregroundColor(Lt.ivory)
        .padding(.horizontal, 26)
        .frame(height: height)
        .background(Capsule().fill(Lt.gold.opacity(0.16)))
        .overlay(Capsule().stroke(Lt.gold, lineWidth: 1.2))
        .contentShape(Capsule())
    }
}

/// Mekana (zamućena) slika bez živog zamućenja: dekodira se u 20 px i samo razvuče,
/// pa listanje ne troši grafički procesor.
struct SoftImage: View {
    let url: String?
    @State private var img: UIImage?

    var body: some View {
        ZStack {
            if let i = img {
                Image(uiImage: i)
                    .resizable()
                    .interpolation(.high)
                    .aspectRatio(contentMode: .fill)
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
        .task(id: url) {
            guard let u = url.flatMap(URL.init(string:)) else { img = nil; return }
            let r = await LtImages.shared.load(u, px: CGSize(width: 20, height: 20), fill: true)
            if Task.isCancelled { return }
            withAnimation(.easeOut(duration: 0.5)) { img = r }
        }
    }
}

/// Mekano svjetlo iz slike iza sadržaja (mijenja se s naslovom)
struct AmbientGlow: View {
    let url: String?
    var opacity: Double = 0.45

    var body: some View {
        SoftImage(url: url)
            .opacity(opacity)
            .overlay(LinearGradient(colors: [Lt.ink.opacity(0.1), Lt.ink.opacity(0.6), Lt.ink], startPoint: .top, endPoint: .bottom))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
