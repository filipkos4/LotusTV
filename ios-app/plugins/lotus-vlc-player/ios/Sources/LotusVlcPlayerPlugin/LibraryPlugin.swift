import Foundation
import Capacitor
import SwiftUI

/// Biblioteka kao nativni (SwiftUI) ekran. JS: LotusLibrary.show/update/hide({ state }), događaj "action".
@objc(LotusLibraryPlugin)
public class LotusLibraryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusLibraryPlugin"
    public let jsName = "LotusLibrary"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<LbState>, ScreenRoot<LbState, LibraryPage>>(
        self, make: { ScreenModel<LbState>() }, root: { m in ScreenRoot(model: m) { LibraryPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
