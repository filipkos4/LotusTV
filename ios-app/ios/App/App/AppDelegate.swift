import UIKit
import Capacitor
import AVFoundation
import WebKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Zvuk videa radi i kad je iPhone na tihom načinu, a slika-u-slici radi u pozadini
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}


// MARK: - LotusTV

/// Glavni ekran: Capacitor WebView s gestom za povratak i dodatkom za vanjske playere.
class MainViewController: CAPBridgeViewController {
    /// lotustv:// link kojim je aplikacija pokrenuta (povratak iz Infusea)
    static var launchCallback: String?

    private static func js(_ s: String) -> String {
        (try? JSONEncoder().encode(s)).flatMap { String(data: $0, encoding: .utf8) } ?? "null"
    }

    /// Povratni link stranici: window.__lotusCallback + događaj "lotus:callback"
    func deliverCallback(_ url: String) {
        webView?.evaluateJavaScript("window.__lotusCallback=\(Self.js(url));window.dispatchEvent(new Event('lotus:callback'))")
    }

    override open func capacitorDidLoad() {
        if let u = Self.launchCallback {
            Self.launchCallback = nil
            webView?.configuration.userContentController.addUserScript(
                WKUserScript(source: "window.__lotusCallback=\(Self.js(u))", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        #if targetEnvironment(macCatalyst)
        // Mac nema VLC player: stranica zna da pušta u Infuseu
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: "window.__lotusMac=true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        bridge?.registerPluginInstance(ExternalAppsPlugin())
        bridge?.registerPluginInstance(TabBarPlugin())
        webView?.allowsBackForwardNavigationGestures = true
        // dugi pritisak otvara naš izbornik, ne Safarijev pregled poveznice
        webView?.allowsLinkPreview = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
    }
}

/// Linkovi poput vlc-x-callback:// i infuse:// otvaraju odgovarajuću aplikaciju (VLC, Infuse).
/// Sve ostalo (http/https, capacitor://) Capacitor obrađuje kao inače.
@objc(ExternalAppsPlugin)
public class ExternalAppsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ExternalAppsPlugin"
    public let jsName = "ExternalApps"
    public let pluginMethods: [CAPPluginMethod] = []

    private let internalSchemes: Set<String> = ["http", "https", "capacitor", "about", "data", "blob", "file"]

    override public func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else { return nil }
        if internalSchemes.contains(scheme) { return nil }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { ok in
                if !ok {
                    // Aplikacija nije instalirana: otvori je u App Storeu
                    let store = scheme.hasPrefix("vlc")
                        ? "https://apps.apple.com/app/vlc-media-player/id650377962"
                        : "https://apps.apple.com/app/infuse-video-player/id1136220934"
                    if let u = URL(string: store) { UIApplication.shared.open(u) }
                }
            }
        }
        return true
    }
}


// MARK: - Nativna donja traka (Liquid Glass na iOS 26, zamućeno staklo na starijim)

/// JS: TabBar.configure({ items, selected }), TabBar.select({ index }), TabBar.setHidden({ hidden }); događaj "select".
@objc(TabBarPlugin)
public class TabBarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TabBarPlugin"
    public let jsName = "TabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setHidden", returnType: CAPPluginReturnPromise),
    ]
    private var bar: GlassTabBar?

    @objc func configure(_ call: CAPPluginCall) {
        let raw = (call.options["items"] as? [Any]) ?? []
        let items: [GlassTabBar.Item] = raw.compactMap { v in
            guard let o = v as? [String: Any] else { return nil }
            return GlassTabBar.Item(
                title: o["label"] as? String ?? "",
                symbol: o["symbol"] as? String ?? "circle",
                activeSymbol: o["activeSymbol"] as? String
            )
        }
        let selected = call.getInt("selected") ?? -1
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController?.view else { return call.reject("Nema prikaza") }
            if self.bar == nil {
                let b = GlassTabBar()
                b.onSelect = { [weak self] i in self?.notifyListeners("select", data: ["index": i]) }
                b.translatesAutoresizingMaskIntoConstraints = false
                host.addSubview(b)
                let full = b.widthAnchor.constraint(equalTo: host.widthAnchor, constant: -32)
                full.priority = .defaultHigh
                NSLayoutConstraint.activate([
                    b.centerXAnchor.constraint(equalTo: host.centerXAnchor),
                    b.widthAnchor.constraint(lessThanOrEqualToConstant: 448),
                    full,
                    b.height,
                    b.bottomAnchor.constraint(equalTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -2),
                ])
                self.bar = b
            }
            self.bar?.setItems(items, selected: selected)
            call.resolve()
        }
    }

    @objc func select(_ call: CAPPluginCall) {
        let i = call.getInt("index") ?? -1
        DispatchQueue.main.async {
            self.bar?.select(i, animated: true)
            call.resolve()
        }
    }

    @objc func setHidden(_ call: CAPPluginCall) {
        let hidden = call.getBool("hidden") ?? false
        DispatchQueue.main.async {
            self.bar?.setHidden(hidden)
            call.resolve()
        }
    }
}

