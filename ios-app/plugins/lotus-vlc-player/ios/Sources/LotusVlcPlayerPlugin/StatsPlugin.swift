import Foundation
import Capacitor
import SwiftUI

/// Statistika gledanja kao nativni (SwiftUI) ekran.
@objc(LotusStatsPlugin)
public class LotusStatsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusStatsPlugin"
    public let jsName = "LotusStats"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<StState>, ScreenRoot<StState, StatsPage>>(
        self, make: { ScreenModel<StState>() }, root: { m in ScreenRoot(model: m) { StatsPage(model: m, s: $0) } })

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
