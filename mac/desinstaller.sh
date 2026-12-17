#!/bin/bash
# Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
# Astra (Mac) : arrête Astra, retire le lancement automatique et l'appli. Le journal reste dans ~/Library/Logs/Astra.
# L'extension se retire depuis la page des extensions du navigateur.
set -u
AGENT="$HOME/Library/LaunchAgents/com.jules.astra.plist"
launchctl bootout "gui/$(id -u)/com.jules.astra" 2>/dev/null || true
for pid in $(pgrep -x Astra || true); do
  case "$(ps -o comm= -p "$pid")" in *Astra.app/Contents/MacOS/Astra) kill "$pid" ;; esac
done
rm -f "$AGENT"
rm -rf "$HOME/Applications/Astra.app"
echo "Astra est retiré (journal gardé : ~/Library/Logs/Astra)."
