// VLCKit nema izvedbu za Mac (Catalyst): tamo se pušta u Infuseu
#if canImport(VLCKitSPM)
import UIKit
import AVFoundation
import AVKit
import MediaPlayer
import VLCKitSPM

// Zaključani ekran, Kontrolni centar, pozadina i PiP
extension VlcPlayerViewController {
    // MARK: Zaključani ekran, Kontrolni centar i pozadina

    func setupNowPlaying() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        try? AVAudioSession.sharedInstance().setActive(true)
        let c = MPRemoteCommandCenter.shared()
        func add(_ cmd: MPRemoteCommand, _ handler: @escaping (MPRemoteCommandEvent) -> MPRemoteCommandHandlerStatus) {
            cmd.isEnabled = true
            remoteTargets.append((cmd, cmd.addTarget(handler: handler)))
        }
        add(c.playCommand) { [weak self] _ in self?.resumePlayback(); return .success }
        add(c.pauseCommand) { [weak self] _ in self?.player.pause(); return .success }
        add(c.togglePlayPauseCommand) { [weak self] _ in
            guard let s = self else { return .commandFailed }
            if s.player.isPlaying { s.player.pause() } else { s.resumePlayback() }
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

    func updateNowPlaying() {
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

    func teardownNowPlaying() {
        for (cmd, target) in remoteTargets { cmd.removeTarget(target) }
        remoteTargets = []
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    }

    /// U pozadini (zaključan ekran) VLC ne smije crtati sliku: isključi video, zvuk ide dalje.
    func observeLifecycle() {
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
}
#endif
