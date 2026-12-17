#!/bin/bash
# Essais du compagnon Mac sans vrai appel :
#  1. le panneau d'alerte est au niveau « économiseur d'écran » (1000, au-dessus de Zoom en plein écran) et ne prend pas le focus ;
#  2. Zoom simulé + saisie sécurisée (comme un champ mot de passe d'une appli) → panneau affiché, puis retiré ;
#  3. réglage « Pages d'identifiants » coupé dans l'extension connectée → pas de panneau ; actif → panneau.
# bash tests/compagnon-mac.sh   (Astra ne doit pas déjà tourner)
set -u
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
ASTRA="$RACINE/mac/build/Astra.app/Contents/MacOS/Astra"
PREUVES="$RACINE/project-docs/qa/preuves"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
ok=0; ko=0
verifier() { if [ "$2" = 1 ]; then echo "✅ $1 ${3:-}"; ok=$((ok+1)); else echo "❌ $1 ${3:-}"; ko=$((ko+1)); fi; }
[ -x "$ASTRA" ] || { echo "Construis d'abord : bash mac/build.sh"; exit 2; }
pgrep -x Astra >/dev/null && { echo "Astra tourne déjà : quitte-le avant les essais."; exit 2; }
mkdir -p "$PREUVES"

calque() { swift -e 'import CoreGraphics; let l = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]]; for w in l where (w[kCGWindowOwnerName as String] as? String) == "Astra" { print(w[kCGWindowLayer as String] ?? -1) }' 2>/dev/null | head -1; }
devant() { lsappinfo info -only bundleid "$(lsappinfo front)" | sed 's/.*=//'; }

# 1. Panneau de test
avant="$(devant)"
"$ASTRA" --test-alerte --sans-barre > "$TMP/test.txt" 2>&1 & P=$!
sleep 1.5
c="$(calque)"; pendant="$(devant)"
W="$(grep -o 'fenetre:[0-9]*' "$TMP/test.txt" | head -1 | cut -d: -f2)"
[ -n "$W" ] && screencapture -x -o -l "$W" "$PREUVES/8-panneau-mac.png" 2>/dev/null
kill $P 2>/dev/null; wait $P 2>/dev/null
verifier "Panneau affiché" "$([ -n "$W" ] && echo 1)" "(fenêtre $W)"
verifier "Panneau au niveau 1000 ou plus (au-dessus du plein écran)" "$([ "${c:-0}" -ge 1000 ] 2>/dev/null && echo 1)" "(calque $c)"
if [ "$avant" = "com.apple.loginwindow" ] || [ -z "$avant" ]; then
  echo "ℹ️  Focus non vérifié : écran verrouillé ou aucune appli au premier plan ($avant)"
else
  verifier "Le panneau ne prend pas le focus" "$([ "$avant" = "$pendant" ] && echo 1)" "($avant → $pendant)"
fi

# 2. Zoom simulé + saisie sécurisée
cat > "$TMP/main.swift" <<'SW'
import Carbon
import Foundation
EnableSecureEventInput(); Thread.sleep(forTimeInterval: 2.5); DisableSecureEventInput()
SW
swiftc "$TMP/main.swift" -o "$TMP/saisie" 2>/dev/null
LOG="$TMP/astra.log"
"$ASTRA" --simuler-zoom --sans-barre --debug > "$LOG" 2>&1 & P=$!
sleep 1
"$TMP/saisie" & S=$!
sleep 1
W="$(grep -o 'fenetre:[0-9]*' "$LOG" | tail -1 | cut -d: -f2)"
[ -n "$W" ] && screencapture -x -o -l "$W" "$PREUVES/9-panneau-mac-saisie.png" 2>/dev/null
wait $S; sleep 0.6
kill $P 2>/dev/null; wait $P 2>/dev/null
verifier "Zoom + saisie sécurisée : panneau affiché" "$(grep -q 'alerte affichée' "$LOG" && echo 1)" "$(grep -o 'alerte affichée : [^[]*' "$LOG" | head -1 | cut -c1-90)"
verifier "Fin de la saisie sécurisée : panneau retiré" "$(grep -q 'alerte retirée' "$LOG" && echo 1)"

# 3. Réglage « Pages d'identifiants » de l'extension (client qui se présente comme l'extension)
for reglage in false true; do
  LOG="$TMP/astra-$reglage.log"
  "$ASTRA" --simuler-zoom --sans-barre --debug > "$LOG" 2>&1 & P=$!
  sleep 1
  node "$RACINE/tests/client-extension.cjs" "{\"t\":\"etat\",\"appels\":[],\"pageSensible\":false,\"identifiants\":$reglage}" 4500 > "$TMP/client-$reglage.txt" 2>&1 & C=$!
  sleep 1
  "$TMP/saisie" & S=$!
  wait $S; sleep 0.6
  kill $P 2>/dev/null; wait $P 2>/dev/null; wait $C 2>/dev/null
  connecte="$(grep -q 'extension connectée' "$LOG" && echo 1)"
  if [ "$reglage" = false ]; then
    verifier "Extension connectée, « Pages d'identifiants » coupé : pas de panneau" "$([ "$connecte" = 1 ] && ! grep -q 'alerte affichée' "$LOG" && echo 1)" "(connectée : ${connecte:-non})"
  else
    verifier "Extension connectée, « Pages d'identifiants » actif : panneau affiché" "$([ "$connecte" = 1 ] && grep -q 'alerte affichée' "$LOG" && echo 1)"
  fi
done

echo; echo "$ok/$((ok+ko)) réussis"
[ $ko = 0 ]
