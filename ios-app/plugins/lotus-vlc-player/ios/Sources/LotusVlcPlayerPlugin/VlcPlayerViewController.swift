import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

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

/// Nativni player na VLCKitu: MKV, HEVC, DTS/AC3, ugrađeni titlovi i više zvučnih zapisa.
final class VlcPlayerViewController: UIViewController, VLCMediaPlayerDelegate {

    // MARK: Povratni pozivi prema pluginu
    var onProgress: ((Double, Double) -> Void)?
    var onClose: ((Double, Double, Bool) -> Void)?
    var onNext: (() -> Void)?
    var onSubtitleChosen: ((String?) -> Void)?
    /// pamćenje po seriji: ključevi subDelayMs, audioName, introStart, introEnd (-1 = zaboravi)
    var onSeries: (([String: Any]) -> Void)?
    /// prebaci na sistemski player (PiP) od zadanog trenutka
    var onSystemPlayer: ((Double) -> Void)?
    /// odabrana druga epizoda iz popisa
    var onEpisode: ((String) -> Void)?

    private let config: VlcPlayerConfig
    private var prefs: VlcPrefs
    private let player: VLCMediaPlayer

    // MARK: Pogledi
    private let videoView = UIView()
    private let gestureView = UIView()
    private let overlay = PassthroughView()
    private let topGradient = CAGradientLayer()
    /// lagano zatamnjenje cijele slike dok se vide kontrole (svijetle scene)
    private let dimLayer = CALayer()
    private let bottomGradient = CAGradientLayer()
    private let closeButton = UIButton(type: .system)
    private let titleLabel = UILabel()
    private let subtitleLabel = UILabel()
    private let lockButton = UIButton(type: .system)
    private let pipButton = UIButton(type: .system)
    private let episodesButton = UIButton(type: .system)
    private let restartButton = UIButton(type: .system)
    private let creditsButton = UIButton(type: .system)
    private let scrubBubble = UILabel()
    private var delayStack: UIStackView?
    private var delayShown = false
    private var outroTimer: Timer?
    private var outroLeft = 0
    private var outroCancelled = false
    private var panMode = 0 // 1 premotavanje, 2 svjetlina, 3 glasnoća
    private var panStart: Double = 0
    private var panTarget: Double?
    private var remoteTargets: [(MPRemoteCommand, Any)] = []
    private var artworkItem: MPMediaItemArtwork?
    private var lifecycleObservers: [NSObjectProtocol] = []
    private var savedVideoTrack: Int32?
    private let fitButton = UIButton(type: .system)
    private let speedButton = UIButton(type: .system)
    private let playButton = UIButton(type: .system)
    private let backButton = UIButton(type: .system)
    private let forwardButton = UIButton(type: .system)
    private let slider = UISlider()
    private let timeLabel = UILabel()
    private let remainingLabel = UILabel()
    private let subsButton = UIButton(type: .system)
    private let audioButton = UIButton(type: .system)
    private let delayMinusButton = UIButton(type: .system)
    private let delayPlusButton = UIButton(type: .system)
    private let delayLabel = UILabel()
    private let nextButton = UIButton(type: .system)
    private let spinner = UIActivityIndicatorView(style: .large)
    private let messageLabel = UILabel()
    private let seekHud = UILabel()
    private let unlockButton = UIButton(type: .system)
    private let countdownView = UIView()
    private let countdownLabel = UILabel()
    private let skipIntroButton = UIButton(type: .system)
    private let moreButton = UIButton(type: .system)
    private let haptic = UIImpactFeedbackGenerator(style: .light)

    // MARK: Stanje
    private var hideTimer: Timer?
    private var unlockTimer: Timer?
    private var countdownTimer: Timer?
    private var countdownLeft = 0
    private var lastReport = Date.distantPast
    private var isScrubbing = false
    private var finished = false
    private var locked = false
    private var subDelayMs = 0
    private var tempFiles: [URL] = []
    private var activeExternal: Int?
    /// titl preuzet prije nego je video krenuo: dodaje se tek kad krene reprodukcija
    private var pendingSlave: URL?
    private var outroChapterAt: Double?
    private var slaveTimer: Timer?
    private var lastVideoSize = CGSize.zero
    private var series: VlcSeries
    private var introSkipped = false
    private var startedOnce = false

    init(config: VlcPlayerConfig) {
        self.config = config
        self.prefs = config.prefs
        self.series = config.series
        // Izgled titlova postavlja se pri stvaranju VLC-a (freetype)
        let p = config.prefs
        let rel = max(8, min(30, Int((16.0 * 100.0 / Double(max(p.subSize, 40))).rounded())))
        var options: [String] = [
            "--freetype-rel-fontsize=\(rel)",
            "--freetype-color=\(p.subColor)",
            "--freetype-background-color=0",
            "--freetype-background-opacity=\(p.subBg)",
            "--freetype-outline-thickness=\(p.subOutline ? 4 : 0)",
            "--freetype-outline-opacity=\(p.subOutline ? 255 : 0)"
        ]
        if p.subBold { options.append("--freetype-bold") }
        self.player = VLCMediaPlayer(options: options)
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    deinit {
        hideTimer?.invalidate()
        unlockTimer?.invalidate()
        countdownTimer?.invalidate()
        slaveTimer?.invalidate()
        outroTimer?.invalidate()
        pauseTimer?.invalidate()
        lifecycleObservers.forEach { NotificationCenter.default.removeObserver($0) }
        for f in tempFiles { try? FileManager.default.removeItem(at: f) }
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    /// iPad: player prati kako držiš uređaj (bez prisilnog okretanja)
    private var isPad: Bool { traitCollection.userInterfaceIdiom == .pad }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { isPad ? .all : .allButUpsideDown }

    // MARK: Životni ciklus

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        buildUI()

        player.delegate = self
        player.drawable = videoView

        let media = VLCMedia(url: config.url)
        media.addOption(":network-caching=\(prefs.networkCache)")
        if !prefs.audioLang.isEmpty {
            media.addOption(":audio-language=\(prefs.audioLang)")
        }
        if !prefs.subLang.isEmpty {
            // ugrađeni titlovi (MKV) na željenom jeziku biraju se sami
            media.addOption(":sub-language=\(prefs.subLang)")
        }
        if config.startTime > 5 {
            media.addOption(":start-time=\(Int(config.startTime))")
        }
        player.media = media
        player.play()
        if prefs.speed != 1 { player.rate = prefs.speed }

        if let i = config.selectedSubtitle, i >= 0, i < config.subtitles.count {
            loadExternalSubtitle(i)
        }
        if series.subDelayMs != 0 { setDelay(series.subDelayMs, report: false) }
        spinner.startAnimating()
        setControls(visible: true)
        haptic.prepare()
        setupNowPlaying()
        observeLifecycle()
    }

    // MARK: Zaključani ekran, Kontrolni centar i pozadina

    private func setupNowPlaying() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        try? AVAudioSession.sharedInstance().setActive(true)
        let c = MPRemoteCommandCenter.shared()
        func add(_ cmd: MPRemoteCommand, _ handler: @escaping (MPRemoteCommandEvent) -> MPRemoteCommandHandlerStatus) {
            cmd.isEnabled = true
            remoteTargets.append((cmd, cmd.addTarget(handler: handler)))
        }
        add(c.playCommand) { [weak self] _ in self?.player.play(); return .success }
        add(c.pauseCommand) { [weak self] _ in self?.player.pause(); return .success }
        add(c.togglePlayPauseCommand) { [weak self] _ in
            guard let s = self else { return .commandFailed }
            if s.player.isPlaying { s.player.pause() } else { s.player.play() }
            return .success
        }
        let step = NSNumber(value: prefs.seekStep)
        c.skipForwardCommand.preferredIntervals = [step]
        c.skipBackwardCommand.preferredIntervals = [step]
        add(c.skipForwardCommand) { [weak self] _ in
            guard let s = self else { return .commandFailed }
            s.player.jumpForward(Int32(s.prefs.seekStep)); s.updateNowPlaying(); return .success
        }
        add(c.skipBackwardCommand) { [weak self] _ in
            guard let s = self else { return .commandFailed }
            s.player.jumpBackward(Int32(s.prefs.seekStep)); s.updateNowPlaying(); return .success
        }
        add(c.changePlaybackPositionCommand) { [weak self] e in
            guard let s = self, let e = e as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            s.jump(to: e.positionTime); s.updateNowPlaying(); return .success
        }
        if config.nextLabel != nil {
            add(c.nextTrackCommand) { [weak self] _ in self?.nextTapped(); return .success }
        }
        updateNowPlaying()
        if let u = config.artwork {
            URLSession.shared.dataTask(with: u) { [weak self] data, _, _ in
                guard let data = data, let img = UIImage(data: data) else { return }
                DispatchQueue.main.async {
                    self?.artworkItem = MPMediaItemArtwork(boundsSize: img.size) { _ in img }
                    self?.updateNowPlaying()
                }
            }.resume()
        }
    }

    private func updateNowPlaying() {
        guard !finished else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: config.subtitle.isEmpty ? config.title : config.subtitle,
            MPMediaItemPropertyArtist: config.title,
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.video.rawValue,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentSeconds(),
            MPNowPlayingInfoPropertyPlaybackRate: player.isPlaying ? Double(player.rate) : 0.0
        ]
        let d = durationSeconds()
        if d > 0 { info[MPMediaItemPropertyPlaybackDuration] = d }
        if let a = artworkItem { info[MPMediaItemPropertyArtwork] = a }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    private func teardownNowPlaying() {
        for (cmd, target) in remoteTargets { cmd.removeTarget(target) }
        remoteTargets = []
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    }

