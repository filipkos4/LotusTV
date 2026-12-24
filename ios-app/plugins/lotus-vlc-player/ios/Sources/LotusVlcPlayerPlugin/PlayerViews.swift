import UIKit

struct VlcEpisode {
    let id: String
    let label: String
    let title: String
    let still: URL?
    let watched: Bool
}

struct VlcCastMember {
    let name: String
    let role: String
    let photo: URL?
}

struct VlcSubtitle {
    let url: URL
    let lang: String
    let label: String
    /// podudaranje s datotekom, izvor i izdanje
    let detail: String
}

/// Postavke iz aplikacije (Profil → Reprodukcija / Titlovi / Zvuk)
struct VlcPrefs {
    var seekStep = 10
    var speed: Float = 1
    var autoplayNext = true
    var nextCountdown = 10
    var fill = false
    var networkCache = 3000
    var audioLang = ""
    var subLang = ""
    var subSize = 100
    var subColor = 0xFFFFFF
    var subBg = 0
    var subBold = false
    var subOutline = true
    var introAutoSkip = true
    var introDefault = 90
    var outroAutoNext = true
}

/// Zapamćeno za ovu seriju (iz aplikacije)
struct VlcSeries {
    var introStart: Double?
    var introEnd: Double?
    var subDelayMs = 0
    var audioName: String?
    /// koliko sekundi prije kraja počinje odjavna špica
    var outroFromEnd: Double?
}

struct VlcPlayerConfig {
    let url: URL
    let title: String
    let subtitle: String
    let startTime: Double
    let subtitles: [VlcSubtitle]
    let selectedSubtitle: Int?
    let nextLabel: String?
    let prefs: VlcPrefs
    let series: VlcSeries
    /// slika za zaključani ekran (plakat / kadar epizode)
    var artwork: URL?
    /// izvor je MP4/HLS: može se prebaciti u sistemski player (slika u slici, AirPlay)
    var systemCompatible = false
    /// epizode sezone (popis unutar playera)
    var episodes: [VlcEpisode] = []
    var currentEpisode: String?
    /// ekran na pauzi
    var pauseOverview: String?
    var pauseMeta = ""
    var pauseCast: [VlcCastMember] = []
}

/// Pogled koji propušta dodire kroz prazna mjesta (da dodir na video uvijek stigne do gesta)
final class PassthroughView: UIView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let v = super.hitTest(point, with: event)
        return v === self ? nil : v
    }
}

final class PassthroughStack: UIStackView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let v = super.hitTest(point, with: event)
        return v === self ? nil : v
    }
}

/// pogled čiji je sloj gradijent (prati veličinu pogleda bez ručnog postavljanja okvira)
final class PlayerGradientView: UIView {
    override class var layerClass: AnyClass { CAGradientLayer.self }
    var gradient: CAGradientLayer { layer as! CAGradientLayer }
    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }
}
