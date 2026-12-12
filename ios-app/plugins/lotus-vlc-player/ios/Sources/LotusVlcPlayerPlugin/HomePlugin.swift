import Foundation
import UIKit
import SwiftUI
import Capacitor

/// Capacitor plugin: početna kao pravi iOS (SwiftUI) ekran.
/// JS: LotusHome.show({ state }), update({ state }), hide(). Događaj: "action" { name, value? }.
/// Kad se početna sakrije (odlazak na seriju), ekran ostaje u memoriji: povratkom je
/// sve na istom mjestu, kao u pravoj iOS aplikaciji.
@objc(LotusHomePlugin)
public class LotusHomePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusHomePlugin"
    public let jsName = "LotusHome"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
    ]

    private var host: UIHostingController<HomeRoot>?
    private var model: HomeModel?
    private var leading: NSLayoutConstraint?
    private var loadObserver: NSKeyValueObservation?

    override public func load() {
        // plakati se često ponavljaju (redovi, serije): veća priručna memorija za slike
        let cache = URLCache.shared
        if cache.memoryCapacity < 64 * 1024 * 1024 { cache.memoryCapacity = 64 * 1024 * 1024 }
        if cache.diskCapacity < 512 * 1024 * 1024 { cache.diskCapacity = 512 * 1024 * 1024 }
    }

    /// Ponovno učitavanje web stranice: stari JS više ne upravlja ekranom, pa ga skini.
    private func watchReloads() {
        guard loadObserver == nil, let web = bridge?.webView else { return }
        loadObserver = web.observe(\.isLoading, options: [.new]) { [weak self] web, _ in
            guard web.isLoading else { return }
            DispatchQueue.main.async { self?.removeHost() }
        }
    }

    private func removeHost() {
        guard let vc = host else { return }
        host = nil
        model = nil
        leading = nil
        vc.presentedViewController?.dismiss(animated: false)
        vc.willMove(toParent: nil)
        vc.view.removeFromSuperview()
        vc.removeFromParent()
    }

    @objc func show(_ call: CAPPluginCall) {
        let json = call.getString("state") ?? "{}"
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, let container = parent.view else {
                return call.reject("Nema prikaza")
            }
            if let vc = self.host, let m = self.model {
                // povratak na početnu: isti ekran, isti položaj listanja
                m.load(json)
                m.visible = true
                self.applyInset()
                // ispod ostalih nativnih ekrana koji su možda još otvoreni, iznad weba
                if let web = self.bridge?.webView, web.scrollView.superview === container {
                    container.insertSubview(vc.view, aboveSubview: web.scrollView)
                }
                if vc.view.isHidden { vc.view.alpha = 0 }
                vc.view.isHidden = false
                // i kad se skrivanje još animira
                if vc.view.alpha < 1 { UIView.animate(withDuration: 0.18) { vc.view.alpha = 1 } }
                return call.resolve()
            }
            let m = HomeModel()
            m.emit = { [weak self] event, data in self?.notifyListeners(event, data: data) }
            m.load(json)
            let vc = UIHostingController(rootView: HomeRoot(model: m))
            vc.overrideUserInterfaceStyle = .dark
            vc.view.backgroundColor = .black
            vc.view.translatesAutoresizingMaskIntoConstraints = false
            vc.view.alpha = 0
            parent.addChild(vc)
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

    /// Sakrij, ali zadrži ekran (i položaj listanja) za povratak.
    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.host, !vc.view.isHidden else { return call.resolve() }
            self.model?.visible = false
            vc.presentedViewController?.dismiss(animated: false)
            UIView.animate(withDuration: 0.12, animations: { vc.view.alpha = 0 }) { _ in
                // u međuvremenu je možda ponovno prikazan
                if vc.view.alpha == 0 { vc.view.isHidden = true }
            }
            call.resolve()
        }
    }

    private func applyInset() {
        guard let vc = host, let inset = model?.state?.inset else { return }
        leading?.constant = CGFloat(inset.left)
        vc.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 0, bottom: CGFloat(inset.bottom), right: 0)
    }
}
