import UIKit
import VLCKitSPM

struct VlcSubtitle {
    let url: URL
    let lang: String
    let label: String
}

struct VlcPlayerConfig {
    let url: URL
    let title: String
    let subtitle: String
    let startTime: Double
    let subtitles: [VlcSubtitle]
    let selectedSubtitle: Int?
    let nextLabel: String?
}

/// Nativni player na VLCKitu: MKV, HEVC, DTS/AC3, ugrađeni titlovi i više zvučnih zapisa.
final class VlcPlayerViewController: UIViewController, VLCMediaPlayerDelegate {

    // MARK: Povratni pozivi prema pluginu
    var onProgress: ((Double, Double) -> Void)?
    var onClose: ((Double, Double, Bool) -> Void)?
    var onNext: (() -> Void)?
    var onSubtitleChosen: ((String?) -> Void)?

    private let config: VlcPlayerConfig
    private let player = VLCMediaPlayer()

    // MARK: Pogledi
    private let videoView = UIView()
    private let overlay = UIView()
    private let topGradient = CAGradientLayer()
    private let bottomGradient = CAGradientLayer()
    private let closeButton = UIButton(type: .system)
    private let titleLabel = UILabel()
    private let subtitleLabel = UILabel()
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

    // MARK: Stanje
    private var hideTimer: Timer?
    private var lastReport = Date.distantPast
    private var isScrubbing = false
    private var finished = false
    private var subDelayMs = 0
    private var tempFiles: [URL] = []
    private var activeExternal: Int?

    init(config: VlcPlayerConfig) {
        self.config = config
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    deinit {
        hideTimer?.invalidate()
        for f in tempFiles { try? FileManager.default.removeItem(at: f) }
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .allButUpsideDown }

    // MARK: Životni ciklus

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        buildUI()

        player.delegate = self
        player.drawable = videoView

        let media = VLCMedia(url: config.url)
        media.addOption(":network-caching=3000")
        if config.startTime > 5 {
            media.addOption(":start-time=\(Int(config.startTime))")
        }
        player.media = media
        player.play()

        if let i = config.selectedSubtitle, i >= 0, i < config.subtitles.count {
            loadExternalSubtitle(i)
        }
        spinner.startAnimating()
        scheduleHide()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
        requestOrientation(.landscape)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let h = view.bounds.height
        topGradient.frame = CGRect(x: 0, y: 0, width: view.bounds.width, height: 140)
        bottomGradient.frame = CGRect(x: 0, y: h - 190, width: view.bounds.width, height: 190)
    }

