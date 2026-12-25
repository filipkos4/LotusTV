import SwiftUI

/// Izgled: jedan (sistemski) font, bez ukrasa. Boju daju slike: razlivaju se u pozadinu ekrana (LtAmbient).
/// Boja naglaska samo za napredak i novo.
enum Lt {
    static let ink = Color(hex: "#0b0b0d")
    static let ink2 = Color(hex: "#161619")
    /// ploha kartice i retka
    static let panel = Color.white.opacity(0.08)
    static let ivory = Color(hex: "#f5f5f7")
    /// sporedni tekst
    static let soft = Color.white.opacity(0.56)
    /// polumjer slika
    static let radius: CGFloat = 18

    static func title(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font { .system(size: size, weight: weight) }
}

/// Naslov sekcije
struct LtSectionTitle: View {
    let text: String
    var size: CGFloat = 20

    var body: some View {
        Text(text)
            .font(Lt.title(size))
            .foregroundColor(Lt.ivory)
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

// MARK: Zajednički dijelovi (isti na svim ekranima)

/// Traka napretka (0–1)
struct LtProgress: View {
    let value: Double
    let color: Color
    var height: CGFloat = 3

    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.28))
                Capsule().fill(color).frame(width: g.size.width * CGFloat(min(max(value, 0), 1)))
            }
        }
        .frame(height: height)
    }
}

/// Zamjena za sliku koje nema: mirna ploha i tekst (naslov ili broj epizode)
struct LtNoImage: View {
    let text: String
    var number = false

    var body: some View {
        Lt.panel
            .overlay(alignment: number ? .center : .bottomLeading) {
                Text(text)
                    .font(Lt.title(number ? 28 : 15, .semibold))
                    .foregroundColor(Lt.soft)
                    .padding(number ? 0 : 10)
            }
    }
}

/// Plakat: čista slika, naslov i jedan mirni red ispod
struct LtPoster: View {
    let title: String
    let image: String?
    var sub: String?
    var rating: String?
    var progress: Double?
    var rank: Int?
    var width: CGFloat?
    let accent: Color

    /// uz ocjenu ide samo prvi podatak (godina), da se red ne reže
    private var line: String {
        guard let r = rating else { return sub ?? "" }
        return ["★ \(r)", sub?.components(separatedBy: " · ").first ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Color.clear
                .aspectRatio(2 / 3, contentMode: .fit)
                .frame(width: width, height: width.map { $0 * 1.5 })
                .overlay { if image != nil { HmImage(url: image) } else { LtNoImage(text: title) } }
                .overlay(alignment: .bottom) { if let p = progress { LtProgress(value: p, color: accent).padding(8) } }
                .ltCard()
            // u redu svi plakati imaju isto mjesto za naslov (do dva reda), pa su jednako veliki
            HStack(alignment: .top, spacing: 9) {
                if let n = rank {
                    Text("\(n)").font(Lt.title(32)).monospacedDigit().foregroundColor(Lt.ivory).frame(height: 34)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.system(size: 15, weight: .semibold)).foregroundColor(Lt.ivory).lineLimit(2).multilineTextAlignment(.leading)
                    if !line.isEmpty { Text(line).font(.system(size: 13)).foregroundColor(Lt.soft).lineLimit(1) }
                }
            }
            .frame(height: width == nil ? nil : 58, alignment: .top)
        }
        .frame(width: width, alignment: .leading)
    }
}

