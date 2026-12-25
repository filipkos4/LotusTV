// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Titlovi i zvuk
extension VlcPlayerViewController {
    // MARK: Titlovi i zvuk

    func subtitleMenu() -> [UIMenuElement] {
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

        // Titlovi iz addona, najbolji za ovu datoteku prvi: preuzimaju se na zahtjev
        if !config.subtitles.isEmpty {
            let external: [UIMenuElement] = config.subtitles.enumerated().map { i, s in
                UIAction(title: s.label, subtitle: s.detail.isEmpty ? nil : s.detail, state: activeExternal == i ? .on : .off) { [weak self] _ in
                    self?.loadExternalSubtitle(i)
                    self?.onSubtitleChosen?(i)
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

    func audioMenu() -> [UIMenuElement] {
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
    func loadExternalSubtitle(_ index: Int) {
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
    func attachSubtitle(_ file: URL) {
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
}
#endif