final class GlassTabBar: UIView {
    struct Item {
        let title: String
        let symbol: String
        let activeSymbol: String?
    }

    var onSelect: ((Int) -> Void)?
    private let effectView = UIVisualEffectView()
    private let lens = UIView()
    private let stack = UIStackView()
    private(set) lazy var height = heightAnchor.constraint(equalToConstant: 66)
    /// vodoravni iPhone: niža traka, naziv uz ikonu
    private var compact: Bool { traitCollection.verticalSizeClass == .compact }
    private var buttons: [UIButton] = []
    private var items: [Item] = []
    private var selected = -1
    private var lastBounds = CGRect.zero
    private var isHiddenBar = false
    private let haptic = UISelectionFeedbackGenerator()

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.35
        layer.shadowRadius = 18
        layer.shadowOffset = CGSize(width: 0, height: 8)

        effectView.translatesAutoresizingMaskIntoConstraints = false
        effectView.clipsToBounds = true
        effectView.layer.cornerCurve = .continuous
        addSubview(effectView)
        NSLayoutConstraint.activate([
            effectView.leadingAnchor.constraint(equalTo: leadingAnchor),
            effectView.trailingAnchor.constraint(equalTo: trailingAnchor),
            effectView.topAnchor.constraint(equalTo: topAnchor),
            effectView.bottomAnchor.constraint(equalTo: bottomAnchor),
        ])
        applyMaterial()

        lens.backgroundColor = UIColor.white.withAlphaComponent(0.16)
        lens.layer.borderColor = UIColor.white.withAlphaComponent(0.2).cgColor
        lens.layer.borderWidth = 0.5
        lens.layer.cornerCurve = .continuous
        lens.alpha = 0
        lens.isUserInteractionEnabled = false
        effectView.contentView.addSubview(lens)

