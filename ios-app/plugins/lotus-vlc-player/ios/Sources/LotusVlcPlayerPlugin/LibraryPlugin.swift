import Foundation
import UIKit
import SwiftUI
import Capacitor

/// Capacitor plugin: Biblioteka kao pravi iOS (SwiftUI) ekran.
/// JS: LotusLibrary.show({ state }), update({ state }), hide().
/// Događaj prema aplikaciji: "action" { name, key?, value? }. JS radi sve promjene i šalje novo stanje.
@objc(LotusLibraryPlugin)
public class LotusLibraryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusLibraryPlugin"
    public let jsName = "LotusLibrary"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
    ]

    private var host: UIHostingController<LibraryRoot>?
    private var model: LibraryModel?
    private var leading: NSLayoutConstraint?
    private var loadObserver: NSKeyValueObservation?

    /// Ponovno učitavanje web stranice: stari JS više ne može sakriti ekran, pa ga skini sam.
    private func watchReloads() {
        guard loadObserver == nil, let web = bridge?.webView else { return }
        loadObserver = web.observe(\.isLoading, options: [.new]) { [weak self] web, _ in
            guard web.isLoading else { return }
            DispatchQueue.main.async { self?.removeHost(animated: false) }
        }
    }

    private func removeHost(animated: Bool) {
        guard let vc = host else { return }
        host = nil
        model = nil
        leading = nil
        vc.presentedViewController?.dismiss(animated: false)
        let done = {
            vc.willMove(toParent: nil)
            vc.view.removeFromSuperview()
            vc.removeFromParent()
        }
        if animated {
            UIView.animate(withDuration: 0.12, animations: { vc.view.alpha = 0 }) { _ in done() }
        } else {
            done()
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        let json = call.getString("state") ?? "{}"
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, let container = parent.view else {
                return call.reject("Nema prikaza")
            }
            if let m = self.model, self.host != nil {
                m.load(json)
                self.applyInset()
                return call.resolve()
            }
            let m = LibraryModel()
            m.emit = { [weak self] event, data in self?.notifyListeners(event, data: data) }
            m.load(json)
            let vc = UIHostingController(rootView: LibraryRoot(model: m))
            vc.overrideUserInterfaceStyle = .dark
            vc.view.backgroundColor = .black
            vc.view.translatesAutoresizingMaskIntoConstraints = false
            vc.view.alpha = 0
            parent.addChild(vc)
            // iznad web sadržaja, ispod nativne trake s karticama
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
            self.watchReloads()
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
            self.removeHost(animated: true)
            call.resolve()
        }
    }

    private func applyInset() {
        guard let vc = host, let inset = model?.state?.inset else { return }
        leading?.constant = CGFloat(inset.left)
        vc.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 0, bottom: CGFloat(inset.bottom), right: 0)
    }
}
