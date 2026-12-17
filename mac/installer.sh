#!/bin/bash
# Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
# Astra (Mac) : construit l'appli, la copie dans ~/Applications et la lance à chaque ouverture de session.
#   bash mac/installer.sh            installe et lance
#   bash mac/installer.sh --essai    montre ce qui serait fait, sans rien changer
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/Applications/Astra.app"
AGENT="$HOME/Library/LaunchAgents/com.jules.astra.plist"
ESSAI=0; [ "${1:-}" = "--essai" ] && ESSAI=1
faire() { if [ $ESSAI = 1 ]; then echo "  (essai) $*"; else "$@"; fi; }

echo "1. Construction"
bash "$ICI/build.sh"

echo "2. Arrêt d'un Astra déjà lancé"
faire launchctl bootout "gui/$(id -u)/com.jules.astra" 2>/dev/null || true
for pid in $(pgrep -x Astra || true); do
  chemin="$(ps -o comm= -p "$pid" || true)"
  case "$chemin" in *Astra.app/Contents/MacOS/Astra) faire kill "$pid" ;; esac
done

echo "3. Copie dans $DEST"
faire mkdir -p "$HOME/Applications"
faire rm -rf "$DEST"
faire cp -R "$ICI/build/Astra.app" "$DEST"

echo "4. Lancement à l'ouverture de session ($AGENT)"
if [ $ESSAI = 0 ]; then
  mkdir -p "$(dirname "$AGENT")"
  cat > "$AGENT" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.jules.astra</string>
  <key>ProgramArguments</key><array><string>$DEST/Contents/MacOS/Astra</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>LimitLoadToSessionType</key><string>Aqua</string>
  <key>ProcessType</key><string>Interactive</string>
</dict>
</plist>
PLIST
  plutil -lint "$AGENT" >/dev/null
else
  echo "  (essai) écrire $AGENT"
fi
faire launchctl bootstrap "gui/$(id -u)" "$AGENT"

if [ $ESSAI = 0 ]; then
  sleep 1
  if pgrep -x Astra >/dev/null; then echo "Astra tourne : bouclier dans la barre des menus."; else echo "Astra ne s'est pas lancé : regarde ~/Library/Logs/Astra/astra.log"; exit 1; fi
fi
echo
echo "Reste l'extension (une seule fois par navigateur) :"
echo "  Dia : dia://extensions · Chrome : chrome://extensions · Edge : edge://extensions · Brave : brave://extensions"
echo "  → Mode développeur → « Charger l'extension non empaquetée » → dossier $(cd "$ICI/.." && pwd)/extension"
