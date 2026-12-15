import Foundation
import Capacitor
import SwiftUI

/// Pretraga kao nativni (SwiftUI) ekran; skrivanjem ostaje u memoriji (upit, rezultati, položaj).
@objc(LotusSearchPlugin)
public class LotusSearchPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusSearchPlugin"
    public let jsName = "LotusSearch"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<SrState>, ScreenRoot<SrState, SearchPage>>(
        self, keepAlive: true, make: { ScreenModel<SrState>() }, root: { m in ScreenRoot(model: m) { SearchPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
