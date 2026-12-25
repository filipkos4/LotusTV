// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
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
    /// mjesto u config.subtitles (nil = isključeni)
    var onSubtitleChosen: ((Int?) -> Void)?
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
    let trackBack = UIView()
    var trackBackHeight: NSLayoutConstraint?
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
    /// reprodukcija teče (vidi playing())
    var running = false
    /// kad se vrijeme zadnji put pomaknulo (vidi checkStall())
    var lastTick = Date()
    var lastTickTime = -1.0
    var stallTimer: Timer?
    /// veza s izvorom prekinuta prije kraja: mjesto s kojeg se nastavlja (vidi connectionLost())
    var lostAt: Double?
    var lastReconnectAt = -1.0
    var reconnectTimer: Timer?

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
        stallTimer?.invalidate()
        reconnectTimer?.invalidate()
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

        openMedia(at: config.startTime)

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

    func openMedia(at start: Double) {
        let media = VLCMedia(url: config.url)
        media.addOption(":network-caching=\(prefs.networkCache)")
        // Unaprijed učitano s mreže (KiB). VLC-ovih 16 MB je kod 4K-a samo nekoliko sekundi: kad mreža
        // zastane duže od toga, slika se smrzne, a VLC odbaci učitano i preskoči naprijed.
        media.addOption(":prefetch-buffer-size=\(96 * 1024)")
        if !prefs.audioLang.isEmpty {
            media.addOption(":audio-language=\(prefs.audioLang)")
        }
        if !prefs.subLang.isEmpty {
            // ugrađeni titlovi (MKV) na željenom jeziku biraju se sami
            media.addOption(":sub-language=\(prefs.subLang)")
        }
        if start > 5 {
            media.addOption(":start-time=\(Int(start))")
        }
        player.media = media
        player.play()
        if prefs.speed != 1 { player.rate = prefs.speed }
    }

    /// VLC i prekid veze javi kao kraj epizode. Bez ove provjere epizoda bi se označila
    /// kao pogledana i krenula bi sljedeća.
    var endedEarly: Bool {
        let d = durationSeconds()
        return d > 0 && lastTickTime < min(d - 60, d * 0.95)
    }

    /// Jednom pokušaj sam nastaviti s istog mjesta; ako opet pukne, ponudi ručni pokušaj
    func connectionLost() {
        let at = max(0, lostAt ?? (lastTickTime >= 0 ? lastTickTime : config.startTime))
        lostAt = at
        running = false
        if lastReconnectAt < 0 || abs(at - lastReconnectAt) > 30 {
            lastReconnectAt = at
            spinner.startAnimating()
            reconnectTimer?.invalidate()
            reconnectTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in self?.reconnect() }
            return
        }
        UIApplication.shared.isIdleTimerDisabled = false
        spinner.stopAnimating()
        messageLabel.text = "Veza s izvorom se prekinula. Dodirni ▶ za novi pokušaj ili zatvori player i odaberi drugi izvor."
        messageLabel.isHidden = false
        setControls(visible: true)
        timeLabel.text = format(at)
        hideTimer?.invalidate()
    }

    func reconnect() {
        guard !finished, let at = lostAt else { return }
        reconnectTimer?.invalidate()
        messageLabel.isHidden = true
        spinner.startAnimating()
        // titl, zvuk i brzina vraćaju se kad slika krene (vidi playing())
        startedOnce = false
        if activeExternal != nil { pendingSlave = tempFiles.last }
        openMedia(at: at)
    }

    /// Nastavi reprodukciju; nakon prekida veze otvori izvor iznova
    func resumePlayback() {
        if lostAt != nil { reconnect() } else { player.play() }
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

    var seekHudX: NSLayoutConstraint?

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
        // odmah nakon greške stigne .stopped, pa se stanje mora pročitati prije prelaska na glavnu nit
        let state = player.state
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.playButton.configuration?.image = self.symbol(self.player.isPlaying ? "pause.fill" : "play.fill", 40, weight: .semibold)
            switch state {
            case .opening:
                self.spinner.startAnimating()
            case .buffering:
                if !self.player.isPlaying { self.spinner.startAnimating() }
            case .playing:
                self.playing()
            case .paused:
                self.running = false
                UIApplication.shared.isIdleTimerDisabled = false
                self.reportProgress()
                self.setControls(visible: true)
                self.hideTimer?.invalidate()
                self.updateNowPlaying()
                self.schedulePauseScreen()
            case .error where self.lostAt != nil || self.startedOnce:
                self.connectionLost()
            case .error:
                UIApplication.shared.isIdleTimerDisabled = false
                self.spinner.stopAnimating()
                self.messageLabel.text = "Ovaj izvor se ne može pustiti. Zatvori player i probaj drugi izvor."
                self.messageLabel.isHidden = false
                self.setControls(visible: true)
            case .ended where self.lostAt != nil || self.endedEarly:
                self.connectionLost()
            case .ended:
                self.spinner.stopAnimating()
                self.episodeEnded()
            default:
                break
            }
        }
    }

    /// Reprodukcija je krenula ili se nastavila. VLC stanje .playing ne javi uvijek (umjesto njega
    /// stigne .buffering ili .esAdded), pa se poziva i čim vrijeme počne teći.
    func playing() {
        guard !running else { return }
        running = true
        lastTick = Date()
        hidePauseScreen()
        // dok video ide, zaslon se ne gasi; na pauzi smije (štedi bateriju)
        UIApplication.shared.isIdleTimerDisabled = true
        spinner.stopAnimating()
        messageLabel.isHidden = true
        scheduleHide()
        updateNowPlaying()
        guard !startedOnce else { return }
        startedOnce = true
        stallTimer?.invalidate()
        stallTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.checkStall() }
        // brzina postavljena prije početka reprodukcije VLC zna zanemariti
        if prefs.speed != 1 && abs(player.rate - prefs.speed) > 0.01 { player.rate = prefs.speed }
        showRestartHint()
        restoreSeriesState()
        if let f = pendingSlave { pendingSlave = nil; attachSubtitle(f) }
    }

    /// Vrijeme stane čim podaci prestanu stizati, a slika tek kad se potroši međuspremnik:
    /// tada pokaži kotačić, da se vidi da se čeka mreža.
    func checkStall() {
        guard running, !finished, !spinner.isAnimating else { return }
        if Date().timeIntervalSince(lastTick) > Double(prefs.networkCache) / 1000 + 0.5 { spinner.startAnimating() }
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
            let now = self.currentSeconds()
            if self.player.isPlaying && now != self.lastTickTime {
                self.lastTick = Date()
                self.lastTickTime = now
                self.lostAt = nil
                self.playing()
                if self.spinner.isAnimating { self.spinner.stopAnimating() }
            }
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
#endif
