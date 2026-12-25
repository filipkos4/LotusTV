import Foundation
import UIKit
import AVKit
import Capacitor

/// Capacitor plugin: VlcPlayer.play({...}) otvara nativni VLC player preko cijelog zaslona.
/// Događaji prema aplikaciji: "progress", "closed", "next", "episode", "subtitle", "series".
@objc(VlcPlayerPlugin)
public class VlcPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VlcPlayerPlugin"
    public let jsName = "VlcPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hud", returnType: CAPPluginReturnPromise)
    ]

    private var hudView: UIView?

    /// Mali indikator iznad svih ekrana ("Pokrećem…"); bez teksta se skriva
    @objc func hud(_ call: CAPPluginCall) {
        let text = call.getString("text")
        let spinner = call.getBool("spinner") ?? true
        DispatchQueue.main.async {
            if let text, !text.isEmpty {
                self.showHud(text, spinner: spinner)
            } else if let v = self.hudView {
                self.hudView = nil
                UIView.animate(withDuration: 0.2, animations: { v.alpha = 0 }) { _ in v.removeFromSuperview() }
            }
            call.resolve()
        }
    }

    private func showHud(_ text: String, spinner showSpinner: Bool) {
        guard let host = bridge?.viewController?.view.window ?? bridge?.viewController?.view else { return }
        hudView?.removeFromSuperview()
        let spin = UIActivityIndicatorView(style: .medium)
        spin.color = .white
        if showSpinner { spin.startAnimating() }
        let label = UILabel()
        label.text = text
        label.textColor = .white
        label.font = .systemFont(ofSize: 15, weight: .semibold)
        spin.isHidden = !showSpinner
        label.numberOfLines = 2
        label.textAlignment = .center
        let row = UIStackView(arrangedSubviews: [spin, label])
        row.spacing = 10
        row.alignment = .center
        let box = UIView()
        box.backgroundColor = UIColor(white: 0.1, alpha: 0.92)
        box.layer.cornerRadius = 22
        box.layer.cornerCurve = .continuous
        box.isUserInteractionEnabled = false
        box.accessibilityLabel = text
        row.translatesAutoresizingMaskIntoConstraints = false
        box.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(row)
        host.addSubview(box)
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 18),
            row.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -18),
            row.topAnchor.constraint(equalTo: box.topAnchor, constant: 11),
            row.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -11),
            box.centerXAnchor.constraint(equalTo: host.centerXAnchor),
            box.widthAnchor.constraint(lessThanOrEqualTo: host.widthAnchor, constant: -48),
            box.centerYAnchor.constraint(equalTo: host.centerYAnchor),
        ])
        box.alpha = 0
        UIView.animate(withDuration: 0.2) { box.alpha = 1 }
        hudView = box
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": true])
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let url = URL(string: urlString) else {
            call.reject("Neispravan URL")
            return
        }
        let rawSubs = call.getArray("subtitles", JSObject.self) ?? []
        let subtitles: [VlcSubtitle] = rawSubs.compactMap { obj in
            guard let s = obj["url"] as? String, let u = URL(string: s) else { return nil }
            return VlcSubtitle(url: u, lang: obj["lang"] as? String ?? "", label: obj["label"] as? String ?? "Titl", detail: obj["detail"] as? String ?? "")
        }
        var prefs = VlcPrefs()
        if let o = call.getObject("prefs") {
            func num(_ k: String) -> Double? { (o[k] as? NSNumber)?.doubleValue }
            if let v = num("seekStep") { prefs.seekStep = max(1, Int(v)) }
            if let v = num("speed") { prefs.speed = Float(v) }
            if let v = o["autoplayNext"] as? Bool { prefs.autoplayNext = v }
            if let v = num("nextCountdown") { prefs.nextCountdown = Int(v) }
            if let v = o["videoFit"] as? String { prefs.fill = v == "fill" }
            if let v = num("networkCache") { prefs.networkCache = Int(v) }
            if let v = o["audioLang"] as? String { prefs.audioLang = v }
            if let v = o["subLang"] as? String { prefs.subLang = v }
            if let v = num("subSize") { prefs.subSize = Int(v) }
            if let v = num("subColor") { prefs.subColor = Int(v) }
            if let v = num("subBg") { prefs.subBg = Int(v) }
            if let v = o["subBold"] as? Bool { prefs.subBold = v }
            if let v = o["subOutline"] as? Bool { prefs.subOutline = v }
            if let v = o["introAutoSkip"] as? Bool { prefs.introAutoSkip = v }
            if let v = num("introDefault") { prefs.introDefault = Int(v) }
            if let v = o["outroAutoNext"] as? Bool { prefs.outroAutoNext = v }
        }
        var series = VlcSeries()
        if let o = call.getObject("series") {
            func num(_ k: String) -> Double? { (o[k] as? NSNumber)?.doubleValue }
            if let v = num("introStart"), v >= 0 { series.introStart = v }
            if let v = num("introEnd"), v > 0 { series.introEnd = v }
            if let v = num("subDelayMs") { series.subDelayMs = Int(v) }
            if let v = o["audioName"] as? String { series.audioName = v }
            if let v = num("outroFromEnd"), v > 0 { series.outroFromEnd = v }
        }
        var config = VlcPlayerConfig(
            url: url,
            title: call.getString("title") ?? "",
            subtitle: call.getString("subtitle") ?? "",
            startTime: call.getDouble("startTime") ?? 0,
            subtitles: subtitles,
            selectedSubtitle: call.getInt("selectedSubtitle"),
            nextLabel: call.getString("nextLabel"),
            prefs: prefs,
            series: series
        )
        if let a = call.getString("artwork") { config.artwork = URL(string: a) }
        config.systemCompatible = call.getBool("systemCompatible") ?? false
        config.currentEpisode = call.getString("currentEpisode")
        config.episodes = (call.getArray("episodes", JSObject.self) ?? []).compactMap { o in
            guard let id = o["id"] as? String else { return nil }
            return VlcEpisode(
                id: id,
                label: o["label"] as? String ?? "",
                title: o["title"] as? String ?? "",
                still: (o["still"] as? String).flatMap { URL(string: $0) },
                watched: o["watched"] as? Bool ?? false
            )
        }
        if let pz = call.getObject("pause") {
            config.pauseOverview = (pz["overview"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            config.pauseMeta = pz["meta"] as? String ?? ""
            config.pauseCast = ((pz["cast"] as? JSArray) ?? []).compactMap { v in
                guard let o = v as? JSObject, let name = o["name"] as? String else { return nil }
                return VlcCastMember(name: name, role: o["role"] as? String ?? "", photo: (o["photo"] as? String).flatMap { URL(string: $0) })
            }
        }

        #if canImport(VLCKitSPM)
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("Player se ne može otvoriti")
                return
            }
            let vc = VlcPlayerViewController(config: config)
            vc.onProgress = { [weak self] time, duration in
                self?.notifyListeners("progress", data: ["time": time, "duration": duration])
            }
            vc.onClose = { [weak self] time, duration, ended in
                self?.notifyListeners("closed", data: ["time": time, "duration": duration, "ended": ended])
            }
            vc.onNext = { [weak self] in
                self?.notifyListeners("next", data: [:])
            }
            vc.onSubtitleChosen = { [weak self] i in
                var d: [String: Any] = ["lang": i.map { config.subtitles[$0].lang } ?? "off"]
                if let i = i { d["index"] = i }
                self?.notifyListeners("subtitle", data: d)
            }
            vc.onSeries = { [weak self] data in
                self?.notifyListeners("series", data: data)
            }
            vc.onEpisode = { [weak self] id in
                self?.notifyListeners("episode", data: ["videoId": id])
            }
            vc.onSystemPlayer = { [weak self] time in
                self?.openSystemPlayer(config: config, at: time)
            }
            vc.modalPresentationStyle = .fullScreen
            presenter.present(vc, animated: true)
            call.resolve()
        }
        #else
        call.reject("VLC player ne postoji na Macu")
        #endif
    }

    // MARK: Sistemski player (slika u slici, AirPlay) za MP4/HLS izvore

    private var system: SystemPlayerController?

    private func openSystemPlayer(config: VlcPlayerConfig, at time: Double) {
        guard let presenter = bridge?.viewController else { return }
        let vc = SystemPlayerController(config: config, start: time)
        vc.onProgress = { [weak self] t, d in self?.notifyListeners("progress", data: ["time": t, "duration": d]) }
        vc.onClose = { [weak self] t, d, ended in
            self?.notifyListeners("closed", data: ["time": t, "duration": d, "ended": ended])
            self?.system = nil
        }
        vc.presenter = presenter
        system = vc
        presenter.present(vc, animated: true) { vc.player?.play() }
    }
}

