import SwiftUI

// Statistika gledanja: brojke, kad se gleda, najgledanije serije, žanrovi i glumci

struct StRange: Codable { var id: String; var label: String }
struct StNumber: Codable { var v: String; var k: String }
struct StBar: Codable { var label: String; var title: String; var value: Double; var text: String }
struct StPart: Codable { var label: String; var percent: Int }
struct StRow: Codable { var title: String; var poster: String?; var text: String; var share: Double; var href: String? }
struct StActor: Codable, Identifiable { var id: Int; var name: String; var photo: String?; var sub: String }

struct StState: ScreenState {
    var ranges: [StRange]
    var range: String
    var empty: String?
    var backdrop: String?
    var hours: String
    var unit: String
    var summary: String
    var numbers: [StNumber]
    var monthsTitle: String
    var months: [StBar]
    var weekdays: [StBar]
    var insight: String
    var dayparts: [StPart]
    var top: [StRow]
    var genres: [StRow]
    var actors: [StActor]
    var note: String
    var accent: String
    var inset: ScreenInset
}

struct StatsPage: View {
    @ObservedObject var model: StatsModel
    let s: StState
    @State private var titleGone = false
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var wide: Bool { sizeClass == .regular }
    private var pad: CGFloat { wide ? 32 : 16 }
    private var accent: Color { Color(hex: s.accent) }

