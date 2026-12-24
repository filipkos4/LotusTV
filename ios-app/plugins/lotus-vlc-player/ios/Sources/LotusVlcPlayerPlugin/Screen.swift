import Foundation
import UIKit
import SwiftUI
import Capacitor
import WebKit

// Zajedničko za nativne (SwiftUI) ekrane: Početna, Biblioteka, serija, Pretraga, izvori, Postavke.
// JS šalje stanje kao JSON (show/update/hide), ekran ga crta i javlja radnje događajem "action".

/// Prostor koji zauzimaju web bočna traka (iPad/Mac) i nativna donja traka (iPhone)
struct ScreenInset: Codable { var left: Double; var bottom: Double }

/// Stanje ekrana kako ga šalje JS
protocol ScreenState: Decodable { var inset: ScreenInset { get } }

/// Model koji `NativeScreen` može prikazati
protocol ScreenHostModel: AnyObject {
    var emit: (String, [String: Any]) -> Void { get set }
    var screenInset: ScreenInset? { get }
    func load(_ json: String)
    func setVisible(_ visible: Bool)
}

final class ScreenModel<S: ScreenState>: ObservableObject, ScreenHostModel {
    @Published var state: S?
    @Published var loadError: String?
    /// false dok je ekran skriven, ali čuvan (npr. vrtuljak na početnoj miruje)
    @Published var visible = true
    private(set) var version = 0
    var emit: (String, [String: Any]) -> Void = { _, _ in }

    var screenInset: ScreenInset? { state?.inset }
    func setVisible(_ v: Bool) { if visible != v { visible = v } }

    func load(_ json: String) {
        do {
            state = try JSONDecoder().decode(S.self, from: Data(json.utf8))
            loadError = nil
            version += 1
        } catch {
            loadError = "\(error)"
        }
    }

    func act(_ name: String, key: String? = nil, _ value: String? = nil) {
        var d: [String: Any] = ["name": name]
        if let k = key { d["key"] = k }
        if let v = value { d["value"] = v }
        emit("action", d)
    }

    /// Povuci za osvježavanje: javi aplikaciji i čekaj novo stanje (najviše `seconds`)
    @MainActor func refresh(seconds: Double = 10) async {
        let v = version
        act("refresh")
        for _ in 0..<Int(seconds * 4) {
            try? await Task.sleep(nanoseconds: 250_000_000)
            if version != v { break }
        }
    }
}

typealias DramaModel = ScreenModel<DrState>
typealias HomeModel = ScreenModel<HmState>
typealias LibraryModel = ScreenModel<LbState>
typealias PersonModel = ScreenModel<PsState>
typealias SearchModel = ScreenModel<SrState>
typealias StatsModel = ScreenModel<StState>
typealias WatchModel = ScreenModel<WtState>

/// Postavlja SwiftUI ekran preko web sadržaja (ispod nativne trake s karticama).
/// `keepAlive`: hide() samo sakrije ekran, pa povratkom ostaje isti položaj listanja.
final class NativeScreen<Model: ScreenHostModel, Root: View> {
    private weak var plugin: CAPPlugin?
    private let keepAlive: Bool
    private let make: () -> Model
    private let root: (Model) -> Root
    private(set) var host: UIHostingController<Root>?
    private(set) var model: Model?
    private var leading: NSLayoutConstraint?
    private var loadObserver: NSKeyValueObservation?

    init(_ plugin: CAPPlugin, keepAlive: Bool = false, make: @escaping () -> Model, root: @escaping (Model) -> Root) {
        self.plugin = plugin
        self.keepAlive = keepAlive
        self.make = make
        self.root = root
    }

