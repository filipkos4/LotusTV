import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Izgled playera: boje, gumbi i slaganje sučelja
extension VlcPlayerViewController {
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
        trackBack.backgroundColor = UIColor.white.withAlphaComponent(0.32)
        trackBack.isUserInteractionEnabled = false
        trackBack.translatesAutoresizingMaskIntoConstraints = false
        slider.insertSubview(trackBack, at: 0)
        let backHeight = trackBack.heightAnchor.constraint(equalToConstant: 5)
        trackBackHeight = backHeight
        NSLayoutConstraint.activate([
            trackBack.leadingAnchor.constraint(equalTo: slider.leadingAnchor, constant: 2),
            trackBack.trailingAnchor.constraint(equalTo: slider.trailingAnchor, constant: -2),
            trackBack.centerYAnchor.constraint(equalTo: slider.centerYAnchor),
            backHeight,
        ])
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
}