    var body: some View {
        ZStack(alignment: .topLeading) {
            LtAmbient(url: s.backdrop)
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Statistika").font(Lt.title(34)).foregroundColor(Lt.ivory).accessibilityAddTraits(.isHeader)
                    ScrollView(.horizontal, showsIndicators: false) {
                        LtTabs(items: s.ranges.map { ($0.id, $0.label) }, selection: Binding(get: { s.range }, set: { model.act("range", $0) }))
                            .padding(.horizontal, pad)
                    }
                    .padding(.horizontal, -pad)
                    if let e = s.empty { empty(e) } else { content }
                }
                .frame(maxWidth: 1200, alignment: .leading)
                .padding(.horizontal, pad)
                .padding(.top, 60)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            }
            .onScrollPast(50) { titleGone = $0 }
            LtBackBar(title: "Statistika", shown: titleGone) { model.act("back") }
        }
        .modifier(BottomFade())
        .tint(accent)
    }

    private func empty(_ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(text).font(Lt.title(20, .semibold)).foregroundColor(Lt.ivory)
            Text("Statistika se puni sama dok gledaš.").font(.system(size: 15)).foregroundColor(Lt.soft)
        }
        .padding(.top, 40)
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 40) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(s.hours).font(Lt.title(wide ? 96 : 76)).foregroundColor(Lt.ivory)
                    Text(s.unit).font(Lt.title(24, .semibold)).foregroundColor(.white.opacity(0.7))
                }
                .accessibilityElement(children: .combine)
                Text(s.summary).font(.system(size: 17, weight: .medium)).foregroundColor(.white.opacity(0.7))
            }
            .padding(.top, 12)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16, alignment: .topLeading), count: wide ? 4 : 2), alignment: .leading, spacing: 20) {
                ForEach(s.numbers, id: \.k) { n in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(n.v).font(Lt.title(28)).foregroundColor(Lt.ivory).lineLimit(1).minimumScaleFactor(0.7)
                        Text(n.k).font(.system(size: 14)).foregroundColor(Lt.soft)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 320), spacing: 48, alignment: .topLeading)], alignment: .leading, spacing: 40) {
                section(s.monthsTitle) { StBars(data: s.months, accent: accent).id("m" + s.range) }
                section("Kad gledaš") {
                    StBars(data: s.weekdays, accent: accent, note: s.insight).id("d" + s.range)
                    dayparts.padding(.top, 14)
                }
                if !s.top.isEmpty { section("Najgledanije") { rows(s.top) } }
                if !s.genres.isEmpty { section("Žanrovi") { rows(s.genres) } }
            }
            if !s.actors.isEmpty { actors }
            Text(s.note).font(.system(size: 13)).foregroundColor(Lt.soft).frame(maxWidth: 560, alignment: .leading)
        }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            LtSectionTitle(text: title, size: wide ? 24 : 22)
            VStack(alignment: .leading, spacing: 0, content: content)
        }
    }

    private var dayparts: some View {
        HStack(spacing: 0) {
            ForEach(s.dayparts, id: \.label) { p in
                let on = p.percent == s.dayparts.map(\.percent).max()
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(p.percent) %").font(.system(size: 17, weight: .semibold)).foregroundColor(on ? Lt.ivory : Color.white.opacity(0.7))
                    Text(p.label).font(.system(size: 13)).foregroundColor(Lt.soft)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func rows(_ list: [StRow]) -> some View {
        VStack(spacing: 16) {
            ForEach(Array(list.enumerated()), id: \.offset) { _, r in
                if let h = r.href {
                    Button { model.act("open", h) } label: { row(r) }.buttonStyle(HmPress())
                } else {
                    row(r)
                }
            }
        }
    }

    private func row(_ r: StRow) -> some View {
        HStack(spacing: 14) {
            if r.href != nil { HmImage(url: r.poster).frame(width: 44, height: 66).ltCard(8) }
            VStack(alignment: .leading, spacing: 7) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(r.title).font(.system(size: 16, weight: .medium)).foregroundColor(Lt.ivory).lineLimit(1)
                    Spacer(minLength: 0)
                    Text(r.text).font(.system(size: 14)).monospacedDigit().foregroundColor(Lt.soft).lineLimit(1).fixedSize()
                }
                LtProgress(value: r.share, color: accent, height: 4)
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var actors: some View {
        VStack(alignment: .leading, spacing: 14) {
            LtSectionTitle(text: "Glumci koje najčešće gledaš", size: wide ? 24 : 22)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 16) {
                    ForEach(s.actors) { a in
                        Button { model.act("person", String(a.id)) } label: {
                            VStack(spacing: 6) {
                                DrImage(url: a.photo)
                                    .frame(width: 84, height: 84)
                                    .overlay { if a.photo == nil { Image(systemName: "person.fill").font(.title).foregroundColor(Lt.soft) } }
                                    .clipShape(Circle())
                                Text(a.name).font(.caption.weight(.semibold)).foregroundColor(Lt.ivory).lineLimit(2).multilineTextAlignment(.center)
                                Text(a.sub).font(.caption2).foregroundColor(Lt.soft)
                            }
                            .frame(width: 92)
                        }
                        .buttonStyle(HmPress())
                    }
                }
                .padding(.horizontal, pad)
            }
            .padding(.horizontal, -pad)
        }
    }
}

/// Stupci: najveći je istaknut i ispisan, dodir pokaže vrijednost bilo kojeg
struct StBars: View {
    let data: [StBar]
    let accent: Color
    var note = ""
    @State private var picked: Int?

    private var peak: Double { max(data.map(\.value).max() ?? 0, 1) }

    var body: some View {
        let on = picked ?? data.firstIndex { $0.value == peak }
        VStack(alignment: .leading, spacing: 0) {
            Group {
                if let i = on {
                    (Text(data[i].text).foregroundColor(Lt.ivory).fontWeight(.semibold) + Text(" · \(data[i].title)").foregroundColor(Lt.soft))
                } else {
                    Text(" ")
                }
            }
            .font(.system(size: 15))
            if !note.isEmpty { Text(note).font(.system(size: 14)).foregroundColor(Lt.soft).padding(.top, 2) }
            HStack(alignment: .bottom, spacing: 2) {
                ForEach(data.indices, id: \.self) { i in
                    VStack(spacing: 8) {
                        VStack(spacing: 0) {
                            Spacer(minLength: 0)
                            StBarShape()
                                .fill(accent.opacity(i == on ? 1 : 0.45))
                                .frame(maxWidth: 24)
                                .frame(height: data[i].value > 0 ? max(3, 120 * CGFloat(data[i].value / peak)) : 0)
                        }
                        .frame(height: 120)
                        Rectangle().fill(Color.white.opacity(0.14)).frame(height: 1).padding(.horizontal, -1).padding(.top, -8)
                        Text(data[i].label)
                            .font(.system(size: 11, weight: i == on ? .semibold : .regular))
                            .foregroundColor(i == on ? Lt.ivory : Lt.soft)
                            .lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity)
                    .contentShape(Rectangle())
                    .onTapGesture { withAnimation(.easeOut(duration: 0.15)) { picked = picked == i ? nil : i } }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(data[i].title): \(data[i].text)")
                }
            }
            .padding(.top, 14)
        }
    }
}

/// Stupac: zaobljen samo gore, dolje stoji na osi
struct StBarShape: Shape {
    func path(in r: CGRect) -> Path {
        Path(UIBezierPath(roundedRect: r, byRoundingCorners: [.topLeft, .topRight], cornerRadii: CGSize(width: 4, height: 4)).cgPath)
    }
}
