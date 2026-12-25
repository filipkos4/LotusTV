import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        // pokrenuta povratnim linkom (npr. iz Infusea): stranica ga pročita čim se učita
        MainViewController.launchCallback = connectionOptions.urlContexts.first { $0.url.scheme == "lotustv" }?.url.absoluteString
        #if targetEnvironment(macCatalyst)
        windowScene.title = "LotusTV"
        windowScene.titlebar?.titleVisibility = .hidden
        windowScene.titlebar?.toolbar = nil
        windowScene.titlebar?.separatorStyle = .none
        windowScene.sizeRestrictions?.minimumSize = CGSize(width: 900, height: 620)
        #endif
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for c in URLContexts where c.url.scheme == "lotustv" {
            (window?.rootViewController as? MainViewController)?.deliverCallback(c.url.absoluteString)
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
