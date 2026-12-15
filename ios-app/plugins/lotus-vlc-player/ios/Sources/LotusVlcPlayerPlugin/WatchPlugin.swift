import Foundation
import Capacitor
import SwiftUI

/// Odabir izvora (stranica gledanja) kao nativni (SwiftUI) ekran.
@objc(LotusWatchPlugin)
public class LotusWatchPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusWatchPlugin"
    public let jsName = "LotusWatch"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<WtState>, ScreenRoot<WtState, WatchPage>>(
        self, make: { ScreenModel<WtState>() }, root: { m in ScreenRoot(model: m) { WatchPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
