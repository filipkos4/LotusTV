import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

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

    private let config: VlcPlayerConfig
    private var prefs: VlcPrefs
    private let player: VLCMediaPlayer

    // MARK: Pogledi
    private let videoView = UIView()
    private let gestureView = UIView()
    private let overlay = PassthroughView()
    private let topGradient = CAGradientLayer()
    private let bottomGradient = CAGradientLayer()
    private let closeButton = UIButton(type: .system)
    private let titleLabel = UILabel()
    private let subtitleLabel = UILabel()
    private let lockButton = UIButton(type: .system)
    private let pipButton = UIButton(type: .system)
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
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let w = view.bounds.width, h = view.bounds.height
        topGradient.frame = CGRect(x: 0, y: 0, width: w, height: 150)
        bottomGradient.frame = CGRect(x: 0, y: h - 200, width: w, height: 200)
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

    private static let blur = UIBlurEffect(style: .systemUltraThinMaterialDark)

    private func symbol(_ name: String, _ size: CGFloat, weight: UIImage.SymbolWeight = .bold) -> UIImage? {
        UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
            ?? UIImage(systemName: "questionmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: weight))
    }

    /// Okrugli gumb s mutnom (blur) pozadinom
    private func circle(_ button: UIButton, _ name: String, size: CGFloat, diameter: CGFloat) {
        var c = UIButton.Configuration.plain()
        c.image = symbol(name, size)
        c.baseForegroundColor = .white
        var bg = UIBackgroundConfiguration.clear()
        bg.visualEffect = Self.blur
        bg.cornerRadius = diameter / 2
        c.background = bg
        button.configuration = c
        button.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            button.widthAnchor.constraint(equalToConstant: diameter),
            button.heightAnchor.constraint(equalToConstant: diameter)
        ])
    }

    /// Gumb u obliku kapsule s ikonom i tekstom
    private func pill(_ button: UIButton, _ title: String, symbol name: String?, filled: Bool = false) {
        var c = UIButton.Configuration.plain()
        c.title = title
        c.baseForegroundColor = filled ? .black : .white
        if let name = name {
            c.image = symbol(name, 13, weight: .semibold)
            c.imagePadding = 7
        }
        c.contentInsets = NSDirectionalEdgeInsets(top: 9, leading: 15, bottom: 9, trailing: 15)
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
            var outgoing = incoming
            outgoing.font = UIFont.systemFont(ofSize: 14, weight: .bold)
            return outgoing
        }
        var bg = UIBackgroundConfiguration.clear()
        if filled { bg.backgroundColor = .white } else { bg.visualEffect = Self.blur }
        bg.cornerRadius = 19
        c.background = bg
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
        topGradient.colors = [UIColor.black.withAlphaComponent(0.8).cgColor, UIColor.clear.cgColor]
        bottomGradient.colors = [UIColor.clear.cgColor, UIColor.black.withAlphaComponent(0.9).cgColor]
        overlay.layer.addSublayer(topGradient)
        overlay.layer.addSublayer(bottomGradient)

        // --- Gornja traka: zatvori, naslov | zaključaj, prikaz, brzina
        circle(closeButton, "chevron.down", size: 17, diameter: 42)
        closeButton.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        titleLabel.text = config.title
        titleLabel.font = .systemFont(ofSize: 18, weight: .heavy)
        titleLabel.textColor = .white
        subtitleLabel.text = config.subtitle
        subtitleLabel.font = .systemFont(ofSize: 13, weight: .semibold)
        subtitleLabel.textColor = UIColor.white.withAlphaComponent(0.7)
        let titles = stack([titleLabel, subtitleLabel], axis: .vertical, spacing: 1)
        titles.alignment = .leading

        circle(lockButton, "lock.open.fill", size: 15, diameter: 42)
        lockButton.addTarget(self, action: #selector(lockTapped), for: .touchUpInside)
        circle(fitButton, prefs.fill ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", size: 15, diameter: 42)
        fitButton.addTarget(self, action: #selector(fitTapped), for: .touchUpInside)
        pill(speedButton, speedTitle(), symbol: "speedometer")
        speedButton.showsMenuAsPrimaryAction = true
        speedButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.speedMenu() ?? [])
        }])

        let spacer = UIView()
        spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        circle(moreButton, "ellipsis", size: 15, diameter: 42)
        moreButton.showsMenuAsPrimaryAction = true
        moreButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.moreMenu() ?? [])
        }])
        circle(pipButton, "pip.enter", size: 15, diameter: 42)
        pipButton.addTarget(self, action: #selector(pipTapped), for: .touchUpInside)
        pipButton.isHidden = !(config.systemCompatible && AVPictureInPictureController.isPictureInPictureSupported())
        let top = stack([closeButton, titles, spacer, speedButton, pipButton, fitButton, lockButton, moreButton], spacing: 12)
        top.setCustomSpacing(14, after: closeButton)
        overlay.addSubview(top)

        // --- Sredina: natrag, play/pauza, naprijed
        let step = prefs.seekStep
        circle(backButton, "gobackward.\(step)", size: 24, diameter: 62)
        circle(playButton, "pause.fill", size: 34, diameter: 84)
        circle(forwardButton, "goforward.\(step)", size: 24, diameter: 62)
        backButton.addTarget(self, action: #selector(backTapped), for: .touchUpInside)
        playButton.addTarget(self, action: #selector(playTapped), for: .touchUpInside)
        forwardButton.addTarget(self, action: #selector(forwardTapped), for: .touchUpInside)
        let center = stack([backButton, playButton, forwardButton], spacing: 48)
        overlay.addSubview(center)

        // --- Vrijeme
        for l in [timeLabel, remainingLabel] {
            l.font = .monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
            l.textColor = .white
            l.text = "0:00"
        }
        remainingLabel.textAlignment = .right
        slider.minimumTrackTintColor = .white
        slider.maximumTrackTintColor = UIColor.white.withAlphaComponent(0.25)
        slider.setThumbImage(thumbImage(14), for: .normal)
        slider.setThumbImage(thumbImage(22), for: .highlighted)
        slider.addTarget(self, action: #selector(sliderChanged), for: .valueChanged)
        slider.addTarget(self, action: #selector(sliderReleased), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        let timeRow = stack([timeLabel, slider, remainingLabel], spacing: 12)

        // --- Donji gumbi
        pill(subsButton, "Titlovi", symbol: "captions.bubble.fill")
        subsButton.showsMenuAsPrimaryAction = true
        subsButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.subtitleMenu() ?? [])
        }])
        pill(audioButton, "Zvuk", symbol: "waveform")
        audioButton.showsMenuAsPrimaryAction = true
        audioButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.audioMenu() ?? [])
        }])
        circle(delayMinusButton, "minus", size: 12, diameter: 34)
        circle(delayPlusButton, "plus", size: 12, diameter: 34)
        delayMinusButton.addTarget(self, action: #selector(delayMinus), for: .touchUpInside)
        delayPlusButton.addTarget(self, action: #selector(delayPlus), for: .touchUpInside)
        delayLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .semibold)
        delayLabel.textColor = .white
        delayLabel.text = "Titl 0.0 s"
        let delay = stack([delayMinusButton, delayLabel, delayPlusButton], spacing: 6)

        var buttons: [UIView] = [subsButton, audioButton, delay, UIView()]
        let buttonRow = stack(buttons, spacing: 10)
        let bottom = stack([timeRow, buttonRow], axis: .vertical, spacing: 12)
        bottom.alignment = .fill
        overlay.addSubview(bottom)

        // --- Pokazatelji
        spinner.color = .white
        spinner.hidesWhenStopped = true
        spinner.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(spinner)

        messageLabel.textColor = .white
        messageLabel.font = .systemFont(ofSize: 15, weight: .semibold)
        messageLabel.numberOfLines = 0
        messageLabel.textAlignment = .center
        messageLabel.isHidden = true
        messageLabel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(messageLabel)

        seekHud.font = .systemFont(ofSize: 20, weight: .heavy)
        seekHud.textColor = .white
        seekHud.textAlignment = .center
        seekHud.backgroundColor = UIColor.black.withAlphaComponent(0.45)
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
            seekHud.widthAnchor.constraint(equalToConstant: 120),
            seekHud.heightAnchor.constraint(equalToConstant: 72),

            skipIntroButton.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -22),
            skipIntroButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -110),
            nextButton.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -22),
            nextButton.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -110),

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
    }

    private var seekHudX: NSLayoutConstraint?

    private func buildCountdown() {
        countdownView.backgroundColor = UIColor.black.withAlphaComponent(0.78)
        countdownView.isHidden = true
        countdownView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(countdownView)

        let small = UILabel()
        small.text = "SLJEDEĆA EPIZODA"
        small.font = .systemFont(ofSize: 13, weight: .bold)
        small.textColor = UIColor.white.withAlphaComponent(0.6)
        let big = UILabel()
        big.text = config.nextLabel
        big.font = .systemFont(ofSize: 30, weight: .black)
        big.textColor = .white
        countdownLabel.font = .monospacedDigitSystemFont(ofSize: 44, weight: .black)
        countdownLabel.textColor = .white
        let play = UIButton(type: .system)
        pill(play, "Pusti sada", symbol: "play.fill", filled: true)
        play.addTarget(self, action: #selector(nextTapped), for: .touchUpInside)
        let cancel = UIButton(type: .system)
        pill(cancel, "Odustani", symbol: nil)
        cancel.addTarget(self, action: #selector(cancelCountdown), for: .touchUpInside)
        let row = stack([play, cancel], spacing: 12)
        let col = stack([small, big, countdownLabel, row], axis: .vertical, spacing: 10)
        col.setCustomSpacing(22, after: countdownLabel)
        countdownView.addSubview(col)
        NSLayoutConstraint.activate([
            col.centerXAnchor.constraint(equalTo: countdownView.centerXAnchor),
            col.centerYAnchor.constraint(equalTo: countdownView.centerYAnchor)
        ])
    }

    private func thumbImage(_ d: CGFloat) -> UIImage {
        let size = CGSize(width: d, height: d)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            UIColor.white.setFill()
            ctx.cgContext.fillEllipse(in: CGRect(origin: .zero, size: size))
        }
    }

    // MARK: Kontrole

    @objc private func handleSingleTap() {
        if locked {
            showUnlock()
            return
        }
        setControls(visible: overlay.alpha < 0.5)
    }

    private func setControls(visible: Bool) {
        UIView.animate(withDuration: 0.25) { self.overlay.alpha = visible ? 1 : 0 }
        if visible { scheduleHide() } else { hideTimer?.invalidate() }
    }

    private func scheduleHide() {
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
        seekHud.text = seconds < 0 ? "« \(-seconds) s" : "\(seconds) s »"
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
        fitButton.configuration?.image = symbol(prefs.fill ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", 15)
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
        timeLabel.text = format(Double(slider.value) * total)
        remainingLabel.text = "-" + format(total - Double(slider.value) * total)
        hideTimer?.invalidate()
    }

    @objc private func sliderReleased() {
        player.position = slider.value
        isScrubbing = false
        scheduleHide()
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
        seekHud.text = text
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
        guard config.nextLabel != nil, d > 60, countdownView.isHidden else { nextButton.isHidden = true; return }
        let show = t >= outroStart(d)
        if show == nextButton.isHidden {
            nextButton.isHidden = !show
            if show { haptic.impactOccurred() }
        }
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
        if prefs.autoplayNext {
            countdownLeft = prefs.nextCountdown
            countdownLabel.text = "\(countdownLeft)"
            countdownLabel.isHidden = false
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
            countdownLabel.isHidden = true
        }
    }

    @objc private func cancelCountdown() {
        countdownTimer?.invalidate()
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
            self.playButton.configuration?.image = self.symbol(self.player.isPlaying ? "pause.fill" : "play.fill", 34)
            switch self.player.state {
            case .opening:
                self.spinner.startAnimating()
            case .buffering:
                if !self.player.isPlaying { self.spinner.startAnimating() }
            case .playing:
                self.spinner.stopAnimating()
                self.messageLabel.isHidden = true
                self.scheduleHide()
                self.updateNowPlaying()
                if !self.startedOnce {
                    self.startedOnce = true
                    self.restoreSeriesState()
                    if let f = self.pendingSlave { self.pendingSlave = nil; self.attachSubtitle(f) }
                }
            case .paused:
                self.setControls(visible: true)
                self.hideTimer?.invalidate()
                self.updateNowPlaying()
            case .error:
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
            if !self.isScrubbing {
                self.timeLabel.text = self.format(t)
                self.remainingLabel.text = d > 0 ? "-" + self.format(d - t) : "--:--"
                self.slider.value = self.player.position
            }
            if Date().timeIntervalSince(self.lastReport) > 5, d > 0 {
                self.lastReport = Date()
                self.onProgress?(t, d)
                self.updateNowPlaying()
            }
        }
    }
}
