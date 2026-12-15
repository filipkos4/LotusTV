import Foundation
import Capacitor
import SwiftUI

/// Stranica serije kao nativni (SwiftUI) ekran. JS: LotusDrama.show/update/hide({ state }), događaj "action".
@objc(LotusDramaPlugin)
public class LotusDramaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusDramaPlugin"
    public let jsName = "LotusDrama"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<DrState>, ScreenRoot<DrState, DramaPage>>(
        self, make: { ScreenModel<DrState>() }, root: { m in ScreenRoot(model: m) { DramaPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
