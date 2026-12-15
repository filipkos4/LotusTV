import Foundation
import UIKit
import SwiftUI
import Capacitor
import UniformTypeIdentifiers

/// Capacitor plugin: Postavke kao pravi iOS (SwiftUI) ekran.
/// JS: LotusSettings.show({ state, page }), update({ state }), hide(), share({ filename, text }).
/// Događaji prema aplikaciji: "change" { patch } i "action" { name, value?, index? }.
/// Stanje dolazi kao JSON tekst; aplikacija (JS) i dalje sprema podatke i radi sve poslove.
@objc(LotusSettingsPlugin)
public class LotusSettingsPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "LotusSettingsPlugin"
    public let jsName = "LotusSettings"
    public let pluginMethods: [CAPPluginMethod] = screenMethods + [CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise)]

    private lazy var screen = NativeScreen<SettingsModel, SettingsRoot>(self, make: { SettingsModel() }, root: { SettingsRoot(model: $0) })
    private var host: UIViewController? { screen.host }

    @objc func show(_ call: CAPPluginCall) {
        let page = call.getString("page")
        screen.show(call) { [weak self] m in
            m.page = page
            m.pickBackup = { self?.pickBackup() }
        }
    }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }

    /// Sigurnosna kopija: sistemski izbornik za dijeljenje (Spremi u Datoteke, AirDrop…)
    @objc func share(_ call: CAPPluginCall) {
        let name = call.getString("filename") ?? "lotustv-kopija.json"
        let text = call.getString("text") ?? ""
        DispatchQueue.main.async {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
            do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return call.reject("Ne mogu spremiti kopiju") }
            guard let presenter = self.host ?? self.bridge?.viewController else { return call.reject("Nema prikaza") }
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            if let pop = vc.popoverPresentationController {
                pop.sourceView = presenter.view
                pop.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            presenter.present(vc, animated: true)
            call.resolve()
        }
    }

    // MARK: Uvoz kopije iz Datoteka

    /// Sistemski odabir datoteke (UIKit). Dopuštena je bilo koja datoteka, jer kopija
    /// spremljena kroz Bilješke ili e-mail često nema nastavak .json.
    private func pickBackup() {
        guard let presenter = host else { return }
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json, .plainText, .text, .data, .item], asCopy: true)
        picker.delegate = self
        picker.allowsMultipleSelection = false
        presenter.present(picker, animated: true)
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else { return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1),
              text.contains("\"LotusTV\"") else {
            alert("Ovo nije LotusTV kopija", "Odaberi datoteku koju si spremio s „Izvezi kopiju” (lotustv-kopija-….json).")
            return
        }
        // pričekaj da se prozor za odabir zatvori, pa tek onda pitaj
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let self = self, let presenter = self.host else { return }
            let a = UIAlertController(title: "Uvesti kopiju?", message: "Trenutne postavke, addoni i povijest bit će zamijenjeni podacima iz „\(url.lastPathComponent)”.", preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Odustani", style: .cancel))
            a.addAction(UIAlertAction(title: "Uvezi", style: .destructive) { [weak self] _ in
                self?.notifyListeners("action", data: ["name": "import", "value": text])
            })
            presenter.present(a, animated: true)
        }
    }

    private func alert(_ title: String, _ message: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let presenter = self?.host else { return }
            let a = UIAlertController(title: title, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "U redu", style: .default))
            presenter.present(a, animated: true)
        }
    }
}
