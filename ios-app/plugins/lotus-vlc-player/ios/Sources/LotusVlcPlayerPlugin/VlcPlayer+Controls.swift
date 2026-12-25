// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Kontrole: dodiri, premotavanje, brzina, prikaz slike, popis epizoda i nastavak
extension VlcPlayerViewController {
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
        if player.isPlaying { player.pause() } else { resumePlayback() }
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
        lastTickTime = Double(slider.value) * durationSeconds()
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
}
#endif