    /// U pozadini (zaključan ekran) VLC ne smije crtati sliku: isključi video, zvuk ide dalje.
    private func observeLifecycle() {
        let nc = NotificationCenter.default
        lifecycleObservers.append(nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let s = self, !s.finished, s.player.isPlaying else { return }
            s.savedVideoTrack = s.player.currentVideoTrackIndex
            s.player.currentVideoTrackIndex = -1
        })
        lifecycleObservers.append(nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let s = self, let v = s.savedVideoTrack else { return }
            s.savedVideoTrack = nil
            s.player.currentVideoTrackIndex = v
        })
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
        requestOrientation(.landscape)
        becomeFirstResponder()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let w = view.bounds.width, h = view.bounds.height
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        dimLayer.frame = CGRect(x: 0, y: 0, width: w, height: h)
        topGradient.frame = CGRect(x: 0, y: 0, width: w, height: 140)
        bottomGradient.frame = CGRect(x: 0, y: h - min(360, h * 0.72), width: w, height: min(360, h * 0.72))
        CATransaction.commit()
        applyFit(animated: false)
    }

    private func requestOrientation(_ mask: UIInterfaceOrientationMask) {
        guard !isPad else { return }
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in }
        }
    }

    // MARK: Gradivni blokovi

    /// boje i font kao u ostatku aplikacije (tinta, bjelokost, zlato; naslovi u serifu)
    private enum Pal {
        static let ink = UIColor(red: 12 / 255, green: 10 / 255, blue: 9 / 255, alpha: 1)
        static let ivory = UIColor(red: 243 / 255, green: 236 / 255, blue: 224 / 255, alpha: 1)
        static let gold = UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1)
        static func serif(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
            let base = UIFont.systemFont(ofSize: size, weight: weight)
            guard let d = base.fontDescriptor.withDesign(.serif) else { return base }
            return UIFont(descriptor: d, size: size)
        }
    }

    private static let blur = UIBlurEffect(style: .systemUltraThinMaterialDark)

    private func symbol(_ name: String, _ size: CGFloat, weight: UIImage.SymbolWeight = .bold) -> UIImage? {
        UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
            ?? UIImage(systemName: "questionmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
    }

    /// Osnova gumba: pravo Liquid Glass staklo na iOS-u 26, inače mutna (blur) pozadina
    private func baseConfig(filled: Bool, radius: CGFloat) -> UIButton.Configuration {
        if !filled {
            #if compiler(>=6.2)
            if #available(iOS 26.0, *) {
                var g = UIButton.Configuration.glass()
                g.cornerStyle = .capsule
                return g
            }
            #endif
        }
        var c = UIButton.Configuration.plain()
        var bg = UIBackgroundConfiguration.clear()
        if filled { bg.backgroundColor = Pal.ivory } else { bg.visualEffect = Self.blur }
        bg.cornerRadius = radius
        c.background = bg
        return c
    }

    /// Okrugli stakleni gumb
    private func circle(_ button: UIButton, _ name: String, size: CGFloat, diameter: CGFloat) {
        var c = baseConfig(filled: false, radius: diameter / 2)
        c.image = symbol(name, size)
        c.baseForegroundColor = Pal.ivory
        c.contentInsets = .zero
        button.configuration = c
        button.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            button.widthAnchor.constraint(equalToConstant: diameter),
            button.heightAnchor.constraint(equalToConstant: diameter)
        ])
    }

    /// Gumb bez pozadine (sredina playera): samo ikona sa sjenom, kao u kinu
    private func bare(_ button: UIButton, _ name: String, size: CGFloat, diameter: CGFloat) {
        var c = UIButton.Configuration.plain()
        c.image = symbol(name, size, weight: .semibold)
        c.baseForegroundColor = Pal.ivory
        c.contentInsets = .zero
        button.configuration = c
        button.layer.shadowColor = UIColor.black.cgColor
        button.layer.shadowOpacity = 0.75
        button.layer.shadowRadius = 14
        button.layer.shadowOffset = .zero
        button.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            button.widthAnchor.constraint(equalToConstant: diameter),
            button.heightAnchor.constraint(equalToConstant: diameter)
        ])
    }

    /// Gumb bez pozadine: zlatna ikona i tekst (donji red playera)
    private func textButton(_ button: UIButton, _ title: String, symbol name: String) {
        var c = UIButton.Configuration.plain()
        c.title = title
        c.baseForegroundColor = Pal.ivory
        c.image = symbol(name, 14, weight: .semibold)?.withTintColor(Pal.gold, renderingMode: .alwaysOriginal)
        c.imagePadding = 7
        c.contentInsets = NSDirectionalEdgeInsets(top: 8, leading: 8, bottom: 8, trailing: 8)
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
            var outgoing = incoming
            outgoing.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
            return outgoing
        }
        button.configuration = c
        button.layer.shadowColor = UIColor.black.cgColor
        button.layer.shadowOpacity = 0.5
        button.layer.shadowRadius = 6
        button.layer.shadowOffset = .zero
        button.translatesAutoresizingMaskIntoConstraints = false
    }

    /// Gumb u obliku kapsule s ikonom i tekstom
    private func pill(_ button: UIButton, _ title: String, symbol name: String?, filled: Bool = false) {
        var c = baseConfig(filled: filled, radius: 19)
        c.title = title
        c.baseForegroundColor = filled ? Pal.ink : Pal.ivory
        if let name = name {
            // ikona u zlatnoj boji na staklenim gumbima
            c.image = filled ? symbol(name, 13, weight: .semibold)
                : symbol(name, 13, weight: .semibold)?.withTintColor(Pal.gold, renderingMode: .alwaysOriginal)
            c.imagePadding = 7
        }
        c.contentInsets = NSDirectionalEdgeInsets(top: 9, leading: 15, bottom: 9, trailing: 15)
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
            var outgoing = incoming
            outgoing.font = UIFont.systemFont(ofSize: 14, weight: .bold)
            return outgoing
        }
        button.configuration = c
        button.translatesAutoresizingMaskIntoConstraints = false
    }

    private func stack(_ views: [UIView], axis: NSLayoutConstraint.Axis = .horizontal, spacing: CGFloat) -> PassthroughStack {
        let s = PassthroughStack(arrangedSubviews: views)
        s.axis = axis
        s.spacing = spacing
        s.alignment = .center
        s.translatesAutoresizingMaskIntoConstraints = false
        return s
    }

    // MARK: Sučelje

    private func buildUI() {
        // Video: VLC na njega stavlja vlastite geste, zato dodiri idu na zaseban sloj iznad njega
        videoView.backgroundColor = .black
        videoView.isUserInteractionEnabled = false
        videoView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(videoView)

        gestureView.backgroundColor = .clear
        gestureView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(gestureView)

        overlay.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(overlay)
        topGradient.colors = [Pal.ink.withAlphaComponent(0.8).cgColor, Pal.ink.withAlphaComponent(0).cgColor]
        bottomGradient.colors = [Pal.ink.withAlphaComponent(0).cgColor, Pal.ink.withAlphaComponent(0.6).cgColor, Pal.ink.withAlphaComponent(0.95).cgColor]
        bottomGradient.locations = [0, 0.4, 1]
        dimLayer.backgroundColor = Pal.ink.withAlphaComponent(0.28).cgColor
        overlay.layer.addSublayer(dimLayer)
        overlay.layer.addSublayer(topGradient)
        overlay.layer.addSublayer(bottomGradient)

        // --- Gornja traka: zatvori | slika u slici, zaključaj
        bare(closeButton, "xmark", size: 19, diameter: 44)
        closeButton.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        bare(lockButton, "lock.open.fill", size: 18, diameter: 44)
        lockButton.addTarget(self, action: #selector(lockTapped), for: .touchUpInside)
        bare(pipButton, "pip.enter", size: 18, diameter: 44)
        pipButton.addTarget(self, action: #selector(pipTapped), for: .touchUpInside)
        pipButton.isHidden = !(config.systemCompatible && AVPictureInPictureController.isPictureInPictureSupported())
        let topSpacer = UIView()
        topSpacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let top = stack([closeButton, topSpacer, pipButton, lockButton], spacing: 12)
        overlay.addSubview(top)

        // --- Sredina: natrag, play/pauza, naprijed
        let step = prefs.seekStep
        bare(backButton, "gobackward.\(step)", size: 27, diameter: 64)
        bare(playButton, "pause.fill", size: 40, diameter: 80)
        bare(forwardButton, "goforward.\(step)", size: 27, diameter: 64)
        backButton.addTarget(self, action: #selector(backTapped), for: .touchUpInside)
        playButton.addTarget(self, action: #selector(playTapped), for: .touchUpInside)
        forwardButton.addTarget(self, action: #selector(forwardTapped), for: .touchUpInside)
        let center = stack([backButton, playButton, forwardButton], spacing: 72)
        overlay.addSubview(center)

        // --- Dolje (kao Apple TV): naslov, traka vremena, vrijeme, gumbi
        titleLabel.text = config.title
        titleLabel.font = Pal.serif(23, .bold)
        titleLabel.textColor = Pal.ivory
        titleLabel.adjustsFontSizeToFitWidth = true
        titleLabel.minimumScaleFactor = 0.7
        subtitleLabel.text = config.subtitle
        subtitleLabel.font = .systemFont(ofSize: 12, weight: .bold)
        subtitleLabel.textColor = Pal.gold
        // sjena: tekst se čita i na svijetloj sceni
        for v in [titleLabel, subtitleLabel, timeLabel, remainingLabel, slider] as [UIView] {
            v.layer.shadowColor = UIColor.black.cgColor
            v.layer.shadowOpacity = 0.6
            v.layer.shadowRadius = 6
            v.layer.shadowOffset = .zero
        }
        let titles = stack([subtitleLabel, titleLabel], axis: .vertical, spacing: 2)
        titles.alignment = .leading

        slider.minimumTrackTintColor = Pal.ivory
        slider.maximumTrackTintColor = UIColor.white.withAlphaComponent(0.25)
        setTrack(thick: false)
        slider.setThumbImage(thumbImage(14), for: .normal)
        slider.setThumbImage(thumbImage(24), for: .highlighted)
        slider.addTarget(self, action: #selector(sliderTouched), for: .touchDown)
        slider.addTarget(self, action: #selector(sliderChanged), for: .valueChanged)
        slider.addTarget(self, action: #selector(sliderReleased), for: [.touchUpInside, .touchUpOutside, .touchCancel])

        for l in [timeLabel, remainingLabel] {
            l.font = .monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
            l.textColor = Pal.ivory.withAlphaComponent(0.85)
            l.text = "0:00"
        }
        timeLabel.textAlignment = .left
        remainingLabel.textAlignment = .right
        // vrijeme lijevo i desno od trake, u istom redu
        for l in [timeLabel, remainingLabel] {
            l.setContentHuggingPriority(.required, for: .horizontal)
            l.setContentCompressionResistancePriority(.required, for: .horizontal)
        }
        slider.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let timeRow = stack([timeLabel, slider, remainingLabel], spacing: 12)

        scrubBubble.font = .monospacedDigitSystemFont(ofSize: 15, weight: .bold)
        scrubBubble.textColor = Pal.ink
        scrubBubble.backgroundColor = Pal.ivory
        scrubBubble.textAlignment = .center
        scrubBubble.layer.cornerRadius = 13
        scrubBubble.layer.masksToBounds = true
        scrubBubble.alpha = 0
        overlay.addSubview(scrubBubble)

        // gumbi: Epizode, Titlovi, Zvuk, brzina, pomak titla | prikaz, više
        textButton(episodesButton, "Epizode", symbol: "list.bullet")
        episodesButton.addTarget(self, action: #selector(episodesTapped), for: .touchUpInside)
        episodesButton.isHidden = config.episodes.count < 2
        textButton(subsButton, "Titlovi", symbol: "captions.bubble")
        subsButton.showsMenuAsPrimaryAction = true
        subsButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.subtitleMenu() ?? [])
        }])
        textButton(audioButton, "Zvuk", symbol: "waveform")
        audioButton.showsMenuAsPrimaryAction = true
        audioButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.audioMenu() ?? [])
        }])
        textButton(speedButton, speedTitle(), symbol: "gauge.with.dots.needle.67percent")
        speedButton.showsMenuAsPrimaryAction = true
        speedButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.speedMenu() ?? [])
        }])
        circle(delayMinusButton, "minus", size: 12, diameter: 32)
        circle(delayPlusButton, "plus", size: 12, diameter: 32)
        delayMinusButton.addTarget(self, action: #selector(delayMinus), for: .touchUpInside)
        delayPlusButton.addTarget(self, action: #selector(delayPlus), for: .touchUpInside)
        delayLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .semibold)
        delayLabel.textColor = Pal.ivory
        delayLabel.text = "Titl 0.0 s"
        let delay = stack([delayMinusButton, delayLabel, delayPlusButton], spacing: 6)
        delay.isHidden = true
        delayStack = delay
        bare(fitButton, prefs.fill ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", size: 17, diameter: 40)
        fitButton.addTarget(self, action: #selector(fitTapped), for: .touchUpInside)
        bare(moreButton, "ellipsis", size: 18, diameter: 40)
        moreButton.showsMenuAsPrimaryAction = true
        moreButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.moreMenu() ?? [])
        }])
        let rowSpacer = UIView()
        rowSpacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let buttonRow = stack([episodesButton, subsButton, audioButton, speedButton, delay, rowSpacer, fitButton, moreButton], spacing: 14)

        let bottom = stack([titles, timeRow, buttonRow], axis: .vertical, spacing: 4)
        bottom.alignment = .fill
        bottom.setCustomSpacing(12, after: titles)
        bottom.setCustomSpacing(6, after: timeRow)
        overlay.addSubview(bottom)

        // --- Pokazatelji
        spinner.color = Pal.ivory
        spinner.hidesWhenStopped = true
        spinner.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(spinner)

        messageLabel.textColor = Pal.ivory
        messageLabel.font = .systemFont(ofSize: 15, weight: .semibold)
        messageLabel.numberOfLines = 0
        messageLabel.textAlignment = .center
        messageLabel.isHidden = true
        messageLabel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(messageLabel)

        seekHud.font = .systemFont(ofSize: 20, weight: .heavy)
        seekHud.textColor = Pal.ivory
        seekHud.textAlignment = .center
        seekHud.backgroundColor = Pal.ink.withAlphaComponent(0.6)
        seekHud.layer.cornerRadius = 36
        seekHud.layer.masksToBounds = true
        seekHud.alpha = 0
        seekHud.isUserInteractionEnabled = false
        seekHud.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(seekHud)

        circle(unlockButton, "lock.fill", size: 16, diameter: 48)
        unlockButton.addTarget(self, action: #selector(lockTapped), for: .touchUpInside)
        unlockButton.alpha = 0
        view.addSubview(unlockButton)

        pill(skipIntroButton, "Preskoči uvod", symbol: "forward.fill", filled: true)
        skipIntroButton.addTarget(self, action: #selector(skipIntroTapped), for: .touchUpInside)
        skipIntroButton.isHidden = true
        view.addSubview(skipIntroButton)

        // "Sljedeća" se pojavi tek kad krene odjavna špica
        if let next = config.nextLabel {
            pill(nextButton, "Sljedeća: \(next)", symbol: "forward.end.fill", filled: true)
            nextButton.addTarget(self, action: #selector(nextTapped), for: .touchUpInside)
        }
        nextButton.isHidden = true
        nextButton.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(nextButton)
        pill(creditsButton, "Gledaj špicu", symbol: nil)
        creditsButton.addTarget(self, action: #selector(watchCreditsTapped), for: .touchUpInside)
        creditsButton.isHidden = true
        view.addSubview(creditsButton)

        // "Nastavljeno od 12:34 · Ispočetka"
        pill(restartButton, "Nastavljeno od \(format(config.startTime)) · Ispočetka", symbol: "backward.end.fill")
        restartButton.addTarget(self, action: #selector(restartTapped), for: .touchUpInside)
        restartButton.alpha = 0
        view.addSubview(restartButton)

        buildPauseScreen()
        buildCountdown()

        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            videoView.topAnchor.constraint(equalTo: view.topAnchor),
            videoView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            videoView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            videoView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            gestureView.topAnchor.constraint(equalTo: view.topAnchor),
            gestureView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            gestureView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            gestureView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            overlay.topAnchor.constraint(equalTo: view.topAnchor),
            overlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            overlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            overlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            top.topAnchor.constraint(equalTo: g.topAnchor, constant: 10),
            top.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 18),
            top.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -18),

            center.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            center.centerYAnchor.constraint(equalTo: view.centerYAnchor),

            bottom.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 20),
            bottom.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -20),
            bottom.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -10),
            timeLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 54),
            remainingLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 60),

            spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            messageLabel.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            messageLabel.topAnchor.constraint(equalTo: center.bottomAnchor, constant: 24),
            messageLabel.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, multiplier: 0.8),

            seekHud.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            seekHud.widthAnchor.constraint(greaterThanOrEqualToConstant: 120),
            seekHud.heightAnchor.constraint(equalToConstant: 72),

            skipIntroButton.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -22),
            skipIntroButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -160),
            nextButton.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -22),
            nextButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -160),
            creditsButton.trailingAnchor.constraint(equalTo: nextButton.leadingAnchor, constant: -10),
            creditsButton.centerYAnchor.constraint(equalTo: nextButton.centerYAnchor),
            restartButton.topAnchor.constraint(equalTo: g.topAnchor, constant: 12),
            restartButton.centerXAnchor.constraint(equalTo: view.centerXAnchor),

            unlockButton.topAnchor.constraint(equalTo: g.topAnchor, constant: 14),
            unlockButton.centerXAnchor.constraint(equalTo: view.centerXAnchor),

            countdownView.topAnchor.constraint(equalTo: view.topAnchor),
            countdownView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            countdownView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            countdownView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        seekHudX = seekHud.centerXAnchor.constraint(equalTo: view.centerXAnchor)
        seekHudX?.isActive = true

        // Geste na zasebnom sloju: dodir = kontrole, dvostruki dodir = premotavanje, štipanje = popuni/prilagodi
        let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
        doubleTap.numberOfTapsRequired = 2
        gestureView.addGestureRecognizer(doubleTap)
        let singleTap = UITapGestureRecognizer(target: self, action: #selector(handleSingleTap))
        singleTap.require(toFail: doubleTap)
        gestureView.addGestureRecognizer(singleTap)
        let pinch = UIPinchGestureRecognizer(target: self, action: #selector(handlePinch(_:)))
        gestureView.addGestureRecognizer(pinch)
        // povlačenje: vodoravno premotavanje, okomito lijevo svjetlina, desno glasnoća
        let pan = UIPanGestureRecognizer(target: self, action: #selector(handlePan(_:)))
        pan.maximumNumberOfTouches = 1
        gestureView.addGestureRecognizer(pan)
    }

    private var seekHudX: NSLayoutConstraint?

    // MARK: Ekran na pauzi (opis epizode i glumci, kao na Netflixu)

    private let pauseView = UIView()
    private var pauseTimer: Timer?
    private var castImageViews: [(UIImageView, URL)] = []
    private var castLoaded = false
    /// ekran je prikazan (ili se upravo pojavljuje); isHidden kasni zbog animacije
    private var pauseShown = false

    private var hasPauseInfo: Bool { config.pauseOverview != nil || !config.pauseCast.isEmpty }

    private func buildPauseScreen() {
        pauseView.isHidden = true
        pauseView.alpha = 0
        pauseView.isUserInteractionEnabled = false // dodir ide na sloj s gestama (sakrij ekran)
        pauseView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(pauseView)
        guard hasPauseInfo else { return }

        let shade = PlayerGradientView()
        shade.gradient.startPoint = CGPoint(x: 0, y: 0.5)
        shade.gradient.endPoint = CGPoint(x: 1, y: 0.5)
        shade.gradient.colors = [Pal.ink.withAlphaComponent(0.94).cgColor, Pal.ink.withAlphaComponent(0.72).cgColor, Pal.ink.withAlphaComponent(0.35).cgColor]
        shade.gradient.locations = [0, 0.5, 1]
        shade.translatesAutoresizingMaskIntoConstraints = false
        pauseView.addSubview(shade)

        let watching = UILabel()
        watching.attributedText = NSAttributedString(string: "GLEDAŠ", attributes: [
            .kern: 2.4, .font: UIFont.systemFont(ofSize: 12, weight: .bold), .foregroundColor: Pal.gold
        ])
        let title = UILabel()
        title.text = config.title
        title.font = Pal.serif(34, .bold)
        title.textColor = Pal.ivory
        title.numberOfLines = 2
        let episode = UILabel()
        episode.text = config.subtitle
        episode.font = .systemFont(ofSize: 17, weight: .semibold)
        episode.textColor = Pal.ivory
        episode.numberOfLines = 2
        episode.isHidden = config.subtitle.isEmpty
        let meta = UILabel()
        meta.text = config.pauseMeta
        meta.font = .systemFont(ofSize: 14, weight: .medium)
        meta.textColor = Pal.ivory.withAlphaComponent(0.6)
        meta.isHidden = config.pauseMeta.isEmpty
        let overview = UILabel()
        overview.text = config.pauseOverview
        overview.font = .systemFont(ofSize: 15)
        overview.textColor = Pal.ivory.withAlphaComponent(0.82)
        overview.numberOfLines = 5
        overview.isHidden = config.pauseOverview == nil

        var castViews: [UIView] = []
        for c in config.pauseCast {
            let iv = UIImageView(image: symbol("person.fill", 20, weight: .regular)?.withTintColor(Pal.ivory.withAlphaComponent(0.35), renderingMode: .alwaysOriginal))
            iv.contentMode = .center
            iv.backgroundColor = UIColor.white.withAlphaComponent(0.08)
            iv.layer.cornerRadius = 26
            iv.layer.borderWidth = 1
            iv.layer.borderColor = Pal.gold.withAlphaComponent(0.35).cgColor
            iv.clipsToBounds = true
            iv.translatesAutoresizingMaskIntoConstraints = false
            if let u = c.photo { castImageViews.append((iv, u)) }
            let name = UILabel()
            name.text = c.name
            name.font = .systemFont(ofSize: 12, weight: .semibold)
            name.textColor = Pal.ivory.withAlphaComponent(0.9)
            name.textAlignment = .center
            name.numberOfLines = 2
            let col = stack([iv, name], axis: .vertical, spacing: 6)
            NSLayoutConstraint.activate([
                iv.widthAnchor.constraint(equalToConstant: 52),
                iv.heightAnchor.constraint(equalToConstant: 52),
                name.widthAnchor.constraint(equalToConstant: 76)
            ])
            castViews.append(col)
        }
        let castRow = stack(castViews, spacing: 10)
        castRow.alignment = .top
        castRow.isHidden = castViews.isEmpty

        let col = stack([watching, title, episode, meta, overview, castRow], axis: .vertical, spacing: 6)
        col.alignment = .leading
        col.setCustomSpacing(10, after: watching)
        col.setCustomSpacing(14, after: meta)
        col.setCustomSpacing(20, after: overview)
        pauseView.addSubview(col)

        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            pauseView.topAnchor.constraint(equalTo: view.topAnchor),
            pauseView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            pauseView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            pauseView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            shade.topAnchor.constraint(equalTo: pauseView.topAnchor),
            shade.bottomAnchor.constraint(equalTo: pauseView.bottomAnchor),
            shade.leadingAnchor.constraint(equalTo: pauseView.leadingAnchor),
            shade.trailingAnchor.constraint(equalTo: pauseView.trailingAnchor),
            col.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 44),
            col.centerYAnchor.constraint(equalTo: pauseView.centerYAnchor),
            col.widthAnchor.constraint(lessThanOrEqualTo: pauseView.widthAnchor, multiplier: 0.55),
            col.topAnchor.constraint(greaterThanOrEqualTo: g.topAnchor, constant: 12),
            col.bottomAnchor.constraint(lessThanOrEqualTo: g.bottomAnchor, constant: -12)
        ])
    }

    /// ekran se pojavi nakon 6 s pauze bez diranja
    private func schedulePauseScreen() {
        pauseTimer?.invalidate()
        guard hasPauseInfo, !pauseShown else { return }
        pauseTimer = Timer.scheduledTimer(withTimeInterval: 6, repeats: false) { [weak self] _ in
            self?.showPauseScreen()
        }
    }

    private func showPauseScreen() {
        guard !player.isPlaying, startedOnce, !locked, countdownView.isHidden, !pauseShown else { return }
        // otvoren izbornik ili popis epizoda, ili povlačiš traku: pokušaj kasnije
        if isScrubbing || presentedViewController != nil { schedulePauseScreen(); return }
        loadCastImages()
        hideTimer?.invalidate()
        pauseShown = true
        pauseView.isHidden = false
        UIView.animate(withDuration: 0.6, delay: 0, options: [.curveEaseOut]) {
            self.pauseView.alpha = 1
            self.overlay.alpha = 0
        }
    }

    private func hidePauseScreen() {
        pauseTimer?.invalidate()
        guard pauseShown else { return }
        pauseShown = false
        UIView.animate(withDuration: 0.25, animations: { self.pauseView.alpha = 0 }) { _ in
            if !self.pauseShown { self.pauseView.isHidden = true }
        }
    }

    /// fotografije glumaca tek kad se ekran prvi put pokaže
    private func loadCastImages() {
        guard !castLoaded else { return }
        castLoaded = true
        for (iv, url) in castImageViews {
            URLSession.shared.dataTask(with: url) { data, _, _ in
                guard let data = data, let img = UIImage(data: data) else { return }
                DispatchQueue.main.async {
                    iv.contentMode = .scaleAspectFill
                    iv.image = img
                }
            }.resume()
        }
    }

    /// sljedeća epizoda iz popisa sezone (za sliku i naslov na ekranu odbrojavanja)
    private var nextEpisode: VlcEpisode? {
        guard let cur = config.currentEpisode, let i = config.episodes.firstIndex(where: { $0.id == cur }),
              i + 1 < config.episodes.count else { return nil }
        return config.episodes[i + 1]
    }

    private let countdownImage = UIImageView()
    private let countdownRing = CAShapeLayer()
    private let ringView = UIView()

    private func buildCountdown() {
        countdownView.backgroundColor = Pal.ink
        countdownView.isHidden = true
        countdownView.clipsToBounds = true
        countdownView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(countdownView)

        // slika sljedeće epizode, zatamnjena
        countdownImage.contentMode = .scaleAspectFill
        countdownImage.alpha = 0
        countdownImage.translatesAutoresizingMaskIntoConstraints = false
        countdownView.addSubview(countdownImage)
        let shade = PlayerGradientView()
        shade.gradient.colors = [Pal.ink.withAlphaComponent(0.55).cgColor, Pal.ink.withAlphaComponent(0.7).cgColor, Pal.ink.withAlphaComponent(0.96).cgColor]
        shade.gradient.locations = [0, 0.5, 1]
        shade.translatesAutoresizingMaskIntoConstraints = false
        countdownView.addSubview(shade)

        let next = nextEpisode
        let small = UILabel()
        small.attributedText = NSAttributedString(string: "SLJEDEĆA EPIZODA", attributes: [
            .kern: 2.4, .font: UIFont.systemFont(ofSize: 12, weight: .bold), .foregroundColor: Pal.gold
        ])
        let big = UILabel()
        big.text = next?.title ?? config.nextLabel
        big.font = Pal.serif(32, .bold)
        big.textColor = Pal.ivory
        big.textAlignment = .center
        big.numberOfLines = 2
        let sub = UILabel()
        sub.text = next != nil ? config.nextLabel : nil
        sub.font = .systemFont(ofSize: 14, weight: .semibold)
        sub.textColor = Pal.ivory.withAlphaComponent(0.65)
        sub.isHidden = sub.text == nil || sub.text == big.text

        // krug koji se prazni do početka sljedeće epizode
        let d: CGFloat = 76
        ringView.translatesAutoresizingMaskIntoConstraints = false
        let path = UIBezierPath(arcCenter: CGPoint(x: d / 2, y: d / 2), radius: d / 2 - 3, startAngle: -.pi / 2, endAngle: .pi * 1.5, clockwise: true).cgPath
        let track = CAShapeLayer()
        track.path = path
        track.fillColor = UIColor.clear.cgColor
        track.strokeColor = UIColor.white.withAlphaComponent(0.15).cgColor
        track.lineWidth = 4
        countdownRing.path = path
        countdownRing.fillColor = UIColor.clear.cgColor
        countdownRing.strokeColor = Pal.gold.cgColor
        countdownRing.lineWidth = 4
        countdownRing.lineCap = .round
        ringView.layer.addSublayer(track)
        ringView.layer.addSublayer(countdownRing)
        countdownLabel.font = Pal.serif(30, .bold)
        countdownLabel.textColor = Pal.ivory
        countdownLabel.textAlignment = .center
        countdownLabel.translatesAutoresizingMaskIntoConstraints = false
        ringView.addSubview(countdownLabel)

        let play = UIButton(type: .system)
        pill(play, "Pusti sada", symbol: "play.fill", filled: true)
        play.addTarget(self, action: #selector(nextTapped), for: .touchUpInside)
        let cancel = UIButton(type: .system)
        pill(cancel, "Odustani", symbol: nil)
        cancel.addTarget(self, action: #selector(cancelCountdown), for: .touchUpInside)
        let row = stack([play, cancel], spacing: 12)
        let col = stack([small, big, sub, ringView, row], axis: .vertical, spacing: 8)
        col.setCustomSpacing(20, after: sub)
        col.setCustomSpacing(20, after: ringView)
        countdownView.addSubview(col)
        NSLayoutConstraint.activate([
            countdownImage.topAnchor.constraint(equalTo: countdownView.topAnchor),
            countdownImage.bottomAnchor.constraint(equalTo: countdownView.bottomAnchor),
            countdownImage.leadingAnchor.constraint(equalTo: countdownView.leadingAnchor),
            countdownImage.trailingAnchor.constraint(equalTo: countdownView.trailingAnchor),
            shade.topAnchor.constraint(equalTo: countdownView.topAnchor),
            shade.bottomAnchor.constraint(equalTo: countdownView.bottomAnchor),
            shade.leadingAnchor.constraint(equalTo: countdownView.leadingAnchor),
            shade.trailingAnchor.constraint(equalTo: countdownView.trailingAnchor),
            ringView.widthAnchor.constraint(equalToConstant: d),
            ringView.heightAnchor.constraint(equalToConstant: d),
            countdownLabel.centerXAnchor.constraint(equalTo: ringView.centerXAnchor),
            countdownLabel.centerYAnchor.constraint(equalTo: ringView.centerYAnchor),
            big.widthAnchor.constraint(lessThanOrEqualTo: countdownView.widthAnchor, multiplier: 0.8),
            col.centerXAnchor.constraint(equalTo: countdownView.centerXAnchor),
            col.centerYAnchor.constraint(equalTo: countdownView.centerYAnchor)
        ])
    }

    /// slika sljedeće epizode učitava se tek kad epizoda završi
    private func loadCountdownImage() {
        guard countdownImage.image == nil, let url = nextEpisode?.still ?? config.artwork else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data, let img = UIImage(data: data) else { return }
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.countdownImage.image = img
                UIView.animate(withDuration: 0.5) { self.countdownImage.alpha = 1 }
            }
        }.resume()
    }

    /// zaobljena traka vremena; dok je povlačiš postaje deblja (lakše se vidi gdje si)
    private func trackImage(_ color: UIColor, height: CGFloat) -> UIImage {
        let size = CGSize(width: height * 2 + 1, height: height)
        let img = UIGraphicsImageRenderer(size: size).image { _ in
            color.setFill()
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: height / 2).fill()
        }
        return img.resizableImage(withCapInsets: UIEdgeInsets(top: 0, left: height, bottom: 0, right: height))
    }

    private func setTrack(thick: Bool) {
        let h: CGFloat = thick ? 9 : 5
        slider.setMinimumTrackImage(trackImage(Pal.ivory, height: h), for: .normal)
        slider.setMaximumTrackImage(trackImage(UIColor.white.withAlphaComponent(0.38), height: h), for: .normal)
    }

    @objc private func sliderTouched() {
        UIView.transition(with: slider, duration: 0.15, options: .transitionCrossDissolve) { self.setTrack(thick: true) }
    }

    private func thumbImage(_ d: CGFloat) -> UIImage {
        let size = CGSize(width: d, height: d)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            Pal.ivory.setFill()
            ctx.cgContext.fillEllipse(in: CGRect(origin: .zero, size: size))
        }
    }

    // MARK: Kontrole

    @objc private func handleSingleTap() {
        if pauseShown {
            hidePauseScreen()
            setControls(visible: true)
            hideTimer?.invalidate()
            schedulePauseScreen()
            return
        }
        if locked {
            showUnlock()
            return
        }
        setControls(visible: overlay.alpha < 0.5)
    }

    private func setControls(visible: Bool) {
        if visible && !isScrubbing {
            // vrijeme se ne crta dok su kontrole skrivene: osvježi ga prije prikaza
            let t = currentSeconds(), d = durationSeconds()
            timeLabel.text = format(t)
            remainingLabel.text = d > 0 ? "-" + format(d - t) : "--:--"
            slider.value = player.position
        }
        UIView.animate(withDuration: 0.25) { self.overlay.alpha = visible ? 1 : 0 }
        if visible { scheduleHide() } else { hideTimer?.invalidate() }
    }

    private func scheduleHide() {
        // svaka radnja na pauzi odgađa ekran s opisom epizode
        if !player.isPlaying && startedOnce { schedulePauseScreen() }
        hideTimer?.invalidate()
        hideTimer = Timer.scheduledTimer(withTimeInterval: 4, repeats: false) { [weak self] _ in
            guard let self = self, self.player.isPlaying, !self.isScrubbing else { return }
            self.setControls(visible: false)
        }
    }

    @objc private func lockTapped() {
        locked.toggle()
        if locked {
            setControls(visible: false)
            showUnlock()
        } else {
            unlockTimer?.invalidate()
            UIView.animate(withDuration: 0.2) { self.unlockButton.alpha = 0 }
            setControls(visible: true)
        }
    }

    private func showUnlock() {
        UIView.animate(withDuration: 0.2) { self.unlockButton.alpha = 1 }
        unlockTimer?.invalidate()
        unlockTimer = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: false) { [weak self] _ in
            UIView.animate(withDuration: 0.3) { self?.unlockButton.alpha = 0 }
        }
    }

    @objc private func handleDoubleTap(_ g: UITapGestureRecognizer) {
        if locked { return }
        hidePauseScreen()
        let left = g.location(in: view).x < view.bounds.width / 2
        seek(left ? -prefs.seekStep : prefs.seekStep)
    }

    @objc private func handlePinch(_ g: UIPinchGestureRecognizer) {
        guard g.state == .ended, !locked else { return }
        let wantFill = g.scale > 1
        if wantFill != prefs.fill { fitTapped() }
    }

    private func seek(_ seconds: Int) {
        haptic.impactOccurred()
        if seconds < 0 { player.jumpBackward(Int32(-seconds)) } else { player.jumpForward(Int32(seconds)) }
        seekHud.text = seconds < 0 ? "   « \(-seconds) s   " : "   \(seconds) s »   "
        seekHudX?.constant = (seconds < 0 ? -1 : 1) * view.bounds.width / 4
        view.layoutIfNeeded()
        seekHud.alpha = 1
        UIView.animate(withDuration: 0.35, delay: 0.5, options: []) { self.seekHud.alpha = 0 }
        if overlay.alpha > 0.5 { scheduleHide() }
    }

    @objc private func playTapped() {
        haptic.impactOccurred()
        if player.isPlaying { player.pause() } else { player.play() }
        scheduleHide()
    }

    @objc private func backTapped() { seek(-prefs.seekStep) }
    @objc private func forwardTapped() { seek(prefs.seekStep) }

    @objc private func fitTapped() {
        prefs.fill.toggle()
        fitButton.configuration?.image = symbol(prefs.fill ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", 17, weight: .semibold)
        applyFit(animated: true)
        scheduleHide()
    }

    /// "Popuni": povećaj video tako da nema crnih rubova (VLC sam crta u omjeru slike)
    private func applyFit(animated: Bool) {
        let vs = player.videoSize
        let b = view.bounds.size
        var transform = CGAffineTransform.identity
        if prefs.fill, vs.width > 0, vs.height > 0, b.width > 0, b.height > 0 {
            let sx = b.width / vs.width, sy = b.height / vs.height
            let scale = max(sx, sy) / min(sx, sy)
            transform = CGAffineTransform(scaleX: scale, y: scale)
        }
        if animated {
            UIView.animate(withDuration: 0.25) { self.videoView.transform = transform }
        } else {
            videoView.transform = transform
        }
    }

    private func speedTitle() -> String {
        let s = prefs.speed
        return s == Float(Int(s)) ? "\(Int(s))×" : "\(s)×"
    }

    private func speedMenu() -> [UIMenuElement] {
        [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map { (v: Double) in
            let f = Float(v)
            return UIAction(title: v == 1 ? "Normalno" : "\(v)×", state: abs(prefs.speed - f) < 0.01 ? .on : .off) { [weak self] _ in
                guard let self = self else { return }
                self.prefs.speed = f
                self.player.rate = f
                self.speedButton.configuration?.title = self.speedTitle()
            }
        }
    }

    @objc private func sliderChanged() {
        isScrubbing = true
        let total = durationSeconds()
        let target = Double(slider.value) * total
        timeLabel.text = format(target)
        remainingLabel.text = "-" + format(total - target)
        hideTimer?.invalidate()
        // oblačić s vremenom iznad palca
        let track = slider.trackRect(forBounds: slider.bounds)
        let thumb = slider.thumbRect(forBounds: slider.bounds, trackRect: track, value: slider.value)
        let p = slider.convert(CGPoint(x: thumb.midX, y: thumb.minY), to: overlay)
        scrubBubble.text = format(target)
        scrubBubble.sizeToFit()
        let w = scrubBubble.bounds.width + 22, h: CGFloat = 28
        let x = min(max(p.x, w / 2 + 12), overlay.bounds.width - w / 2 - 12)
        scrubBubble.frame = CGRect(x: x - w / 2, y: p.y - h - 10, width: w, height: h)
        if scrubBubble.alpha < 1 { UIView.animate(withDuration: 0.15) { self.scrubBubble.alpha = 1 } }
    }

    @objc private func sliderReleased() {
        player.position = slider.value
        isScrubbing = false
        UIView.transition(with: slider, duration: 0.2, options: .transitionCrossDissolve) { self.setTrack(thick: false) }
        UIView.animate(withDuration: 0.2) { self.scrubBubble.alpha = 0 }
        scheduleHide()
    }

    // MARK: Popis epizoda

    @objc private func episodesTapped() {
        haptic.impactOccurred()
        hideTimer?.invalidate()
        let list = EpisodeListController(episodes: config.episodes, current: config.currentEpisode)
        list.onPick = { [weak self] e in
            guard let self = self, e.id != self.config.currentEpisode else { return }
            self.finish(ended: false) { [weak self] in self?.onEpisode?(e.id) }
        }
        list.onDismiss = { [weak self] in self?.scheduleHide() }
        let nav = UINavigationController(rootViewController: list)
        nav.overrideUserInterfaceStyle = .dark
        nav.modalPresentationStyle = .pageSheet
        if let sheet = nav.sheetPresentationController {
            sheet.detents = [.medium(), .large()]
            sheet.prefersGrabberVisible = true
            sheet.prefersEdgeAttachedInCompactHeight = true
        }
        present(nav, animated: true)
    }

    // MARK: Nastavak

    @objc private func restartTapped() {
        haptic.impactOccurred()
        jump(to: 0)
        introSkipped = false
        UIView.animate(withDuration: 0.25) { self.restartButton.alpha = 0 }
    }

    private func showRestartHint() {
        guard config.startTime > 5 else { return }
        UIView.animate(withDuration: 0.3) { self.restartButton.alpha = 1 }
        Timer.scheduledTimer(withTimeInterval: 7, repeats: false) { [weak self] _ in
            UIView.animate(withDuration: 0.4) { self?.restartButton.alpha = 0 }
        }
    }

    // MARK: Povlačenje prstom

    private func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double { min(max(v, lo), hi) }

    private func showHud(_ text: String) {
        seekHud.layer.removeAllAnimations()
        seekHud.text = "   \(text)   "
        seekHudX?.constant = 0
        seekHud.alpha = 1
    }

    private func hideHud() {
        UIView.animate(withDuration: 0.3, delay: 0.5, options: [.allowUserInteraction]) { self.seekHud.alpha = 0 }
    }

    private var audio: VLCAudio? { player.audio }

    @objc private func handlePan(_ g: UIPanGestureRecognizer) {
        guard !locked else { return }
        let tr = g.translation(in: view)
        switch g.state {
        case .began:
            hidePauseScreen()
            let v = g.velocity(in: view)
            if abs(v.x) > abs(v.y) {
                panMode = 1
                panStart = currentSeconds()
                hideTimer?.invalidate()
            } else if g.location(in: view).x < view.bounds.width / 2 {
                panMode = 2
                panStart = Double(UIScreen.main.brightness)
            } else {
                panMode = 3
                panStart = Double(audio?.volume ?? 100)
            }
        case .changed:
            if panMode == 1 {
                // cijela širina zaslona = 3 minute
                let d = durationSeconds()
                let t = clamp(panStart + Double(tr.x / max(1, view.bounds.width)) * 180, 0, d > 0 ? d - 1 : .greatestFiniteMagnitude)
                panTarget = t
                let delta = t - panStart
                showHud("\(format(t))   \(delta >= 0 ? "+" : "−")\(format(abs(delta)))")
                if d > 0 { slider.value = Float(t / d) }
            } else if panMode == 2 {
                let v = clamp(panStart - Double(tr.y / (view.bounds.height * 0.8)), 0, 1)
                UIScreen.main.brightness = CGFloat(v)
                showHud("☀︎  \(Int(v * 100)) %")
            } else if panMode == 3 {
                let v = clamp(panStart - Double(tr.y / (view.bounds.height * 0.8)) * 200, 0, 200)
                audio?.volume = Int32(v)
                showHud("\(v > 100 ? "🔊" : v > 0 ? "🔉" : "🔇")  \(Int(v)) %")
            }
        case .ended, .cancelled, .failed:
            if panMode == 1, let t = panTarget {
                haptic.impactOccurred()
                jump(to: t)
            }
            panMode = 0
            panTarget = nil
            hideHud()
            if overlay.alpha > 0.5 { scheduleHide() }
        default:
            break
        }
    }

    // MARK: Tipkovnica (Mac, iPad s tipkovnicom)

    override var canBecomeFirstResponder: Bool { true }

    override var keyCommands: [UIKeyCommand]? {
        let list: [(String, Selector, String)] = [
            (" ", #selector(keyPlayPause), "Pusti / pauziraj"),
            (UIKeyCommand.inputLeftArrow, #selector(backTapped), "Natrag"),
            (UIKeyCommand.inputRightArrow, #selector(forwardTapped), "Naprijed"),
            (UIKeyCommand.inputUpArrow, #selector(keyVolumeUp), "Glasnije"),
            (UIKeyCommand.inputDownArrow, #selector(keyVolumeDown), "Tiše"),
            (UIKeyCommand.inputEscape, #selector(closeTapped), "Zatvori player"),
            ("f", #selector(fitTapped), "Popuni / prilagodi"),
            ("n", #selector(keyNext), "Sljedeća epizoda"),
            ("i", #selector(keySkipIntro), "Preskoči uvod"),
            ("e", #selector(episodesTapped), "Epizode")
        ]
        return list.map { input, action, title in
            let k = UIKeyCommand(title: title, action: action, input: input, modifierFlags: [])
            k.wantsPriorityOverSystemBehavior = true
            return k
        }
    }

    @objc private func keyPlayPause() {
        playTapped()
        setControls(visible: true)
    }
    @objc private func keyNext() { if config.nextLabel != nil { nextTapped() } }
    @objc private func keySkipIntro() { if !skipIntroButton.isHidden { skipIntroTapped() } }
    @objc private func keyVolumeUp() { changeVolume(10) }
    @objc private func keyVolumeDown() { changeVolume(-10) }
    private func changeVolume(_ by: Int32) {
        guard let a = audio else { return }
        let v = min(200, max(0, a.volume + by))
        a.volume = v
        showHud("\(v > 0 ? "🔊" : "🔇")  \(v) %")
        hideHud()
    }

    @objc private func delayMinus() { setDelay(subDelayMs - 500) }
    @objc private func delayPlus() { setDelay(subDelayMs + 500) }

    private func setDelay(_ ms: Int, report: Bool = true) {
        subDelayMs = ms
        player.currentVideoSubTitleDelay = ms * 1000 // mikrosekunde
        delayLabel.text = String(format: "Titl %@%.1f s", ms > 0 ? "+" : "", Double(ms) / 1000)
        if report {
            haptic.impactOccurred()
            onSeries?(["subDelayMs": ms])
            scheduleHide()
        }
    }

    // MARK: Uvod

    private func jump(to seconds: Double) {
        player.time = VLCTime(int: Int32(max(0, seconds) * 1000))
    }

    private func flash(_ text: String) {
        seekHud.text = "   \(text)   "
        seekHudX?.constant = 0
        view.layoutIfNeeded()
        seekHud.alpha = 1
        UIView.animate(withDuration: 0.4, delay: 1.2, options: []) { self.seekHud.alpha = 0 }
    }

    @objc private func skipIntroTapped() {
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        introSkipped = true
        skipIntroButton.isHidden = true
        if let end = series.introEnd {
            jump(to: end)
        } else {
            let t = currentSeconds()
            let end = t + Double(prefs.introDefault)
            series.introStart = max(0, t - 2)
            series.introEnd = end
            onSeries?(["introStart": max(0, t - 2), "introEnd": end])
            jump(to: end)
        }
    }

    /// trenutak kad počinje odjavna špica (poglavlje, zapamćeno za seriju ili zadnje 2 minute)
    private func outroStart(_ d: Double) -> Double {
        if let c = outroChapterAt { return c }
        if let f = series.outroFromEnd, f > 0 { return d - f }
        return d - (d > 1200 ? 120 : 45)
    }

    private func updateOutro(_ t: Double, _ d: Double) {
        guard config.nextLabel != nil, d > 60, countdownView.isHidden else { hideOutro(); return }
        let start = outroStart(d)
        guard t >= start else {
            if !nextButton.isHidden { hideOutro() }
            if t < start - 5 { outroCancelled = false }
            return
        }
        guard nextButton.isHidden else { return }
        nextButton.isHidden = false
        haptic.impactOccurred()
        // točan početak špice poznat (poglavlje ili zapamćeno): sljedeća kreće sama
        let precise = outroChapterAt != nil || (series.outroFromEnd ?? 0) > 0
        if precise && prefs.autoplayNext && prefs.outroAutoNext && !outroCancelled { startOutroCountdown() }
    }

    private func nextTitle() -> String { "Sljedeća: \(config.nextLabel ?? "")" }

    private func hideOutro() {
        outroTimer?.invalidate()
        outroTimer = nil
        nextButton.isHidden = true
        creditsButton.isHidden = true
        nextButton.configuration?.title = nextTitle()
    }

    private func startOutroCountdown() {
        outroLeft = max(5, min(prefs.nextCountdown > 0 ? prefs.nextCountdown : 8, 10))
        creditsButton.isHidden = false
        nextButton.configuration?.title = "Sljedeća za \(outroLeft) s"
        outroTimer?.invalidate()
        outroTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] t in
            guard let self = self else { t.invalidate(); return }
            self.outroLeft -= 1
            if self.outroLeft <= 0 {
                t.invalidate()
                self.nextTapped()
            } else {
                self.nextButton.configuration?.title = "Sljedeća za \(self.outroLeft) s"
            }
        }
    }

    @objc private func watchCreditsTapped() {
        haptic.impactOccurred()
        outroCancelled = true
        outroTimer?.invalidate()
        outroTimer = nil
        creditsButton.isHidden = true
        nextButton.configuration?.title = nextTitle()
    }

    private func updateIntro(_ t: Double) {
        guard countdownView.isHidden else { return }
        if let end = series.introEnd {
            let start = series.introStart ?? 0
            let inIntro = t >= start && t < end - 1
            if inIntro && prefs.introAutoSkip && !introSkipped {
                introSkipped = true
                jump(to: end)
                flash("Uvod preskočen")
                return
            }
            skipIntroButton.isHidden = !inIntro || introSkipped
        } else {
            skipIntroButton.isHidden = !(t > 5 && t < 360) || introSkipped
        }
    }

    /// MKV često ima poglavlje "Opening"/"Intro": iz njega znamo točan uvod
    private func detectIntroChapter() {
        guard series.introEnd == nil else { return }
        let chapters = (player.chapterDescriptions(ofTitle: player.currentTitleIndex) as? [[AnyHashable: Any]]) ?? []
        for c in chapters {
            let name = (c[VLCChapterDescriptionName] as? String ?? "").lowercased()
            guard name.range(of: "intro|opening|^op$|^op |片头|片頭|オープニング", options: .regularExpression) != nil else { continue }
            let offset = ((c[VLCChapterDescriptionTimeOffset] as? NSNumber)?.doubleValue ?? 0) / 1000
            let duration = ((c[VLCChapterDescriptionDuration] as? NSNumber)?.doubleValue ?? 0) / 1000
            guard duration > 10 else { continue }
            series.introStart = offset
            series.introEnd = offset + duration
            onSeries?(["introStart": offset, "introEnd": offset + duration])
            return
        }
    }

    /// poglavlje "Ending"/"Credits": točan početak odjavne špice
    private func detectOutroChapter() {
        let chapters = (player.chapterDescriptions(ofTitle: player.currentTitleIndex) as? [[AnyHashable: Any]]) ?? []
        for c in chapters {
            let name = (c[VLCChapterDescriptionName] as? String ?? "").lowercased()
            guard name.range(of: "ending|outro|credits|^ed$|^ed |片尾|エンディング", options: .regularExpression) != nil else { continue }
            let offset = ((c[VLCChapterDescriptionTimeOffset] as? NSNumber)?.doubleValue ?? 0) / 1000
            if offset > 60 { outroChapterAt = offset; return }
        }
    }

    private func moreMenu() -> [UIMenuElement] {
        let t = currentSeconds()
        var items: [UIMenuElement] = [
            UIAction(title: "Uvod počinje ovdje (\(format(t)))", image: UIImage(systemName: "flag")) { [weak self] _ in
                guard let self = self else { return }
                self.series.introStart = t
                if let e = self.series.introEnd, e <= t { self.series.introEnd = nil }
                self.onSeries?(["introStart": t, "introEnd": self.series.introEnd ?? t + Double(self.prefs.introDefault)])
                if self.series.introEnd == nil { self.series.introEnd = t + Double(self.prefs.introDefault) }
                self.flash("Početak uvoda zapamćen")
            },
            UIAction(title: "Uvod završava ovdje (\(format(t)))", image: UIImage(systemName: "flag.checkered")) { [weak self] _ in
                guard let self = self else { return }
                let start = min(self.series.introStart ?? max(0, t - Double(self.prefs.introDefault)), t)
                self.series.introStart = start
                self.series.introEnd = t
                self.introSkipped = true
                self.onSeries?(["introStart": start, "introEnd": t])
                self.flash("Kraj uvoda zapamćen")
            }
        ]
        if series.introEnd != nil {
            items.append(UIAction(title: "Zaboravi uvod za ovu seriju", image: UIImage(systemName: "trash"), attributes: .destructive) { [weak self] _ in
                self?.series.introStart = nil
                self?.series.introEnd = nil
                self?.introSkipped = false
                self?.onSeries?(["introStart": -1, "introEnd": -1])
            })
        }
        let d = durationSeconds()
        var outro: [UIMenuElement] = []
        if d > 60, config.nextLabel != nil {
            outro.append(UIAction(title: "Odjavna špica počinje ovdje (\(format(t)))", image: UIImage(systemName: "forward.end")) { [weak self] _ in
                guard let self = self else { return }
                self.outroChapterAt = nil
                self.series.outroFromEnd = d - t
                self.onSeries?(["outroFromEnd": d - t])
                self.flash("Odjavna špica zapamćena")
            })
        }
        return [
            UIMenu(title: "Uvod (pamti se za cijelu seriju)", options: .displayInline, children: items),
            UIMenu(title: "Kraj epizode", options: .displayInline, children: outro),
        ]
    }

    @objc private func nextTapped() {
        countdownTimer?.invalidate()
        finish(ended: true) { [weak self] in self?.onNext?() }
    }

    @objc private func closeTapped() {
        finish(ended: false, then: nil)
    }

    /// Slika u slici: VLCKit 3 je nema, pa se MP4/HLS izvor nastavlja u sistemskom playeru
    @objc private func pipTapped() {
        let t = currentSeconds()
        haptic.impactOccurred()
        finish(ended: false, report: false) { [weak self] in self?.onSystemPlayer?(t) }
    }

    // MARK: Kraj epizode: odbrojavanje do sljedeće

    private func episodeEnded() {
        guard config.nextLabel != nil else {
            finish(ended: true, then: nil)
            return
        }
        if prefs.autoplayNext && prefs.nextCountdown <= 0 {
            nextTapped()
            return
        }
        setControls(visible: false)
        countdownView.isHidden = false
        loadCountdownImage()
        if prefs.autoplayNext {
            countdownLeft = prefs.nextCountdown
            countdownLabel.text = "\(countdownLeft)"
            ringView.isHidden = false
            let a = CABasicAnimation(keyPath: "strokeEnd")
            a.fromValue = 1
            a.toValue = 0
            a.duration = CFTimeInterval(countdownLeft)
            countdownRing.strokeEnd = 0
            countdownRing.add(a, forKey: "count")
            countdownTimer?.invalidate()
            countdownTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] t in
                guard let self = self else { t.invalidate(); return }
                self.countdownLeft -= 1
                self.countdownLabel.text = "\(max(0, self.countdownLeft))"
                if self.countdownLeft <= 0 {
                    t.invalidate()
                    self.nextTapped()
                }
            }
        } else {
            ringView.isHidden = true
        }
    }

    @objc private func cancelCountdown() {
        countdownTimer?.invalidate()
        countdownRing.removeAllAnimations()
        countdownView.isHidden = true
        messageLabel.text = "Epizoda je završila."
        messageLabel.isHidden = false
        setControls(visible: true)
    }

    private func finish(ended: Bool, report: Bool = true, then: (() -> Void)?) {
        if finished { return }
        teardownNowPlaying()
        finished = true
        let t = currentSeconds()
        let d = durationSeconds()
        hideTimer?.invalidate()
        unlockTimer?.invalidate()
        countdownTimer?.invalidate()
        outroTimer?.invalidate()
        player.delegate = nil
        player.stop()
        UIApplication.shared.isIdleTimerDisabled = false
        requestOrientation(.portrait)
        dismiss(animated: true) { [weak self] in
            if report { self?.onClose?(ended ? d : t, d, ended) } else { self?.onProgress?(t, d) }
            then?()
        }
    }

    // MARK: Titlovi i zvuk

    private func subtitleMenu() -> [UIMenuElement] {
        let current = player.currentVideoSubTitleIndex
        var items: [UIMenuElement] = [
            UIAction(title: "Isključeni", image: UIImage(systemName: "captions.bubble"), state: current == -1 ? .on : .off) { [weak self] _ in
                self?.player.currentVideoSubTitleIndex = -1
                self?.activeExternal = nil
                self?.onSubtitleChosen?(nil)
            }
        ]

        // Zapisi koje VLC trenutno ima (ugrađeni u MKV + već učitani)
        let names = (player.videoSubTitlesNames as? [String]) ?? []
        let indexes = ((player.videoSubTitlesIndexes as? [NSNumber]) ?? []).map { $0.int32Value }
        let tracks: [UIMenuElement] = zip(indexes, names).filter { $0.0 != -1 }.map { idx, name in
            UIAction(title: name, state: idx == current ? .on : .off) { [weak self] _ in
                self?.player.currentVideoSubTitleIndex = idx
            }
        }
        if !tracks.isEmpty {
            items.append(UIMenu(title: "U videu", options: .displayInline, children: tracks))
        }

        // Titlovi iz addona (OpenSubtitles…): preuzimaju se na zahtjev
        if !config.subtitles.isEmpty {
            let external: [UIMenuElement] = config.subtitles.enumerated().map { i, s in
                UIAction(title: s.label, state: activeExternal == i ? .on : .off) { [weak self] _ in
                    self?.loadExternalSubtitle(i)
                    self?.onSubtitleChosen?(s.lang)
                }
            }
            items.append(UIMenu(title: "Iz addona", options: .displayInline, children: external))
        }
        if current >= 0 {
            let ms = subDelayMs
            let label = ms == 0 ? "Pomak titla…" : String(format: "Pomak titla (%@%.1f s)…", ms > 0 ? "+" : "", Double(ms) / 1000)
            items.append(UIMenu(title: "", options: .displayInline, children: [
                UIAction(title: label, image: UIImage(systemName: "timer")) { [weak self] _ in
                    guard let self = self else { return }
                    self.delayShown = true
                    self.delayStack?.isHidden = false
                    self.scheduleHide()
                }
            ]))
        }
        return items
    }

    private func audioMenu() -> [UIMenuElement] {
        let current = player.currentAudioTrackIndex
        let names = (player.audioTrackNames as? [String]) ?? []
        let indexes = ((player.audioTrackIndexes as? [NSNumber]) ?? []).map { $0.int32Value }
        let items: [UIMenuElement] = zip(indexes, names).filter { $0.0 != -1 }.map { idx, name in
            UIAction(title: name, state: idx == current ? .on : .off) { [weak self] _ in
                self?.player.currentAudioTrackIndex = idx
                self?.series.audioName = name
                self?.onSeries?(["audioName": name])
            }
        }
        return items.isEmpty ? [UIAction(title: "Nema drugih zapisa", attributes: .disabled) { _ in }] : items
    }

    /// Preuzmi titl, ispravno ga dekodiraj (UTF-8 ili windows-1250) i dodaj ga u VLC.
    private func loadExternalSubtitle(_ index: Int) {
        let sub = config.subtitles[index]
        activeExternal = index
        URLSession.shared.dataTask(with: sub.url) { [weak self] data, _, _ in
            guard let self = self, let data = data, !data.isEmpty else { return }
            var text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1250) ?? ""
            if text.hasPrefix("\u{FEFF}") { text.removeFirst() }
            if text.isEmpty { return }
            let ext = text.hasPrefix("WEBVTT") ? "vtt" : "srt"
            let file = FileManager.default.temporaryDirectory
                .appendingPathComponent("lotus-\(UUID().uuidString).\(ext)")
            do {
                // UTF-8 s BOM-om, da VLC sigurno prepozna kodiranje (č, ć, ž, š, đ)
                try ("\u{FEFF}" + text).data(using: .utf8)?.write(to: file)
            } catch { return }
            DispatchQueue.main.async {
                self.tempFiles.append(file)
                if self.startedOnce { self.attachSubtitle(file) } else { self.pendingSlave = file }
            }
        }.resume()
    }

    /// Dodaj titl i izričito ga odaberi čim ga VLC učita (enforce sam po sebi nije pouzdan)
    private func attachSubtitle(_ file: URL) {
        let before = Set(((player.videoSubTitlesIndexes as? [NSNumber]) ?? []).map { $0.int32Value })
        _ = player.addPlaybackSlave(file, type: .subtitle, enforce: true)
        slaveTimer?.invalidate()
        var tries = 0
        slaveTimer = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { [weak self] t in
            guard let self = self else { t.invalidate(); return }
            tries += 1
            let now = ((self.player.videoSubTitlesIndexes as? [NSNumber]) ?? []).map { $0.int32Value }
            if let added = now.last(where: { $0 >= 0 && !before.contains($0) }) {
                self.player.currentVideoSubTitleIndex = added
                if self.subDelayMs != 0 { self.player.currentVideoSubTitleDelay = self.subDelayMs * 1000 }
                t.invalidate()
            } else if tries > 30 {
                t.invalidate()
            }
        }
    }

    // MARK: Vrijeme

    private func currentSeconds() -> Double { Double(player.time.intValue) / 1000 }

    private func durationSeconds() -> Double {
        let ms = player.media?.length.intValue ?? 0
        return Double(ms) / 1000
    }

    private func format(_ seconds: Double) -> String {
        let s = max(0, Int(seconds))
        let h = s / 3600, m = (s % 3600) / 60, sec = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
    }

    // MARK: VLCMediaPlayerDelegate

    func mediaPlayerStateChanged(_ aNotification: Notification) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.playButton.configuration?.image = self.symbol(self.player.isPlaying ? "pause.fill" : "play.fill", 40, weight: .semibold)
            switch self.player.state {
            case .opening:
                self.spinner.startAnimating()
            case .buffering:
                if !self.player.isPlaying { self.spinner.startAnimating() }
            case .playing:
                self.hidePauseScreen()
                // dok video ide, zaslon se ne gasi; na pauzi smije (štedi bateriju)
                UIApplication.shared.isIdleTimerDisabled = true
                self.spinner.stopAnimating()
                self.messageLabel.isHidden = true
                self.scheduleHide()
                self.updateNowPlaying()
                if !self.startedOnce {
                    self.startedOnce = true
                    // brzina postavljena prije početka reprodukcije VLC zna zanemariti
                    if self.prefs.speed != 1 && abs(self.player.rate - self.prefs.speed) > 0.01 { self.player.rate = self.prefs.speed }
                    self.showRestartHint()
                    self.restoreSeriesState()
                    if let f = self.pendingSlave { self.pendingSlave = nil; self.attachSubtitle(f) }
                }
            case .paused:
                UIApplication.shared.isIdleTimerDisabled = false
                self.reportProgress()
                self.setControls(visible: true)
                self.hideTimer?.invalidate()
                self.updateNowPlaying()
                self.schedulePauseScreen()
            case .error:
                UIApplication.shared.isIdleTimerDisabled = false
                self.spinner.stopAnimating()
                self.messageLabel.text = "Ovaj izvor se ne može pustiti. Zatvori player i probaj drugi izvor."
                self.messageLabel.isHidden = false
                self.setControls(visible: true)
            case .ended:
                self.spinner.stopAnimating()
                self.episodeEnded()
            default:
                break
            }
        }
    }

    /// Vrati zapamćeni zvučni zapis i pronađi uvod u poglavljima
    private func restoreSeriesState() {
        if let wanted = series.audioName {
            let names = (player.audioTrackNames as? [String]) ?? []
            let indexes = ((player.audioTrackIndexes as? [NSNumber]) ?? []).map { $0.int32Value }
            if let i = names.firstIndex(of: wanted), i < indexes.count {
                player.currentAudioTrackIndex = indexes[i]
            }
        }
        detectIntroChapter()
        detectOutroChapter()
    }

    /// Napredak prema aplikaciji (svakih 10 s, na pauzi i pri zatvaranju)
    private func reportProgress() {
        let d = durationSeconds()
        guard d > 0 else { return }
        lastReport = Date()
        onProgress?(currentSeconds(), d)
        updateNowPlaying()
    }

    func mediaPlayerTimeChanged(_ aNotification: Notification) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.spinner.isAnimating && self.player.isPlaying { self.spinner.stopAnimating() }
            let vs = self.player.videoSize
            if vs != self.lastVideoSize {
                self.lastVideoSize = vs
                self.applyFit(animated: false)
            }
            let t = self.currentSeconds()
            let d = self.durationSeconds()
            self.updateIntro(t)
            self.updateOutro(t, d)
            let subsOn = self.player.currentVideoSubTitleIndex >= 0
            // pomak titla samo kad ga otvoriš iz izbornika Titlovi
            let showDelay = subsOn && self.delayShown
            if self.delayStack?.isHidden == showDelay { self.delayStack?.isHidden = !showDelay }
            // vrijeme i traka samo dok se kontrole vide (inače nepotrebno crtanje)
            if !self.isScrubbing && self.overlay.alpha > 0.01 {
                self.timeLabel.text = self.format(t)
                self.remainingLabel.text = d > 0 ? "-" + self.format(d - t) : "--:--"
                self.slider.value = self.player.position
            }
            if Date().timeIntervalSince(self.lastReport) > 10, d > 0 {
                self.reportProgress()
            }
        }
    }
}

/// Popis epizoda sezone unutar playera (list s dna zaslona)
final class EpisodeListController: UITableViewController {
    var onPick: ((VlcEpisode) -> Void)?
    var onDismiss: (() -> Void)?
    private let episodes: [VlcEpisode]
    private let current: String?
    private var images: [Int: UIImage] = [:]
    private var loading: Set<Int> = []

    init(episodes: [VlcEpisode], current: String?) {
        self.episodes = episodes
        self.current = current
        super.init(style: .insetGrouped)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Epizode"
        tableView.register(UITableViewCell.self, forCellReuseIdentifier: "ep")
        tableView.rowHeight = UITableView.automaticDimension
        navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .close, primaryAction: UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onDismiss?() }
        })
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if let i = episodes.firstIndex(where: { $0.id == current }) {
            tableView.scrollToRow(at: IndexPath(row: i, section: 0), at: .middle, animated: false)
        }
    }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { episodes.count }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "ep", for: indexPath)
        let e = episodes[indexPath.row]
        let isCurrent = e.id == current
        var c = UIListContentConfiguration.subtitleCell()
        c.text = e.title
        c.textProperties.font = .systemFont(ofSize: 16, weight: .semibold)
        c.textProperties.numberOfLines = 2
        c.textProperties.color = isCurrent ? UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1) : .label
        c.secondaryText = isCurrent ? "\(e.label) · sada gledaš" : e.watched ? "\(e.label) · pogledano" : e.label
        c.secondaryTextProperties.color = .secondaryLabel
        c.textToSecondaryTextVerticalPadding = 3
        c.image = images[indexPath.row] ?? placeholder
        c.imageProperties.maximumSize = CGSize(width: 120, height: 68)
        c.imageProperties.reservedLayoutSize = CGSize(width: 120, height: 68)
        c.imageProperties.cornerRadius = 8
        c.imageToTextPadding = 14
        cell.contentConfiguration = c
        cell.accessoryType = e.watched && !isCurrent ? .checkmark : .none
        cell.tintColor = UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1)
        load(indexPath.row)
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        let e = episodes[indexPath.row]
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        dismiss(animated: true) { [weak self] in
            self?.onPick?(e)
            self?.onDismiss?()
        }
    }

    private lazy var placeholder: UIImage = UIGraphicsImageRenderer(size: CGSize(width: 120, height: 68)).image { ctx in
        UIColor(white: 0.18, alpha: 1).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: 120, height: 68))
    }

    private func load(_ row: Int) {
        guard images[row] == nil, !loading.contains(row), let url = episodes[row].still else { return }
        loading.insert(row)
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data, let img = UIImage(data: data) else { return }
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.images[row] = img
                self.tableView.reloadRows(at: [IndexPath(row: row, section: 0)], with: .none)
            }
        }.resume()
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