/// Široka slika (epizoda, nastavak gledanja): tekst je ispod slike, ne preko nje
struct LtWide: View {
    let title: String
    let image: String?
    var sub: String?
    var progress: Double?
    var fresh = false
    let width: CGFloat
    var ratio: CGFloat = 9 / 16
    var titleSize: CGFloat = 16
    let accent: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HmImage(url: image)
                .frame(width: width, height: width * ratio)
                .overlay(alignment: .bottom) {
                    if let p = progress, p > 0 {
                        HStack(spacing: 10) {
                            Image(systemName: "play.fill").font(.system(size: 13)).foregroundColor(.white)
                            LtProgress(value: p, color: accent, height: 4)
                        }
                        .padding(.horizontal, 14).padding(.bottom, 13).padding(.top, 30)
                        .background(LinearGradient(colors: [.clear, .black.opacity(0.6)], startPoint: .top, endPoint: .bottom))
                    }
                }
                .ltCard()
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: titleSize, weight: .semibold)).foregroundColor(Lt.ivory).lineLimit(1)
                if let s = sub, !s.isEmpty {
                    HStack(spacing: 6) {
                        if fresh { Circle().fill(accent).frame(width: 6, height: 6) }
                        Text(s).font(.system(size: 14)).foregroundColor(Lt.soft).lineLimit(1)
                    }
                }
            }
        }
        .frame(width: width, alignment: .leading)
    }
}

/// Kartice kao običan tekst: odabrana je bijela, ostale prigušene
struct LtTabs<T: Hashable>: View {
    let items: [(id: T, label: String)]
    @Binding var selection: T

    var body: some View {
        HStack(spacing: 24) {
            ForEach(items, id: \.id) { i in
                let on = i.id == selection
                Button { withAnimation(.easeOut(duration: 0.18)) { selection = i.id } } label: {
                    Text(i.label)
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundColor(on ? Lt.ivory : Color.white.opacity(0.42))
                        .lineLimit(1)
                        .frame(height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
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
                .font(Lt.title(17, .semibold))
                .foregroundColor(Lt.ivory)
                .lineLimit(1)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 64)
                .opacity(shown ? 1 : 0)
            Button(action: back) {
                Image(systemName: "chevron.left")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundColor(Lt.ivory)
                    .frame(width: 44, height: 44)
                    .ltGlass(Circle())
                    .contentShape(Circle())
            }
            .accessibilityLabel("Natrag")
            .padding(.leading, lead)
        }
        .frame(height: 52)
        .background(
            Rectangle().fill(.ultraThinMaterial)
                .ignoresSafeArea(edges: [.top, .horizontal])
                .opacity(shown ? 1 : 0)
        )
        .animation(.easeOut(duration: 0.18), value: shown)
    }
}

extension View {
    /// Staklo za gumbe koji ne putuju s popisom: Liquid Glass na iOS-u 26, inače prozirna ploha
    @ViewBuilder func ltGlass<S: Shape>(_ shape: S) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            glassEffect(.regular.interactive(), in: shape)
        } else {
            background(Color.white.opacity(0.18), in: shape)
        }
        #else
        background(Color.white.opacity(0.18), in: shape)
        #endif
    }

    /// Mac pod naslovnom trakom zamuti vrh popisa i povuče crtu; slika treba ići do vrha
    @ViewBuilder func ltPlainTop() -> some View {
        #if targetEnvironment(macCatalyst) && compiler(>=6.2)
        if #available(iOS 26.0, *) { scrollEdgeEffectHidden(true, for: .top) } else { self }
        #else
        self
        #endif
    }

    /// Slika kao kartica: zaobljeni kut i tanki odsjaj po rubu
    func ltCard(_ radius: CGFloat = Lt.radius) -> some View {
        clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous)
                .strokeBorder(LinearGradient(colors: [.white.opacity(0.24), .white.opacity(0.04)], startPoint: .top, endPoint: .bottom), lineWidth: 0.75))
    }

    /// Javlja prelazak zadane visine pri listanju (samo promjenu, ne svaki pomak; iOS 18+)
    @ViewBuilder func onScrollPast(_ y: CGFloat, _ action: @escaping (Bool) -> Void) -> some View {
        if #available(iOS 18.0, *) {
            onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y + $0.contentInsets.top > y } action: { _, past in action(past) }
        } else {
            self
        }
    }
}

/// Popis u Postavkama u bojama aplikacije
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
