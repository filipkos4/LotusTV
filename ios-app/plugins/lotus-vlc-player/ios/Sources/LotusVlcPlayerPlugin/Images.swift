import SwiftUI
import UIKit
import ImageIO
import CoreImage.CIFilterBuiltins

/// Slike za nativne ekrane: dekodiraju se jednom, odmah u veličini u kojoj se prikazuju
/// (ne u punoj TMDB rezoluciji) i ostaju u memoriji. AsyncImage je pri svakom listanju
/// iznova čitao datoteku i dekodirao cijelu sliku, što troši procesor i bateriju.
final class LtImages {
    static let shared = LtImages()

    private let mem: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.totalCostLimit = 96 * 1024 * 1024
        return c
    }()
    private var running: [String: Task<UIImage?, Never>] = [:]
    private let lock = NSLock()

    private init() {
        NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: nil) { [weak self] _ in
            self?.mem.removeAllObjects()
        }
    }

    /// veličina zaokružena na korake od 64 px: mala promjena okvira ne dekodira sliku ponovno
    static func key(_ url: URL, _ px: CGSize) -> String {
        // male slike (svjetlo iza vrata) imaju svoj ključ, da se ne pomiješaju sa sličicama
        let r = { (v: CGFloat) in v < 64 ? Int(v.rounded(.up)) : Int((v / 64).rounded(.up)) * 64 }
        let w = r(px.width), h = r(px.height)
        return "\(url.absoluteString)|\(w)x\(h)"
    }

    func cached(_ key: String) -> UIImage? { mem.object(forKey: key as NSString) }

    func load(_ url: URL, px: CGSize, fill: Bool) async -> UIImage? {
        let k = LtImages.key(url, px)
        if let i = cached(k) { return i }
        let t = task(k) {
            Task.detached(priority: .utility) { () -> UIImage? in
                guard let (data, _) = try? await URLSession.shared.data(from: url) else { return nil }
                return LtImages.decode(data, px: px, fill: fill)
            }
        }
        let img = await t.value
        finished(k)
        if let img = img {
            let cost = Int(img.size.width * img.scale * img.size.height * img.scale * 4)
            mem.setObject(img, forKey: k as NSString, cost: cost)
        }
        return img
    }

    /// isto učitavanje se ne pokreće dvaput (npr. ista slika u dva reda)
    private func task(_ k: String, make: () -> Task<UIImage?, Never>) -> Task<UIImage?, Never> {
        lock.lock(); defer { lock.unlock() }
        if let t = running[k] { return t }
        let t = make()
        running[k] = t
        return t
    }

    private func finished(_ k: String) {
        lock.lock(); defer { lock.unlock() }
        running[k] = nil
    }

    /// Umanjena slika (ImageIO), dekodirana odmah, izvan glavne niti
    private static func decode(_ data: Data, px: CGSize, fill: Bool) -> UIImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        var maxPx = max(px.width, px.height)
        if let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
           let iw = p[kCGImagePropertyPixelWidth] as? CGFloat, let ih = p[kCGImagePropertyPixelHeight] as? CGFloat, iw > 0, ih > 0 {
            let s = fill ? max(px.width / iw, px.height / ih) : min(px.width / iw, px.height / ih)
            maxPx = max(iw, ih) * min(s, 1)
        }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: max(Int(maxPx.rounded(.up)), 1),
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// Slika s adrese: prikazuje se tek kad je spremna (bez treperenja iz memorije)
struct LtImage: View {
    let url: String?
    var mode: ContentMode = .fill
    var alignment: Alignment = .center
    @Environment(\.displayScale) private var scale

    var body: some View {
        GeometryReader { g in
            Loaded(url: url.flatMap(URL.init(string:)), size: g.size, scale: scale, mode: mode, alignment: alignment)
        }
    }

    private struct Loaded: View {
        let url: URL?
        let size: CGSize
        let scale: CGFloat
        let mode: ContentMode
        let alignment: Alignment
        @State private var img: UIImage?
        @State private var shown: String?

        private var px: CGSize { CGSize(width: size.width * scale, height: size.height * scale) }
        private var key: String? {
            guard let u = url, size.width > 1, size.height > 1 else { return nil }
            return LtImages.key(u, px)
        }

        var body: some View {
            ZStack(alignment: alignment) {
                if let i = img {
                    Image(uiImage: i)
                        .resizable()
                        .aspectRatio(contentMode: mode)
                        .frame(width: size.width, height: size.height, alignment: alignment)
                        .transition(.opacity)
                }
            }
            .frame(width: size.width, height: size.height, alignment: alignment)
            .clipped()
            .task(id: key) {
                guard let k = key, let u = url else { img = nil; return }
                if shown == k { return }
                if let c = LtImages.shared.cached(k) {
                    img = c; shown = k
                    return
                }
                let r = await LtImages.shared.load(u, px: px, fill: mode == .fill)
                if Task.isCancelled { return }
                withAnimation(.easeOut(duration: 0.2)) { img = r }
                shown = k
            }
        }
    }
}

/// Boje slike razlivene iza cijelog ekrana. Slika se zamuti jednom, u veličini sličice, pa je
/// pozadina obična mala slika (nema živog zamućenja koje bi pri listanju trošilo bateriju).
struct LtAmbient: View {
    let url: String?
    @State private var img: UIImage?

    private static let context = CIContext(options: [.cacheIntermediates: false])
    private static let done = NSCache<NSString, UIImage>()

    var body: some View {
        Lt.ink
            .overlay {
                if let i = img {
                    // ispuni bez rastezanja (rastegnuta slika daje okomite pruge)
                    Color.clear.overlay(Image(uiImage: i).resizable().interpolation(.high).scaledToFill())
                        .opacity(0.75)
                        .id(ObjectIdentifier(i))
                        .transition(.opacity)
                }
            }
            .overlay(LinearGradient(stops: [.init(color: Lt.ink.opacity(0.1), location: 0), .init(color: Lt.ink.opacity(0.45), location: 0.5), .init(color: Lt.ink, location: 0.9)],
                                    startPoint: .top, endPoint: .bottom))
            .clipped()
            .ignoresSafeArea()
            .accessibilityHidden(true)
            .task(id: url) {
                guard let s = url, let u = URL(string: s) else { return }
                var out = Self.done.object(forKey: s as NSString)
                if out == nil, let small = await LtImages.shared.load(u, px: CGSize(width: 48, height: 48), fill: true) {
                    out = await Task.detached(priority: .utility) { Self.blur(small) }.value
                    if let o = out { Self.done.setObject(o, forKey: s as NSString) }
                }
                if Task.isCancelled || out == nil { return }
                withAnimation(.easeInOut(duration: 0.8)) { img = out }
            }
    }

    private static func blur(_ i: UIImage) -> UIImage? {
        guard let cg = i.cgImage else { return nil }
        let src = CIImage(cgImage: cg)
        let b = CIFilter.gaussianBlur()
        b.inputImage = src.clampedToExtent()
        b.radius = 14
        let c = CIFilter.colorControls()
        c.inputImage = b.outputImage
        c.saturation = 1.15
        guard let o = c.outputImage, let r = context.createCGImage(o, from: src.extent) else { return nil }
        return UIImage(cgImage: r)
    }
}
