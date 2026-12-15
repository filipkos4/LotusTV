import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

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

    let config: VlcPlayerConfig
    var prefs: VlcPrefs
    let player: VLCMediaPlayer

    // MARK: Pogledi
    let videoView = UIView()
    let gestureView = UIView()
    let overlay = PassthroughView()
    let topGradient = CAGradientLayer()
    /// lagano zatamnjenje cijele slike dok se vide kontrole (svijetle scene)
    let dimLayer = CALayer()
    let bottomGradient = CAGradientLayer()
    let closeButton = UIButton(type: .system)
    let titleLabel = UILabel()
    let subtitleLabel = UILabel()
    let lockButton = UIButton(type: .system)
    let pipButton = UIButton(type: .system)
    let episodesButton = UIButton(type: .system)
    let restartButton = UIButton(type: .system)
    let creditsButton = UIButton(type: .system)
    let scrubBubble = UILabel()
    var delayStack: UIStackView?
    var delayShown = false
    var outroTimer: Timer?
    var outroLeft = 0
    var outroCancelled = false
    var panMode = 0 // 1 premotavanje, 2 svjetlina, 3 glasnoća
    var panStart: Double = 0
    var panTarget: Double?
    var remoteTargets: [(MPRemoteCommand, Any)] = []
    var artworkItem: MPMediaItemArtwork?
    var lifecycleObservers: [NSObjectProtocol] = []
    var savedVideoTrack: Int32?
    let fitButton = UIButton(type: .system)
    let speedButton = UIButton(type: .system)
    let playButton = UIButton(type: .system)
    let backButton = UIButton(type: .system)
    let forwardButton = UIButton(type: .system)
    let slider = UISlider()
    let timeLabel = UILabel()
    let remainingLabel = UILabel()
    let subsButton = UIButton(type: .system)
    let audioButton = UIButton(type: .system)
    let delayMinusButton = UIButton(type: .system)
    let delayPlusButton = UIButton(type: .system)
    let delayLabel = UILabel()
    let nextButton = UIButton(type: .system)
    let spinner = UIActivityIndicatorView(style: .large)
    let messageLabel = UILabel()
    let seekHud = UILabel()
    let unlockButton = UIButton(type: .system)
    let countdownView = UIView()
    let countdownLabel = UILabel()
    let skipIntroButton = UIButton(type: .system)
    let moreButton = UIButton(type: .system)
    let haptic = UIImpactFeedbackGenerator(style: .light)

    // MARK: Stanje
    var hideTimer: Timer?
    var unlockTimer: Timer?
    var countdownTimer: Timer?
    var countdownLeft = 0
    var lastReport = Date.distantPast
    var isScrubbing = false
    var finished = false
    var locked = false
    var subDelayMs = 0
    var tempFiles: [URL] = []
    var activeExternal: Int?
    /// titl preuzet prije nego je video krenuo: dodaje se tek kad krene reprodukcija
    var pendingSlave: URL?
    var outroChapterAt: Double?
    var slaveTimer: Timer?
    var lastVideoSize = CGSize.zero
    var series: VlcSeries
    var introSkipped = false
    var startedOnce = false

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
    var isPad: Bool { traitCollection.userInterfaceIdiom == .pad }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { isPad ? .all : .allButUpsideDown }

    // stanje ekrana na pauzi i odbrojavanja (VlcPlayer+Pause.swift)
    let pauseView = UIView()
    var pauseTimer: Timer?
    var castImageViews: [(UIImageView, URL)] = []
    var castLoaded = false
    /// ekran je prikazan (ili se upravo pojavljuje); isHidden kasni zbog animacije
    var pauseShown = false

    let countdownImage = UIImageView()
    let countdownRing = CAShapeLayer()
    let ringView = UIView()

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

    func requestOrientation(_ mask: UIInterfaceOrientationMask) {
        guard !isPad else { return }
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in }
        }
    }

    // MARK: Gradivni blokovi

    /// boje i font kao u ostatku aplikacije (tinta, bjelokost, zlato; naslovi u serifu)
    enum Pal {
        static let ink = UIColor(red: 12 / 255, green: 10 / 255, blue: 9 / 255, alpha: 1)
        static let ivory = UIColor(red: 243 / 255, green: 236 / 255, blue: 224 / 255, alpha: 1)
        static let gold = UIColor(red: 214 / 255, green: 169 / 255, blue: 92 / 255, alpha: 1)
        static func serif(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
            let base = UIFont.systemFont(ofSize: size, weight: weight)
            guard let d = base.fontDescriptor.withDesign(.serif) else { return base }
            return UIFont(descriptor: d, size: size)
        }
    }

    static let blur = UIBlurEffect(style: .systemUltraThinMaterialDark)

    func symbol(_ name: String, _ size: CGFloat, weight: UIImage.SymbolWeight = .bold) -> UIImage? {
        UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
            ?? UIImage(systemName: "questionmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
    }

    /// Osnova gumba: pravo Liquid Glass staklo na iOS-u 26, inače mutna (blur) pozadina
    func baseConfig(filled: Bool, radius: CGFloat) -> UIButton.Configuration {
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
    func circle(_ button: UIButton, _ name: String, size: CGFloat, diameter: CGFloat) {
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
    func bare(_ button: UIButton, _ name: String, size: CGFloat, diameter: CGFloat) {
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
    func textButton(_ button: UIButton, _ title: String, symbol name: String) {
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
    func pill(_ button: UIButton, _ title: String, symbol name: String?, filled: Bool = false) {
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

    func stack(_ views: [UIView], axis: NSLayoutConstraint.Axis = .horizontal, spacing: CGFloat) -> PassthroughStack {
        let s = PassthroughStack(arrangedSubviews: views)
        s.axis = axis
        s.spacing = spacing
        s.alignment = .center
        s.translatesAutoresizingMaskIntoConstraints = false
        return s
    }

    // MARK: Sučelje

    func buildUI() {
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

    var seekHudX: NSLayoutConstraint?

    // MARK: Kontrole

    @objc func handleSingleTap() {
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

    func setControls(visible: Bool) {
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

    func scheduleHide() {
        // svaka radnja na pauzi odgađa ekran s opisom epizode
        if !player.isPlaying && startedOnce { schedulePauseScreen() }
        hideTimer?.invalidate()
        hideTimer = Timer.scheduledTimer(withTimeInterval: 4, repeats: false) { [weak self] _ in
            guard let self = self, self.player.isPlaying, !self.isScrubbing else { return }
            self.setControls(visible: false)
        }
    }

    @objc func lockTapped() {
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

    func showUnlock() {
        UIView.animate(withDuration: 0.2) { self.unlockButton.alpha = 1 }
        unlockTimer?.invalidate()
        unlockTimer = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: false) { [weak self] _ in
            UIView.animate(withDuration: 0.3) { self?.unlockButton.alpha = 0 }
        }
    }

    @objc func handleDoubleTap(_ g: UITapGestureRecognizer) {
        if locked { return }
        hidePauseScreen()
        let left = g.location(in: view).x < view.bounds.width / 2
        seek(left ? -prefs.seekStep : prefs.seekStep)
    }

    @objc func handlePinch(_ g: UIPinchGestureRecognizer) {
        guard g.state == .ended, !locked else { return }
        let wantFill = g.scale > 1
        if wantFill != prefs.fill { fitTapped() }
    }

    func seek(_ seconds: Int) {
        haptic.impactOccurred()
        if seconds < 0 { player.jumpBackward(Int32(-seconds)) } else { player.jumpForward(Int32(seconds)) }
        seekHud.text = seconds < 0 ? "   « \(-seconds) s   " : "   \(seconds) s »   "
        seekHudX?.constant = (seconds < 0 ? -1 : 1) * view.bounds.width / 4
        view.layoutIfNeeded()
        seekHud.alpha = 1
        UIView.animate(withDuration: 0.35, delay: 0.5, options: []) { self.seekHud.alpha = 0 }
        if overlay.alpha > 0.5 { scheduleHide() }
    }

    @objc func playTapped() {
        haptic.impactOccurred()
        if player.isPlaying { player.pause() } else { player.play() }
        scheduleHide()
    }

    @objc func backTapped() { seek(-prefs.seekStep) }
    @objc func forwardTapped() { seek(prefs.seekStep) }

    @objc func fitTapped() {
        prefs.fill.toggle()
        fitButton.configuration?.image = symbol(prefs.fill ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", 17, weight: .semibold)
        applyFit(animated: true)
        scheduleHide()
    }

    /// "Popuni": povećaj video tako da nema crnih rubova (VLC sam crta u omjeru slike)
    func applyFit(animated: Bool) {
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

    func speedTitle() -> String {
        let s = prefs.speed
        return s == Float(Int(s)) ? "\(Int(s))×" : "\(s)×"
    }

    func speedMenu() -> [UIMenuElement] {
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

    @objc func sliderChanged() {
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

    @objc func sliderReleased() {
        player.position = slider.value
        isScrubbing = false
        UIView.transition(with: slider, duration: 0.2, options: .transitionCrossDissolve) { self.setTrack(thick: false) }
        UIView.animate(withDuration: 0.2) { self.scrubBubble.alpha = 0 }
        scheduleHide()
    }

    // MARK: Popis epizoda

    @objc func episodesTapped() {
        haptic.impactOccurred()
        hideTimer?.invalidate()
        let list = EpisodeListController(episodes: config.episodes, current: config.currentEpisode, artwork: config.artwork)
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

    @objc func restartTapped() {
        haptic.impactOccurred()
        jump(to: 0)
        introSkipped = false
        UIView.animate(withDuration: 0.25) { self.restartButton.alpha = 0 }
    }

    func showRestartHint() {
        guard config.startTime > 5 else { return }
        UIView.animate(withDuration: 0.3) { self.restartButton.alpha = 1 }
        Timer.scheduledTimer(withTimeInterval: 7, repeats: false) { [weak self] _ in
            UIView.animate(withDuration: 0.4) { self?.restartButton.alpha = 0 }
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

    // MARK: Vrijeme

    func currentSeconds() -> Double { Double(player.time.intValue) / 1000 }

    func durationSeconds() -> Double {
        let ms = player.media?.length.intValue ?? 0
        return Double(ms) / 1000
    }

    func format(_ seconds: Double) -> String {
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
    func restoreSeriesState() {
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
    func reportProgress() {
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