/// AVPlayerViewController: ima vlastiti gumb za sliku u slici i AirPlay, a PiP se
/// pokreće i sam kad izađeš na početni zaslon. Javlja napredak kao i VLC player.
final class SystemPlayerController: AVPlayerViewController, AVPlayerViewControllerDelegate {
    var onProgress: ((Double, Double) -> Void)?
    var onClose: ((Double, Double, Bool) -> Void)?
    weak var presenter: UIViewController?
    private var timeObserver: Any?
    private var endObserver: NSObjectProtocol?
    private var pipActive = false
    private var closed = false

    init(config: VlcPlayerConfig, start: Double) {
        super.init(nibName: nil, bundle: nil)
        let item = AVPlayerItem(url: config.url)
        var meta: [AVMetadataItem] = []
        func m(_ id: AVMetadataIdentifier, _ v: String) {
            let x = AVMutableMetadataItem(); x.identifier = id; x.value = v as NSString; x.extendedLanguageTag = "und"; meta.append(x)
        }
        m(.commonIdentifierTitle, config.subtitle.isEmpty ? config.title : "\(config.title) · \(config.subtitle)")
        item.externalMetadata = meta
        let p = AVPlayer(playerItem: item)
        if start > 1 { p.seek(to: CMTime(seconds: start, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) }
        if #available(iOS 16.0, *), config.prefs.speed != 1 { p.defaultRate = config.prefs.speed }
        player = p
        delegate = self
        allowsPictureInPicturePlayback = true
        canStartPictureInPictureAutomaticallyFromInline = true
        modalPresentationStyle = .fullScreen
        timeObserver = p.addPeriodicTimeObserver(forInterval: CMTime(seconds: 5, preferredTimescale: 1), queue: .main) { [weak self] _ in
            guard let self = self, let (t, d) = self.times(), d > 0 else { return }
            self.onProgress?(t, d)
        }
        endObserver = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
            self?.close(ended: true)
            if self?.presentingViewController != nil { self?.dismiss(animated: true) }
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    private func times() -> (Double, Double)? {
        guard let p = player, let item = p.currentItem else { return nil }
        let t = p.currentTime().seconds, d = item.duration.seconds
        return (t.isFinite ? t : 0, d.isFinite ? d : 0)
    }

    private func close(ended: Bool) {
        guard !closed else { return }
        closed = true
        let (t, d) = times() ?? (0, 0)
        player?.pause()
        if let o = timeObserver { player?.removeTimeObserver(o); timeObserver = nil }
        if let o = endObserver { NotificationCenter.default.removeObserver(o); endObserver = nil }
        onClose?(ended ? d : t, d, ended)
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        // zatvoren gumbom "Gotovo" (a ne prelaskom u sliku u slici)
        if isBeingDismissed && !pipActive { close(ended: false) }
    }

    // MARK: AVPlayerViewControllerDelegate

    func playerViewControllerShouldAutomaticallyDismissAtPictureInPictureStart(_ c: AVPlayerViewController) -> Bool { true }
    func playerViewControllerWillStartPictureInPicture(_ c: AVPlayerViewController) { pipActive = true }
    func playerViewControllerDidStopPictureInPicture(_ c: AVPlayerViewController) {
        pipActive = false
        // PiP zatvoren s ✕, a player nije vraćen na zaslon
        if presentingViewController == nil { close(ended: false) }
    }
    func playerViewController(_ c: AVPlayerViewController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler done: @escaping (Bool) -> Void) {
        guard let p = presenter, presentingViewController == nil else { done(true); return }
        let top = p.presentedViewController ?? p
        top.present(self, animated: true) { done(true) }
    }
}