    private func requestOrientation(_ mask: UIInterfaceOrientationMask) {
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in }
        }
    }

    // MARK: Sučelje

    private func symbolButton(_ button: UIButton, _ name: String, size: CGFloat) {
        let cfg = UIImage.SymbolConfiguration(pointSize: size, weight: .semibold)
        button.setImage(UIImage(systemName: name, withConfiguration: cfg), for: .normal)
        button.tintColor = .white
        button.translatesAutoresizingMaskIntoConstraints = false
    }

    private func pill(_ button: UIButton, _ title: String, symbol: String?) {
        var c = UIButton.Configuration.filled()
        c.baseBackgroundColor = UIColor.white.withAlphaComponent(0.15)
        c.baseForegroundColor = .white
        c.cornerStyle = .capsule
        c.title = title
        c.contentInsets = NSDirectionalEdgeInsets(top: 8, leading: 14, bottom: 8, trailing: 14)
        if let symbol = symbol {
            c.image = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold))
            c.imagePadding = 6
        }
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
            var outgoing = incoming
            outgoing.font = UIFont.systemFont(ofSize: 14, weight: .semibold)
            return outgoing
        }
        button.configuration = c
        button.translatesAutoresizingMaskIntoConstraints = false
    }

    private func buildUI() {
        videoView.backgroundColor = .black
        videoView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(videoView)

        overlay.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(overlay)

        topGradient.colors = [UIColor.black.withAlphaComponent(0.75).cgColor, UIColor.clear.cgColor]
        bottomGradient.colors = [UIColor.clear.cgColor, UIColor.black.withAlphaComponent(0.85).cgColor]
        overlay.layer.addSublayer(topGradient)
        overlay.layer.addSublayer(bottomGradient)

        // Gornja traka
        symbolButton(closeButton, "xmark", size: 20)
        closeButton.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        titleLabel.text = config.title
        titleLabel.font = .systemFont(ofSize: 17, weight: .bold)
        titleLabel.textColor = .white
        subtitleLabel.text = config.subtitle
        subtitleLabel.font = .systemFont(ofSize: 13, weight: .medium)
        subtitleLabel.textColor = UIColor.white.withAlphaComponent(0.7)
        let titles = UIStackView(arrangedSubviews: [titleLabel, subtitleLabel])
        titles.axis = .vertical
        titles.spacing = 2
        let top = UIStackView(arrangedSubviews: [closeButton, titles])
        top.spacing = 16
        top.alignment = .center
        top.translatesAutoresizingMaskIntoConstraints = false
        overlay.addSubview(top)

        // Sredina: -10, play/pauza, +10
        symbolButton(backButton, "gobackward.10", size: 30)
        symbolButton(playButton, "pause.fill", size: 46)
        symbolButton(forwardButton, "goforward.10", size: 30)
        backButton.addTarget(self, action: #selector(backTapped), for: .touchUpInside)
        playButton.addTarget(self, action: #selector(playTapped), for: .touchUpInside)
        forwardButton.addTarget(self, action: #selector(forwardTapped), for: .touchUpInside)
        let center = UIStackView(arrangedSubviews: [backButton, playButton, forwardButton])
        center.spacing = 56
        center.alignment = .center
        center.translatesAutoresizingMaskIntoConstraints = false
        overlay.addSubview(center)

        // Traka vremena
        for l in [timeLabel, remainingLabel] {
            l.font = .monospacedDigitSystemFont(ofSize: 13, weight: .medium)
            l.textColor = .white
            l.text = "0:00"
        }
        slider.minimumTrackTintColor = UIColor(red: 0.88, green: 0.11, blue: 0.28, alpha: 1)
        slider.maximumTrackTintColor = UIColor.white.withAlphaComponent(0.3)
        slider.setThumbImage(thumbImage(), for: .normal)
        slider.addTarget(self, action: #selector(sliderChanged), for: .valueChanged)
        slider.addTarget(self, action: #selector(sliderReleased), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        let timeRow = UIStackView(arrangedSubviews: [timeLabel, slider, remainingLabel])
        timeRow.spacing = 12
        timeRow.alignment = .center

        // Donji gumbi
        pill(subsButton, "Titlovi", symbol: "captions.bubble")
        subsButton.showsMenuAsPrimaryAction = true
        subsButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.subtitleMenu() ?? [])
        }])
        pill(audioButton, "Zvuk", symbol: "speaker.wave.2")
        audioButton.showsMenuAsPrimaryAction = true
        audioButton.menu = UIMenu(children: [UIDeferredMenuElement.uncached { [weak self] done in
            done(self?.audioMenu() ?? [])
        }])
        symbolButton(delayMinusButton, "minus.circle", size: 20)
        symbolButton(delayPlusButton, "plus.circle", size: 20)
        delayMinusButton.addTarget(self, action: #selector(delayMinus), for: .touchUpInside)
        delayPlusButton.addTarget(self, action: #selector(delayPlus), for: .touchUpInside)
        delayLabel.font = .monospacedDigitSystemFont(ofSize: 13, weight: .medium)
        delayLabel.textColor = .white
        delayLabel.text = "Titl 0.0 s"
        let delay = UIStackView(arrangedSubviews: [delayMinusButton, delayLabel, delayPlusButton])
        delay.spacing = 6
        delay.alignment = .center

        var buttons: [UIView] = [subsButton, audioButton, delay, UIView()]
        if let next = config.nextLabel {
            pill(nextButton, "Sljedeća: \(next)", symbol: "forward.end.fill")
            nextButton.addTarget(self, action: #selector(nextTapped), for: .touchUpInside)
            buttons.append(nextButton)
        }
        let buttonRow = UIStackView(arrangedSubviews: buttons)
        buttonRow.spacing = 10
        buttonRow.alignment = .center

        let bottom = UIStackView(arrangedSubviews: [timeRow, buttonRow])
        bottom.axis = .vertical
        bottom.spacing = 14
        bottom.translatesAutoresizingMaskIntoConstraints = false
        overlay.addSubview(bottom)

        spinner.color = .white
        spinner.hidesWhenStopped = true
        spinner.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(spinner)

        messageLabel.textColor = .white
        messageLabel.font = .systemFont(ofSize: 15, weight: .medium)
        messageLabel.numberOfLines = 0
        messageLabel.textAlignment = .center
        messageLabel.isHidden = true
        messageLabel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(messageLabel)

        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            videoView.topAnchor.constraint(equalTo: view.topAnchor),
            videoView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            videoView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            videoView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            overlay.topAnchor.constraint(equalTo: view.topAnchor),
            overlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            overlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            overlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            top.topAnchor.constraint(equalTo: g.topAnchor, constant: 12),
            top.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 20),
            top.trailingAnchor.constraint(lessThanOrEqualTo: g.trailingAnchor, constant: -20),
            closeButton.widthAnchor.constraint(equalToConstant: 36),
            closeButton.heightAnchor.constraint(equalToConstant: 36),

            center.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            center.centerYAnchor.constraint(equalTo: view.centerYAnchor),

            bottom.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 20),
            bottom.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -20),
            bottom.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -12),
            timeLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 52),
            remainingLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 58),

            spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            messageLabel.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            messageLabel.topAnchor.constraint(equalTo: center.bottomAnchor, constant: 28),
            messageLabel.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, multiplier: 0.8)
        ])

        // Dodir: prikaži/sakrij kontrole. Dvostruki dodir lijevo/desno: -10/+10 s
        let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
        doubleTap.numberOfTapsRequired = 2
        view.addGestureRecognizer(doubleTap)
        let singleTap = UITapGestureRecognizer(target: self, action: #selector(toggleControls))
        singleTap.require(toFail: doubleTap)
        view.addGestureRecognizer(singleTap)
    }

    private func thumbImage() -> UIImage {
        let size = CGSize(width: 14, height: 14)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            UIColor.white.setFill()
            ctx.cgContext.fillEllipse(in: CGRect(origin: .zero, size: size))
        }
    }

    // MARK: Kontrole

    @objc private func toggleControls() {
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

    @objc private func handleDoubleTap(_ g: UITapGestureRecognizer) {
        if g.location(in: view).x < view.bounds.width / 2 { player.jumpBackward(10) } else { player.jumpForward(10) }
    }

    @objc private func playTapped() {
        if player.isPlaying { player.pause() } else { player.play() }
        scheduleHide()
    }

    @objc private func backTapped() { player.jumpBackward(10); scheduleHide() }
    @objc private func forwardTapped() { player.jumpForward(10); scheduleHide() }

    @objc private func sliderChanged() {
        isScrubbing = true
        let total = durationSeconds()
        timeLabel.text = format(Double(slider.value) * total)
        hideTimer?.invalidate()
    }

    @objc private func sliderReleased() {
        player.position = slider.value
        isScrubbing = false
        scheduleHide()
    }

    @objc private func delayMinus() { setDelay(subDelayMs - 500) }
    @objc private func delayPlus() { setDelay(subDelayMs + 500) }

    private func setDelay(_ ms: Int) {
        subDelayMs = ms
        player.currentVideoSubTitleDelay = ms * 1000 // mikrosekunde
        delayLabel.text = String(format: "Titl %@%.1f s", ms > 0 ? "+" : "", Double(ms) / 1000)
        scheduleHide()
    }

    @objc private func nextTapped() {
        finish(ended: false) { [weak self] in self?.onNext?() }
    }

    @objc private func closeTapped() {
        finish(ended: false, then: nil)
    }

    private func finish(ended: Bool, then: (() -> Void)?) {
        if finished { return }
        finished = true
        let t = currentSeconds()
        let d = durationSeconds()
        hideTimer?.invalidate()
        player.delegate = nil
        player.stop()
        UIApplication.shared.isIdleTimerDisabled = false
        requestOrientation(.portrait)
        dismiss(animated: true) { [weak self] in
            self?.onClose?(ended ? d : t, d, ended)
            then?()
        }
    }

    // MARK: Titlovi i zvuk

    private func subtitleMenu() -> [UIMenuElement] {
        let current = player.currentVideoSubTitleIndex
        var items: [UIMenuElement] = [
            UIAction(title: "Isključeni", state: current == -1 ? .on : .off) { [weak self] _ in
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
                _ = self.player.addPlaybackSlave(file, type: .subtitle, enforce: true)
                if self.subDelayMs != 0 { self.player.currentVideoSubTitleDelay = self.subDelayMs * 1000 }
            }
        }.resume()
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
            let cfg = UIImage.SymbolConfiguration(pointSize: 46, weight: .semibold)
            self.playButton.setImage(UIImage(systemName: self.player.isPlaying ? "pause.fill" : "play.fill", withConfiguration: cfg), for: .normal)
            switch self.player.state {
            case .opening:
                self.spinner.startAnimating()
            case .buffering:
                if !self.player.isPlaying { self.spinner.startAnimating() }
            case .playing:
                self.spinner.stopAnimating()
                self.messageLabel.isHidden = true
            case .error:
                self.spinner.stopAnimating()
                self.messageLabel.text = "Ovaj izvor se ne može pustiti. Zatvori player i probaj drugi izvor."
                self.messageLabel.isHidden = false
                self.setControls(visible: true)
            case .ended:
                self.spinner.stopAnimating()
                if self.config.nextLabel != nil {
                    self.finish(ended: true) { [weak self] in self?.onNext?() }
                } else {
                    self.finish(ended: true, then: nil)
                }
            default:
                break
            }
        }
    }

    func mediaPlayerTimeChanged(_ aNotification: Notification) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.spinner.isAnimating && self.player.isPlaying { self.spinner.stopAnimating() }
            let t = self.currentSeconds()
            let d = self.durationSeconds()
            if !self.isScrubbing {
                self.timeLabel.text = self.format(t)
                self.remainingLabel.text = d > 0 ? "-" + self.format(d - t) : "--:--"
                self.slider.value = self.player.position
            }
            if Date().timeIntervalSince(self.lastReport) > 5, d > 0 {
                self.lastReport = Date()
                self.onProgress?(t, d)
            }
        }
    }
}
