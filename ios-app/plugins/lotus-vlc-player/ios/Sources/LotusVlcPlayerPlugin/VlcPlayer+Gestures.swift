// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Povlačenje prstom i tipkovnica
extension VlcPlayerViewController {
    // MARK: Povlačenje prstom

    func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double { min(max(v, lo), hi) }

    func showHud(_ text: String) {
        seekHud.layer.removeAllAnimations()
        seekHud.text = "   \(text)   "
        seekHudX?.constant = 0
        seekHud.alpha = 1
    }

    func hideHud() {
        UIView.animate(withDuration: 0.3, delay: 0.5, options: [.allowUserInteraction]) { self.seekHud.alpha = 0 }
    }

    var audio: VLCAudio? { player.audio }

    @objc func handlePan(_ g: UIPanGestureRecognizer) {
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

    @objc func keyPlayPause() {
        playTapped()
        setControls(visible: true)
    }
    @objc func keyNext() { if config.nextLabel != nil { nextTapped() } }
    @objc func keySkipIntro() { if !skipIntroButton.isHidden { skipIntroTapped() } }
    @objc func keyVolumeUp() { changeVolume(10) }
    @objc func keyVolumeDown() { changeVolume(-10) }
    func changeVolume(_ by: Int32) {
        guard let a = audio else { return }
        let v = min(200, max(0, a.volume + by))
        a.volume = v
        showHud("\(v > 0 ? "🔊" : "🔇")  \(v) %")
        hideHud()
    }

    @objc func delayMinus() { setDelay(subDelayMs - 500) }
    @objc func delayPlus() { setDelay(subDelayMs + 500) }

    func setDelay(_ ms: Int, report: Bool = true) {
        subDelayMs = ms
        player.currentVideoSubTitleDelay = ms * 1000 // mikrosekunde
        delayLabel.text = String(format: "Titl %@%.1f s", ms > 0 ? "+" : "", Double(ms) / 1000)
        if report {
            haptic.impactOccurred()
            onSeries?(["subDelayMs": ms])
            scheduleHide()
        }
    }
}
#endif
