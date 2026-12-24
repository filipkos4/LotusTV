import Foundation
import Capacitor
import SwiftUI

/// Stranica glumca kao nativni (SwiftUI) ekran; skrivanjem ostaje u memoriji (položaj pri povratku sa serije).
@objc(LotusPersonPlugin)
public class LotusPersonPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusPersonPlugin"
    public let jsName = "LotusPerson"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<PsState>, ScreenRoot<PsState, PersonPage>>(
        self, keepAlive: true, make: { ScreenModel<PsState>() }, root: { m in ScreenRoot(model: m) { PersonPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
