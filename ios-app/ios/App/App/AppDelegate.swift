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
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ExternalAppsPlugin())
        webView?.allowsBackForwardNavigationGestures = true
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
