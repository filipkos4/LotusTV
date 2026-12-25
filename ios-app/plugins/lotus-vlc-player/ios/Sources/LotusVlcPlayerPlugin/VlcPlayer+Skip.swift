// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Uvod, odjavna špica, izbornik „Više” i zatvaranje
extension VlcPlayerViewController {
    // MARK: Uvod

    func jump(to seconds: Double) {
        player.time = VLCTime(int: Int32(max(0, seconds) * 1000))
        lastTickTime = max(0, seconds)
    }

    func flash(_ text: String) {
        seekHud.text = "   \(text)   "
        seekHudX?.constant = 0
        view.layoutIfNeeded()
        seekHud.alpha = 1
        UIView.animate(withDuration: 0.4, delay: 1.2, options: []) { self.seekHud.alpha = 0 }
    }

    @objc func skipIntroTapped() {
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
    func outroStart(_ d: Double) -> Double {
        if let c = outroChapterAt { return c }
        if let f = series.outroFromEnd, f > 0 { return d - f }
        return d - (d > 1200 ? 120 : 45)
    }

    func updateOutro(_ t: Double, _ d: Double) {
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

    func nextTitle() -> String { "Sljedeća: \(config.nextLabel ?? "")" }

    func hideOutro() {
        outroTimer?.invalidate()
        outroTimer = nil
        nextButton.isHidden = true
        creditsButton.isHidden = true
        nextButton.configuration?.title = nextTitle()
    }

    func startOutroCountdown() {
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

    @objc func watchCreditsTapped() {
        haptic.impactOccurred()
        outroCancelled = true
        outroTimer?.invalidate()
        outroTimer = nil
        creditsButton.isHidden = true
        nextButton.configuration?.title = nextTitle()
    }

    func updateIntro(_ t: Double) {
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
    func detectIntroChapter() {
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
    func detectOutroChapter() {
        let chapters = (player.chapterDescriptions(ofTitle: player.currentTitleIndex) as? [[AnyHashable: Any]]) ?? []
        for c in chapters {
            let name = (c[VLCChapterDescriptionName] as? String ?? "").lowercased()
            guard name.range(of: "ending|outro|credits|^ed$|^ed |片尾|エンディング", options: .regularExpression) != nil else { continue }
            let offset = ((c[VLCChapterDescriptionTimeOffset] as? NSNumber)?.doubleValue ?? 0) / 1000
            if offset > 60 { outroChapterAt = offset; return }
        }
    }

    func moreMenu() -> [UIMenuElement] {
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
            UIMenu(title: "Reprodukcija", options: .displayInline, children: playbackInfo()),
        ]
    }

    /// Što se pušta i koliko je slika preskočeno: puno preskočenih znači da uređaj ne stiže
    /// dekodirati izvor, a zastoji bez preskočenih da kasni mreža.
    func playbackInfo() -> [UIMenuElement] {
        guard let media = player.media else { return [] }
        var items: [UIMenuElement] = []
        let tracks = (media.tracksInformation as? [[AnyHashable: Any]]) ?? []
        if let v = tracks.first(where: { $0[VLCMediaTracksInformationType] as? String == VLCMediaTracksInformationTypeVideo }) {
            func num(_ k: String) -> Int { (v[k] as? NSNumber)?.intValue ?? 0 }
            var title = "\(num(VLCMediaTracksInformationVideoWidth))×\(num(VLCMediaTracksInformationVideoHeight))"
            let den = num(VLCMediaTracksInformationFrameRateDenominator)
            if den > 0 { title += " · \(Int((Double(num(VLCMediaTracksInformationFrameRate)) / Double(den)).rounded())) sl/s" }
            let codec = VLCMedia.codecName(forFourCC: UInt32(truncatingIfNeeded: num(VLCMediaTracksInformationCodec)), trackType: VLCMediaTracksInformationTypeVideo)
            items.append(UIAction(title: title, subtitle: codec, attributes: .disabled) { _ in })
        }
        let s = media.statistics
        items.append(UIAction(title: "Preskočeno slika: \(s.lostPictures) od \(s.lostPictures + s.displayedPictures)", attributes: .disabled) { _ in })
        return items
    }

    @objc func nextTapped() {
        countdownTimer?.invalidate()
        finish(ended: true) { [weak self] in self?.onNext?() }
    }

    @objc func closeTapped() {
        finish(ended: false, then: nil)
    }

    /// Slika u slici: VLCKit 3 je nema, pa se MP4/HLS izvor nastavlja u sistemskom playeru
    @objc func pipTapped() {
        let t = currentSeconds()
        haptic.impactOccurred()
        finish(ended: false, report: false) { [weak self] in self?.onSystemPlayer?(t) }
    }
}
#endif
