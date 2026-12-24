import SwiftUI

// Stranica glumca: slika, kratki podaci, biografija i drame (najnovije prve)

struct PsCredit: Codable, Identifiable { var id: Int; var title: String; var poster: String?; var sub: String }

struct PsState: ScreenState {
    var id: Int
    var name: String
    var original: String?
    var photo: String?
    var backdrop: String?
    /// "31 godina · 24 kineske drame · od 2012."
    var line: String
    var bio: String
    var born: String
    var photos: [String]
    var filter: Bool
    var all: Bool
    var credits: [PsCredit]
    var accent: String
    var inset: ScreenInset
}

struct PersonPage: View {
    @ObservedObject var model: PersonModel
    let s: PsState
    @State private var expanded = false
    @State private var titleGone = false
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.verticalSizeClass) private var heightClass

    private var wide: Bool { sizeClass == .regular }
    private var pad: CGFloat { wide ? 32 : 16 }
    /// slika pokraj imena: iPad, Mac i vodoravni iPhone
    private var beside: Bool { wide || heightClass == .compact }

    var body: some View {
        ZStack(alignment: .topLeading) {
            LtAmbient(url: s.backdrop)
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 28) {
                        header.id("top")
                        if !s.bio.isEmpty || !s.born.isEmpty { about }
                        if !s.photos.isEmpty { photos }
                        dramas
                    }
                    .frame(maxWidth: 1200, alignment: .leading)
                    .padding(.horizontal, pad)
                    .padding(.top, beside ? 60 : 32)
                    .padding(.bottom, 32)
                    .frame(maxWidth: .infinity)
                }
                .onScrollPast(200) { titleGone = $0 }
                .onChange(of: s.id) { _ in
                    expanded = false
                    withAnimation(nil) { proxy.scrollTo("top", anchor: .top) }
                }
            }
            LtBackBar(title: s.name, shown: titleGone) { model.act("back") }
        }
        .modifier(BottomFade())
        .tint(Color(hex: s.accent))
    }

    @ViewBuilder private var header: some View {
        if beside {
            HStack(spacing: 28) {
                photo(wide ? 190 : 130)
                VStack(alignment: .leading, spacing: 6) { names }
            }
        } else {
            VStack(spacing: 6) {
                photo(156).padding(.bottom, 12)
                names
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
        }
    }

    private func photo(_ size: CGFloat) -> some View {
        DrImage(url: s.photo)
            .frame(width: size, height: size)
            .overlay {
                if s.photo == nil { Image(systemName: "person.fill").font(.system(size: size * 0.36)).foregroundColor(Lt.soft) }
            }
            .clipShape(Circle())
            .overlay(Circle().strokeBorder(Color.white.opacity(0.14), lineWidth: 0.75))
            .accessibilityHidden(true)
    }

    @ViewBuilder private var names: some View {
        Text(s.name).font(Lt.title(wide ? 46 : 34)).foregroundColor(Lt.ivory).accessibilityAddTraits(.isHeader)
        if let o = s.original { Text(o).font(.system(size: 18, weight: .medium)).foregroundColor(.white.opacity(0.7)) }
        Text(s.line).font(.system(size: 15)).foregroundColor(Lt.soft)
    }

    private var about: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !s.bio.isEmpty {
                Text(s.bio)
                    .font(.system(size: 15))
                    .lineSpacing(3)
                    .foregroundColor(.white.opacity(0.78))
                    .lineLimit(expanded ? nil : 4)
                if s.bio.count > (wide ? 440 : 190) {
                    Button(expanded ? "Manje" : "Više") { withAnimation(.easeOut(duration: 0.2)) { expanded.toggle() } }
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(Lt.ivory)
                }
            }
            if !s.born.isEmpty { Text(s.born).font(.system(size: 14)).foregroundColor(Lt.soft) }
        }
        .frame(maxWidth: 760, alignment: .leading)
    }

    private var photos: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(spacing: 12) {
                ForEach(s.photos, id: \.self) { p in
                    HmImage(url: p).frame(width: 112, height: 168).ltCard(14)
                }
            }
            .padding(.horizontal, pad)
        }
        .frame(height: 168)
        .padding(.horizontal, -pad)
        .accessibilityHidden(true)
    }

    private var dramas: some View {
        VStack(alignment: .leading, spacing: 12) {
            LtSectionTitle(text: "Drame", size: wide ? 26 : 22)
            if s.filter {
                LtTabs(items: [(false, "Kineske"), (true, "Sve")], selection: Binding(get: { s.all }, set: { model.act("all", $0 ? "1" : "0") }))
            }
            if s.credits.isEmpty {
                Text("Nema serija za prikaz.").font(.subheadline).foregroundColor(Lt.soft)
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: wide ? 140 : 104), spacing: wide ? 20 : 12, alignment: .top)], spacing: 22) {
                ForEach(s.credits) { c in
                    Button { model.act("drama", String(c.id)) } label: {
                        LtPoster(title: c.title, image: c.poster, sub: c.sub, accent: Color(hex: s.accent))
                    }
                    .buttonStyle(HmPress())
                }
            }
        }
    }
}