    /// `configure` se zove i za novi i za već otvoreni ekran (npr. Postavke: otvorena stranica)
    func show(_ call: CAPPluginCall, configure: ((Model) -> Void)? = nil) {
        let json = call.getString("state") ?? "{}"
        DispatchQueue.main.async {
            guard let bridge = self.plugin?.bridge, let parent = bridge.viewController, let container = parent.view else {
                return call.reject("Nema prikaza")
            }
            if let vc = self.host, let m = self.model {
                m.load(json)
                configure?(m)
                m.setVisible(true)
                self.applyInset()
                if vc.view.isHidden || vc.view.alpha < 1 {
                    // povratak: ispod drugih nativnih ekrana koji su možda još otvoreni
                    self.insert(vc.view, in: container, web: bridge.webView)
                    if vc.view.isHidden { vc.view.alpha = 0 }
                    vc.view.isHidden = false
                    UIView.animate(withDuration: 0.18) { vc.view.alpha = 1 }
                }
                return call.resolve()
            }
            let m = self.make()
            m.emit = { [weak self] event, data in self?.plugin?.notifyListeners(event, data: data) }
            m.load(json)
            configure?(m)
            let vc = UIHostingController(rootView: self.root(m))
            vc.overrideUserInterfaceStyle = .dark
            vc.view.backgroundColor = UIColor(Lt.ink)
            vc.view.translatesAutoresizingMaskIntoConstraints = false
            vc.view.alpha = 0
            parent.addChild(vc)
            self.insert(vc.view, in: container, web: bridge.webView)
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

    func update(_ call: CAPPluginCall) {
        let json = call.getString("state") ?? "{}"
        DispatchQueue.main.async {
            self.model?.load(json)
            self.applyInset()
            call.resolve()
        }
    }

    func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.keepAlive, let vc = self.host {
                if !vc.view.isHidden {
                    self.model?.setVisible(false)
                    vc.view.endEditing(true)
                    vc.presentedViewController?.dismiss(animated: false)
                    UIView.animate(withDuration: 0.12, animations: { vc.view.alpha = 0 }) { _ in
                        // u međuvremenu je možda ponovno prikazan
                        if vc.view.alpha == 0 { vc.view.isHidden = true }
                    }
                }
            } else {
                self.remove(animated: true)
            }
            call.resolve()
        }
    }

    // MARK: Pomoćno

    /// view glavnog ekrana je sam WebView: ekran ide iznad web sadržaja, a ispod nativne
    /// trake s karticama (ona je dodana kasnije, pa ostaje na vrhu)
    private func insert(_ v: UIView, in container: UIView, web: WKWebView?) {
        if let web = web, web.scrollView.superview === container {
            container.insertSubview(v, aboveSubview: web.scrollView)
        } else if v.superview == nil {
            if let bar = container.subviews.first(where: { String(describing: type(of: $0)).contains("TabBar") }) {
                container.insertSubview(v, belowSubview: bar)
            } else {
                container.addSubview(v)
            }
        }
    }

    private func applyInset() {
        guard let vc = host, let inset = model?.screenInset else { return }
        leading?.constant = CGFloat(inset.left)
        vc.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 0, bottom: CGFloat(inset.bottom), right: 0)
    }

    /// Ponovno učitavanje web stranice: stari JS više ne upravlja ekranom, pa ga skini.
    private func watchReloads() {
        guard loadObserver == nil, let web = plugin?.bridge?.webView else { return }
        loadObserver = web.observe(\.isLoading, options: [.new]) { [weak self] web, _ in
            guard web.isLoading else { return }
            DispatchQueue.main.async { self?.remove(animated: false) }
        }
    }

    private func remove(animated: Bool) {
        guard let vc = host else { return }
        host = nil
        model = nil
        leading = nil
        vc.view.endEditing(true)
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
}

/// Metode koje JS zove na svakom nativnom ekranu
let screenMethods: [CAPPluginMethod] = [
    CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
]

/// Korijen ekrana: stranica kad stigne stanje, inače učitavanje ili greška prikaza
struct ScreenRoot<S: ScreenState, Page: View>: View {
    @ObservedObject var model: ScreenModel<S>
    let page: (S) -> Page

    var body: some View {
        Group {
            if let s = model.state {
                page(s)
            } else {
                ZStack {
                    Lt.ink.ignoresSafeArea()
                    if let e = model.loadError {
                        Text("Greška prikaza: \(e)").font(.footnote).foregroundColor(.secondary).padding()
                    } else {
                        ProgressView()
                    }
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
