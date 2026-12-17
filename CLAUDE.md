# Astra · protection en appel

Alerte « coupe ton micro et ta caméra » quand Jules est en appel (Google Meet, Zoom) et qu'une page demande des identifiants. Depuis la 1.1 : caméra coupée si un téléphone apparaît (Meet), micro muet pendant la frappe (Meet, Zoom web), chaque protection réglable (popup, page de réglages). Le mode d'emploi est dans `README.md` et l'architecture dans `project-docs/astra-architecture.md`.

## Pièces

- `extension/` : extension Chromium MV3 (Dia, Chrome, Edge, Brave). Elle fait l'essentiel.
  - `contenu/garde.js` : détecte les champs sensibles et affiche l'alerte (shadow root fermé, popover).
  - `contenu/visio.js` et `contenu/visio-main.js` : état de Meet et de Zoom web.
  - `sw.js` : met tout en commun, relaie la frappe, injecte la détection du téléphone et parle au compagnon.
  - `vendor/` (TensorFlow.js, COCO-SSD) et `modeles/` : fichiers tiers sous Apache 2.0, copiés tels quels. Ne pas y mettre d'en-tête Astra.
  - `commun/reglages.js` : les trois réglages (`identifiants`, `telephone`, `clavier`).
- `mac/` : compagnon Swift, sans projet Xcode (`bash mac/build.sh` produit `mac/build/Astra.app`). Il repère l'appli Zoom, la saisie sécurisée de macOS et le serveur WebSocket.
- `windows/Astra.ps1` : compagnon Windows en PowerShell 5.1 avec du C# 5 dans `Add-Type`. **Jamais lancé sur un vrai Windows.**
- `docs/` : page de téléchargement publique (GitHub Pages, https://julesmartin.github.io/Extension-protection-Astra/). C'est le lien de ManyChat : il ne doit pas changer.
- `store/` : `PUBLIER.md` (pas-à-pas et textes du Chrome Web Store), `captures.mjs` et `images/`. `diffusion/MANYCHAT.md` : vidéo et messages.
- `outils/paquet.mjs` : zip du Store dans `dist/` (ignoré par git), sans la `key`.

## Règles à garder

- **Ne jamais lire la valeur d'un champ.** Seuls comptent le type, `autocomplete`, les libellés et la visibilité.
- **L'ID de l'extension est figé** par la `key` du manifeste : `ibkhefnjicphhdjjdeahjacfacefbegd` (version GitHub). La clé privée n'existe plus : la version du Chrome Web Store aura un autre ID, donné par le Store au premier envoi.
  - Les compagnons n'acceptent que l'origine `chrome-extension://` (ou `extension://`) de cet ID. Sinon : 403 et coupure. Quand Jules donne l'ID du Store, l'ajouter aux compagnons (Swift et PowerShell) sans retirer l'actuel, sans jamais deviner l'ID.
  - La poignée de main WebSocket est écrite à la main exprès : le refus de `NWProtocolWebSocket` laissait passer les messages d'une origine refusée.
- **Le WebSocket est peu fiable par principe** (un programme local peut mentir sur son origine). Il ne sert qu'à montrer ou cacher une alerte, jamais à autre chose.
- **Pas de notification système** : macOS les cache pendant un partage d'écran et en mode Ne pas déranger. L'alerte est dans la page, ou dans un `NSPanel` au niveau `.screenSaver`.
- **Aucune autorisation macOS** : ni Accessibilité, ni Enregistrement de l'écran. Le micro par processus passe par CoreAudio (macOS 14+), la caméra par CoreMediaIO.
- **Clavier : compter, jamais retenir.** On regarde seulement si la touche est un caractère ; la touche n'est ni gardée ni envoyée.
- **Téléphone : rien ne sort de l'ordinateur.** Modèle chargé depuis l'extension (jamais `storage.googleapis.com`), TF.js dans le monde isolé (pas dans la page), seulement la caméra que Meet utilise (`deviceId`), arrêtée dès que Meet l'éteint.
- **Micro muet par `enabled`** (`visio-main.js`) : seulement les pistes micro de la page ; Meet relit toujours sa propre valeur ; le blocage se lève seul (5 s au plus). Pour la caméra, on clique sur le bouton de Meet (une piste vidéo désactivée peut rester noire).
- **Licence** : PolyForm Strict 1.0.0 (`LICENSE`, ne pas modifier le corps du texte). `LICENSE` → `extension/LICENSE.txt` et `THIRD_PARTY_NOTICES.md` → `extension/vendor/NOTICES.txt` sont des copies : les garder identiques.
- **Le dépôt GitHub reste public** : la page de téléchargement, le zip des abonnés et l'URL de la politique de confidentialité du Store en dépendent.
- **Textes publics** (page, fiche, ManyChat) : rien qu'Astra ne fasse vraiment, pas de chiffre non mesuré, pas de logo ni de page imitant Google ou Zoom.
- **Ne pas ouvrir de vrai Meet ou Zoom pour tester** : ça allume la caméra et le micro de Jules. On utilise les fausses pages de `tests/pages.mjs`, et Jules fait lui-même l'essai réel.

## Tests

- `npm test` : extension seule, dans Chrome for Testing, avec de faux Meet, Zoom, Google, des iframes… puis `tests/protections.test.mjs` (téléphone, clavier, réglages ; vidéos et son faits avec ffmpeg à partir du rendu d'iPhone de macOS, rien de versionné).
- `npm run test:compagnon` : extension + `Astra --simuler-zoom` (quitte Astra avant, il occupe le port 47823).
- `npm run test:mac` : panneau du compagnon (niveau 1000, pas de vol de focus) et saisie sécurisée simulée.
- `npm run test:paquet` : le zip du Store, chargé sous son autre ID.

Les preuves vont dans `project-docs/qa/`. Le Chrome du commerce ignore `--load-extension` : il faut Chrome for Testing dans `~/.cache/puppeteer`.
