// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Ekran na pauzi i odbrojavanje do sljedeće epizode
extension VlcPlayerViewController {
    // MARK: Ekran na pauzi (opis epizode i glumci, kao na Netflixu)


    var hasPauseInfo: Bool { config.pauseOverview != nil || !config.pauseCast.isEmpty }

    func buildPauseScreen() {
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
        watching.attributedText = NSAttributedString(string: "Gledaš", attributes: [
            .font: UIFont.systemFont(ofSize: 15, weight: .medium), .foregroundColor: Pal.soft
        ])
        let title = UILabel()
        title.text = config.title
        title.font = .systemFont(ofSize: 34, weight: .bold)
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
    func schedulePauseScreen() {
        pauseTimer?.invalidate()
        guard hasPauseInfo, !pauseShown else { return }
        pauseTimer = Timer.scheduledTimer(withTimeInterval: 6, repeats: false) { [weak self] _ in
            self?.showPauseScreen()
        }
    }

    func showPauseScreen() {
        guard !player.isPlaying, startedOnce, lostAt == nil, !locked, countdownView.isHidden, !pauseShown else { return }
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

    func hidePauseScreen() {
        pauseTimer?.invalidate()
        guard pauseShown else { return }
        pauseShown = false
        UIView.animate(withDuration: 0.25, animations: { self.pauseView.alpha = 0 }) { _ in
            if !self.pauseShown { self.pauseView.isHidden = true }
        }
    }

    /// fotografije glumaca tek kad se ekran prvi put pokaže
    func loadCastImages() {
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
    var nextEpisode: VlcEpisode? {
        guard let cur = config.currentEpisode, let i = config.episodes.firstIndex(where: { $0.id == cur }),
              i + 1 < config.episodes.count else { return nil }
        return config.episodes[i + 1]
    }


    func buildCountdown() {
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
        small.attributedText = NSAttributedString(string: "Sljedeća epizoda", attributes: [
            .font: UIFont.systemFont(ofSize: 15, weight: .medium), .foregroundColor: Pal.soft
        ])
        let big = UILabel()
        big.text = next?.title ?? config.nextLabel
        big.font = .systemFont(ofSize: 32, weight: .bold)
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
        countdownRing.strokeColor = Pal.ivory.cgColor
        countdownRing.lineWidth = 4
        countdownRing.lineCap = .round
        ringView.layer.addSublayer(track)
        ringView.layer.addSublayer(countdownRing)
        countdownLabel.font = .systemFont(ofSize: 30, weight: .bold)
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
    func loadCountdownImage() {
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
    func trackImage(_ color: UIColor, height: CGFloat) -> UIImage {
        let size = CGSize(width: height * 2 + 1, height: height)
        let img = UIGraphicsImageRenderer(size: size).image { _ in
            color.setFill()
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: height / 2).fill()
        }
        return img.resizableImage(withCapInsets: UIEdgeInsets(top: 0, left: height, bottom: 0, right: height))
    }

    func setTrack(thick: Bool) {
        let h: CGFloat = thick ? 9 : 5
        slider.setMinimumTrackImage(trackImage(Pal.ivory, height: h), for: .normal)
        slider.setMaximumTrackImage(trackImage(.clear, height: h), for: .normal)
        // preostali dio crtamo sami: noviji iOS sliku desne strane klizača ne prikaže
        trackBackHeight?.constant = h
        trackBack.layer.cornerRadius = h / 2
    }

    @objc func sliderTouched() {
        UIView.transition(with: slider, duration: 0.15, options: .transitionCrossDissolve) { self.setTrack(thick: true) }
    }

    func thumbImage(_ d: CGFloat) -> UIImage {
        let size = CGSize(width: d, height: d)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            Pal.ivory.setFill()
            ctx.cgContext.fillEllipse(in: CGRect(origin: .zero, size: size))
        }
    }

    // MARK: Kraj epizode: odbrojavanje do sljedeće

    func episodeEnded() {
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

    @objc func cancelCountdown() {
        countdownTimer?.invalidate()
        countdownRing.removeAllAnimations()
        countdownView.isHidden = true
        messageLabel.text = "Epizoda je završila."
        messageLabel.isHidden = false
        setControls(visible: true)
    }

    func finish(ended: Bool, report: Bool = true, then: (() -> Void)?) {
        if finished { return }
        teardownNowPlaying()
        finished = true
        // zatvoren prije nego je slika krenula: ne pregazi zapamćeno mjesto nulom
        let t = lostAt ?? (startedOnce ? currentSeconds() : max(currentSeconds(), config.startTime))
        let d = durationSeconds()
        reconnectTimer?.invalidate()
        hideTimer?.invalidate()
        unlockTimer?.invalidate()
        countdownTimer?.invalidate()
        outroTimer?.invalidate()
        stallTimer?.invalidate()
        player.delegate = nil
        player.stop()
        UIApplication.shared.isIdleTimerDisabled = false
        requestOrientation(.portrait)
        dismiss(animated: true) { [weak self] in
            if report { self?.onClose?(ended ? d : t, d, ended) } else { self?.onProgress?(t, d) }
            then?()
        }
    }
}
#endif
