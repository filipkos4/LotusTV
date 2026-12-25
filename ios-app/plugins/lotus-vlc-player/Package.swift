// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LotusVlcPlayer",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "LotusVlcPlayer", targets: ["LotusVlcPlayerPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", "8.0.0"..<"9.0.0"),
        // VLCKit 3.6 (MobileVLCKit) kao Swift paket
        .package(url: "https://github.com/tylerjonesio/vlckit-spm", exact: "3.6.0")
    ],
    targets: [
        .target(
            name: "LotusVlcPlayerPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "VLCKitSPM", package: "vlckit-spm", condition: .when(platforms: [.iOS]))
            ],
            path: "ios/Sources/LotusVlcPlayerPlugin"
        )
    ]
)