        stack.axis = .horizontal
        stack.distribution = .fillEqually
        stack.translatesAutoresizingMaskIntoConstraints = false
        effectView.contentView.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: effectView.contentView.leadingAnchor, constant: 6),
            stack.trailingAnchor.constraint(equalTo: effectView.contentView.trailingAnchor, constant: -6),
            stack.topAnchor.constraint(equalTo: effectView.contentView.topAnchor, constant: 6),
            stack.bottomAnchor.constraint(equalTo: effectView.contentView.bottomAnchor, constant: -6),
        ])
        haptic.prepare()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) nije podržan") }

    private func applyMaterial() {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            // pravi Liquid Glass iz iOS-a 26
            let glass = UIGlassEffect()
            glass.isInteractive = true
            effectView.effect = glass
            return
        }
        #endif
        effectView.effect = UIBlurEffect(style: .systemChromeMaterialDark)
        effectView.layer.borderColor = UIColor.white.withAlphaComponent(0.14).cgColor
        effectView.layer.borderWidth = 0.5
    }

    func setItems(_ new: [Item], selected: Int) {
        if new.map(\.title) != items.map(\.title) || new.map(\.symbol) != items.map(\.symbol) {
            items = new
            buttons.forEach { $0.removeFromSuperview() }
            buttons = new.indices.map(makeButton)
            buttons.forEach(stack.addArrangedSubview)
            self.selected = -2
        }
        select(selected, animated: false)
    }

    private func makeButton(_ i: Int) -> UIButton {
        var c = UIButton.Configuration.plain()
        c.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: 19, weight: .semibold)
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
            var out = incoming
            out.font = UIFont.systemFont(ofSize: 10.5, weight: .semibold)
            return out
        }
        let b = UIButton(configuration: c)
        b.tag = i
        b.accessibilityLabel = items[i].title
        b.addTarget(self, action: #selector(tapped(_:)), for: .touchUpInside)
        b.addTarget(self, action: #selector(pressDown(_:)), for: [.touchDown, .touchDragEnter])
        b.addTarget(self, action: #selector(pressUp(_:)), for: [.touchUpInside, .touchUpOutside, .touchCancel, .touchDragExit])
        return b
    }

    func select(_ i: Int, animated: Bool) {
        guard i != selected else { return }
        selected = i
        for (k, b) in buttons.enumerated() {
            let on = k == i
            var c = b.configuration
            c?.title = items[k].title
            c?.image = UIImage(systemName: on ? (items[k].activeSymbol ?? items[k].symbol) : items[k].symbol)
            c?.imagePlacement = compact ? .leading : .top
            c?.imagePadding = compact ? 7 : 3
            c?.contentInsets = compact ? .zero : NSDirectionalEdgeInsets(top: 5, leading: 0, bottom: 4, trailing: 0)
            c?.baseForegroundColor = on ? .white : UIColor.white.withAlphaComponent(0.62)
            b.configuration = c
            b.accessibilityTraits = on ? [.button, .selected] : [.button]
        }
        placeLens(animated: animated)
    }

    private func placeLens(animated: Bool) {
        guard selected >= 0, selected < buttons.count else {
            UIView.animate(withDuration: animated ? 0.2 : 0) { self.lens.alpha = 0 }
            return
        }
        effectView.contentView.layoutIfNeeded()
        let f = stack.convert(buttons[selected].frame, to: effectView.contentView).insetBy(dx: 1, dy: 0)
        let apply = {
            self.lens.frame = f
            self.lens.layer.cornerRadius = f.height / 2
            self.lens.alpha = 1
        }
        if animated && lens.alpha > 0 {
            UIView.animate(withDuration: 0.5, delay: 0, usingSpringWithDamping: 0.72, initialSpringVelocity: 0.3,
                           options: [.allowUserInteraction, .beginFromCurrentState], animations: apply)
        } else {
            UIView.performWithoutAnimation(apply)
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        effectView.layer.cornerRadius = bounds.height / 2
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: bounds.height / 2).cgPath
        if bounds != lastBounds {
            lastBounds = bounds
            placeLens(animated: false)
        }
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        guard previous?.verticalSizeClass != traitCollection.verticalSizeClass else { return }
        height.constant = compact ? 48 : 66
        let i = selected
        selected = -2
        select(i, animated: false)
    }

    @objc private func pressDown(_ b: UIButton) {
        UIView.animate(withDuration: 0.12) { b.transform = CGAffineTransform(scaleX: 0.88, y: 0.88) }
    }

    @objc private func pressUp(_ b: UIButton) {
        UIView.animate(withDuration: 0.35, delay: 0, usingSpringWithDamping: 0.5, initialSpringVelocity: 0.6,
                       options: [.allowUserInteraction]) { b.transform = .identity }
    }

    @objc private func tapped(_ b: UIButton) {
        haptic.selectionChanged()
        select(b.tag, animated: true)
        onSelect?(b.tag)
    }

    func setHidden(_ hidden: Bool) {
        guard hidden != isHiddenBar else { return }
        isHiddenBar = hidden
        isUserInteractionEnabled = !hidden
        UIView.animate(withDuration: 0.3, delay: 0, options: [.beginFromCurrentState]) {
            self.alpha = hidden ? 0 : 1
            self.transform = hidden ? CGAffineTransform(translationX: 0, y: 24) : .identity
        }
    }
}
