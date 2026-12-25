#!/bin/bash
# Mac aplikacija (Mac Catalyst): LotusTV.app s lokalnim (ad-hoc) potpisom.
# Prije ovoga: npm run build, pa u ios-app: npm ci && npx cap sync ios
# Uporaba: ios-app/mac/build.sh <radna mapa>  ->  <radna mapa>/LotusTV-Mac.zip
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$1"; W="$(cd "$1" && pwd)"
CAP="$(node -p "require('$HERE/package.json').dependencies['@capacitor/ios']")"
DEST='generic/platform=macOS,variant=Mac Catalyst'
run() { xcodebuild "$@" > "$W/log.txt" 2>&1 || { grep -E "error:" "$W/log.txt" | sort -u | head -40; tail -30 "$W/log.txt"; exit 1; }; }

# 1. Gotovi Capacitor paket nema Mac izvedbu, pa se gradi iz izvornog koda
PKG="$W/capacitor-swift-pm"
if [ ! -f "$PKG/$CAP" ]; then
  rm -rf "$W/capsrc" "$PKG"
  git -c advice.detachedHead=false clone -q --depth 1 -b "$CAP" https://github.com/ionic-team/capacitor.git "$W/capsrc"
  run -workspace "$W/capsrc/ios/Capacitor/Capacitor.xcworkspace" -scheme Capacitor -configuration Release \
    -destination "$DEST" -derivedDataPath "$W/capbuild" BUILD_LIBRARY_FOR_DISTRIBUTION=YES CODE_SIGNING_ALLOWED=NO build
  mkdir -p "$PKG"
  for f in Capacitor Cordova; do
    xcodebuild -create-xcframework -framework "$W/capbuild/Build/Products/Release-maccatalyst/$f.framework" -output "$PKG/$f.xcframework" > /dev/null
  done
  cat > "$PKG/Package.swift" <<'P'
// swift-tools-version:5.9
import PackageDescription
let package = Package(
    name: "capacitor-swift-pm",
    products: [
        .library(name: "Capacitor", targets: ["Capacitor"]),
        .library(name: "Cordova", targets: ["Cordova"])
    ],
    targets: [
        .binaryTarget(name: "Capacitor", path: "Capacitor.xcframework"),
        .binaryTarget(name: "Cordova", path: "Cordova.xcframework")
    ]
)
P
  touch "$PKG/$CAP"
fi

# 2. Kopija projekta u kojoj svi paketi koriste taj Capacitor (izvorne datoteke ostaju netaknute)
rm -rf "$W/ios-app"
rsync -a --exclude build --exclude mac "$HERE/" "$W/ios-app/"
for p in "$W/ios-app/ios/App/CapApp-SPM" "$W/ios-app/plugins/lotus-vlc-player" "$W/ios-app/node_modules/@capacitor/haptics" "$W/ios-app/node_modules/@capacitor/local-notifications"; do
  sed -i '' -E "s#\.package\(url: \"https://github.com/ionic-team/capacitor-swift-pm.git\"[^)]*\)#.package(name: \"capacitor-swift-pm\", path: \"$PKG\")#" "$p/Package.swift"
  grep -q "$PKG" "$p/Package.swift" || { echo "Nije zamijenjen Capacitor u $p"; exit 1; }
done
sed -i '' -E 's/^([[:space:]]*)TARGETED_DEVICE_FAMILY = .*/\1TARGETED_DEVICE_FAMILY = "1,2,6"; SUPPORTS_MACCATALYST = YES; DERIVE_MACCATALYST_PRODUCT_BUNDLE_IDENTIFIER = NO;/' "$W/ios-app/ios/App/App.xcodeproj/project.pbxproj"

# 3. Aplikacija
run -project "$W/ios-app/ios/App/App.xcodeproj" -scheme App -configuration Release -destination "$DEST" \
  -derivedDataPath "$W/build" \
  MACOSX_DEPLOYMENT_TARGET=13.0 CODE_SIGNING_ALLOWED=NO build
rm -rf "$W/LotusTV.app" "$W/LotusTV-Mac.zip"
cp -R "$W/build/Build/Products/Release-maccatalyst/App.app" "$W/LotusTV.app"
codesign --force --deep --sign - "$W/LotusTV.app"
codesign --verify --deep --strict "$W/LotusTV.app"
ditto -c -k --keepParent "$W/LotusTV.app" "$W/LotusTV-Mac.zip"
ls -lh "$W/LotusTV-Mac.zip"
