import Foundation
import UIKit
import SwiftUI
import Capacitor

/// Capacitor plugin: Postavke kao pravi iOS (SwiftUI) ekran.
/// JS: LotusSettings.show({ state, page }), update({ state }), hide(), share({ filename, text }).
/// Događaji prema aplikaciji: "change" { patch } i "action" { name, value?, index? }.
/// Stanje dolazi kao JSON tekst; aplikacija (JS) i dalje sprema podatke i radi sve poslove.
@objc(LotusSettingsPlugin)
public class LotusSettingsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusSettingsPlugin"
    public let jsName = "LotusSettings"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
    ]

    private var host: UIHostingController<SettingsRoot>?
    private var model: SettingsModel?
    private var leading: NSLayoutConstraint?

    @objc func show(_ call: CAPPluginCall) {
        let json = call.getString("state") ?? "{}"
        let page = call.getString("page")
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, let container = parent.view else {
                return call.reject("Nema prikaza")
            }
            if let m = self.model, self.host != nil {
                // već otvoreno (npr. ponovni ulazak na karticu): samo osvježi
                m.load(json)
                m.page = page
                self.applyInset()
                return call.resolve()
            }
            let m = SettingsModel()
            m.emit = { [weak self] event, data in self?.notifyListeners(event, data: data) }
            m.load(json)
            m.page = page
            let vc = UIHostingController(rootView: SettingsRoot(model: m))
            vc.overrideUserInterfaceStyle = .dark
            vc.view.backgroundColor = .black
            vc.view.translatesAutoresizingMaskIntoConstraints = false
            vc.view.alpha = 0
            parent.addChild(vc)
            // view glavnog ekrana je sam WebView: ekran ide iznad web sadržaja, a ispod
            // nativne trake s karticama (ona je dodana kasnije, pa ostaje na vrhu)
            if let web = self.bridge?.webView, web.scrollView.superview === container {
                container.insertSubview(vc.view, aboveSubview: web.scrollView)
            } else if let bar = container.subviews.first(where: { String(describing: type(of: $0)).contains("TabBar") }) {
                container.insertSubview(vc.view, belowSubview: bar)
            } else {
                container.addSubview(vc.view)
            }
            let lead = vc.view.leadingAnchor.constraint(equalTo: container.leadingAnchor)
            NSLayoutConstraint.activate([
                lead,
                vc.view.trailingAnchor.constraint(equalTo: container.trailingAnchor),
                vc.view.topAnchor.constraint(equalTo: container.topAnchor),
                vc.view.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            ])
            vc.didMove(toParent: parent)
            self.host = vc
            self.model = m
            self.leading = lead
            self.applyInset()
            UIView.animate(withDuration: 0.18) { vc.view.alpha = 1 }
            call.resolve()
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        let json = call.getString("state") ?? "{}"
        DispatchQueue.main.async {
            self.model?.load(json)
            self.applyInset()
            call.resolve()
        }
    }

    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.host else { return call.resolve() }
            self.host = nil
            self.model = nil
            self.leading = nil
            vc.view.endEditing(true)
            UIView.animate(withDuration: 0.12, animations: { vc.view.alpha = 0 }) { _ in
                vc.willMove(toParent: nil)
                vc.view.removeFromSuperview()
                vc.removeFromParent()
            }
            call.resolve()
        }
    }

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

    private func applyInset() {
        guard let vc = host, let m = model else { return }
        let inset = m.inset
        leading?.constant = CGFloat(inset.left)
        vc.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 0, bottom: CGFloat(inset.bottom), right: 0)
    }
}
