import Foundation
import Capacitor
import SwiftUI

/// Početna kao nativni (SwiftUI) ekran; skrivanjem ostaje u memoriji, pa je povratkom sve na istom mjestu.
@objc(LotusHomePlugin)
public class LotusHomePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LotusHomePlugin"
    public let jsName = "LotusHome"
    public let pluginMethods: [CAPPluginMethod] = screenMethods
    private lazy var screen = NativeScreen<ScreenModel<HmState>, ScreenRoot<HmState, HomePage>>(
        self, keepAlive: true, make: { ScreenModel<HmState>() }, root: { m in ScreenRoot(model: m) { HomePage(model: m, s: $0) } })

    override public func load() {
        // plakati se često ponavljaju (redovi, serije): veća priručna memorija za slike
        let cache = URLCache.shared
        if cache.memoryCapacity < 64 * 1024 * 1024 { cache.memoryCapacity = 64 * 1024 * 1024 }
        if cache.diskCapacity < 512 * 1024 * 1024 { cache.diskCapacity = 512 * 1024 * 1024 }
    }

    @objc func show(_ call: CAPPluginCall) { screen.show(call) }
    @objc func update(_ call: CAPPluginCall) { screen.update(call) }
    @objc func hide(_ call: CAPPluginCall) { screen.hide(call) }
}
