#!/bin/bash
# Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
# Construit Astra.app (compagnon Mac) dans mac/build/. Rien à installer : le compilateur Swift des outils de développement d'Apple suffit.
set -euo pipefail
cd "$(dirname "$0")"
APP=build/Astra.app
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" build/tmp

FRAMEWORKS=(-framework AppKit -framework CoreAudio -framework CoreMediaIO -framework Network -framework Carbon)
for ARCH in arm64 x86_64; do
  swiftc -swift-version 5 -O -target "$ARCH-apple-macos13.0" Sources/*.swift "${FRAMEWORKS[@]}" -o "build/tmp/Astra-$ARCH" 2> build/tmp/erreurs-$ARCH.txt || { cat build/tmp/erreurs-$ARCH.txt; exit 1; }
done
lipo -create build/tmp/Astra-arm64 build/tmp/Astra-x86_64 -output "$APP/Contents/MacOS/Astra"
cp Info.plist "$APP/Contents/Info.plist"

# Icône
ICONSET=build/tmp/Astra.iconset && mkdir -p "$ICONSET"
for T in 16 32 128 256 512; do
  sips -z $T $T ressources/icone-1024.png --out "$ICONSET/icon_${T}x${T}.png" >/dev/null
  sips -z $((T*2)) $((T*2)) ressources/icone-1024.png --out "$ICONSET/icon_${T}x${T}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/Astra.icns"

codesign --force --deep --sign - "$APP" 2>/dev/null
rm -rf build/tmp
echo "OK : $(pwd)/$APP ($(lipo -archs "$APP/Contents/MacOS/Astra"))"
