import Foundation
import UIKit
import Capacitor

/// Capacitor plugin: VlcPlayer.play({...}) otvara nativni VLC player preko cijelog zaslona.
/// Događaji prema aplikaciji: "progress", "closed", "next", "subtitle".
@objc(VlcPlayerPlugin)
public class VlcPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VlcPlayerPlugin"
    public let jsName = "VlcPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise)
    ]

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
            return VlcSubtitle(url: u, lang: obj["lang"] as? String ?? "", label: obj["label"] as? String ?? "Titl")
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
        let config = VlcPlayerConfig(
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
            vc.onSubtitleChosen = { [weak self] lang in
                self?.notifyListeners("subtitle", data: ["lang": lang ?? "off"])
            }
            vc.onSeries = { [weak self] data in
                self?.notifyListeners("series", data: data)
            }
            vc.modalPresentationStyle = .fullScreen
            presenter.present(vc, animated: true)
            call.resolve()
        }
    }
}
