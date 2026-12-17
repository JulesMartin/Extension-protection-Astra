# Astra : architecture

```
 Navigateur (Dia, Chrome, Edge, Brave : Mac et Windows)
 ┌──────────────────────────────────────────────────────────────────────┐
 │ Onglet Meet / Zoom web                       Toute page, tout cadre   │
 │  visio-main.js (monde MAIN)                  garde.js                 │
 │   pistes getUserMedia / getDisplayMedia       champs d'identifiants   │
 │  visio.js : boutons Meet, état, « couper »    alerte (shadow DOM)     │
 │        │ runtime.sendMessage                        ▲ storage.session │
 │        ▼                                            │ (appel, ignorés) │
 │  sw.js (service worker) : appels par onglet → `appel` calculé         │
 └────────┬─────────────────────────────────────────────────────────────┘
          │ WebSocket ws://127.0.0.1:47823 (origine vérifiée)
 ┌────────▼───────────────────────────────┐
 │ Compagnon : Astra.app (Mac, Swift) ou   │  Zoom (appli), caméra,
 │ Astra.ps1 (Windows, PowerShell + C#)    │  Secure Input (Mac),
 │ met en commun tous les navigateurs      │  panneau d'alerte système
 └─────────────────────────────────────────┘
```

## Pourquoi c'est réactif

- `garde.js` est injecté à `document_start` dans **chaque** page et chaque cadre. Il lit l'état d'appel une fois au départ (`chrome.storage.session`, clé `appel`) puis le reçoit à chaque changement (`storage.onChanged`). Quand un champ apparaît, il décide **sur place**, sans aller-retour : l'alerte s'affiche dans la même image.
- Champs qui arrivent plus tard : MutationObserver (nœuds ajoutés, attribut `type`), `focusin` (shadow DOM), petite vérification toutes les 300 ms seulement si un champ caché existe (étape « e-mail puis mot de passe »).
- Changement d'appel (micro rallumé, appel qui commence) : `storage.onChanged` → l'alerte apparaît, se met à jour ou disparaît dans l'onglet ouvert.

## Extension

| Fichier | Rôle |
|---|---|
| `manifest.json` | MV3, `key` → identifiant fixe `ibkhefnjicphhdjjdeahjacfacefbegd` ; permissions `storage`, `scripting`, `alarms` ; hôtes `<all_urls>` |
| `sw.js` | Appels par onglet (`visios`), état du compagnon (`externes`), calcul de `appel`, relais des cadres, connexion WebSocket, injection dans les onglets déjà ouverts à l'installation |
| `contenu/garde.js` | Détection des champs, alerte, « ignorer ce site » |
| `contenu/visio-main.js` | Monde MAIN sur Meet / Zoom web : enveloppe `getUserMedia`, `getDisplayMedia`, `MediaStreamTrack.clone` ; envoie l'état des pistes (événement `astra:pistes`, texte JSON) |
| `contenu/visio.js` | Meet / Zoom web : en appel ?, micro, caméra, partage ; exécute « couper » (clic sur les boutons dont `data-is-muted="false"`) |
| `popup/` | État, interrupteurs des protections, test de l'alerte, sites ignorés |
| `options/` | Page de réglages (`options_ui`, ouverte dans un onglet) : les trois protections expliquées, confidentialité, licence |
| `commun/reglages.js` | Réglages partagés par le popup et la page de réglages (`chrome.storage.local`, clé `reglages`) |
| `telephone/prepa.js` | Chargé avant TensorFlow.js : déclare `regeneratorRuntime` (sinon TF.js appelle `Function(…)`, interdit par la CSP des extensions) |
| `vendor/` | `tf.min.js` (TensorFlow.js 4.22.0) et `coco-ssd.min.js` (2.2.3), copiés tels quels depuis `node_modules` ; licences tierces (`NOTICES.txt`, `LICENSE-APACHE-2.0.txt`) |
| `modeles/ssdlite_mobilenet_v2/` | Poids du modèle COCO-SSD « lite » (18 Mo), servis à Meet seulement (`web_accessible_resources`) |

## Réglages (1.1)

`chrome.storage.local` `reglages` = `{ identifiants, telephone, clavier }`, tous `true` par défaut (clé absente = tout actif). Chaque script les lit au départ et suit `storage.onChanged` : un changement s'applique tout de suite, page ouverte comprise.
- `identifiants: false` : `garde.js` n'affiche plus l'alerte (il continue de dire au service worker si la page est sensible). Le service worker envoie `identifiants: false` au compagnon ; le compagnon Mac n'affiche plus son panneau de saisie sécurisée si **tous** les navigateurs connectés l'ont coupé.
- `telephone: false` : l'analyse s'arrête, la caméra et la mémoire du modèle sont rendues.
- `clavier: false` : plus de micro muet ; un blocage en cours est levé.

## Téléphone visible (Meet)

1. `visio.js` (monde isolé, cadre principal de Meet) décide de lancer l'analyse si : réglage actif, pas de pause, en appel, bouton caméra allumé **et** piste caméra de Meet vivante et active (`pistes.camera`) avec son `deviceId` connu (`pistes.cameraId`, lu par `visio-main.js` via `getSettings()`).
2. Première fois : `{ t: "telephone-charger" }` → le service worker injecte `prepa.js`, `tf.min.js`, `coco-ssd.min.js` dans ce cadre (monde isolé, pas dans la page : CSP et Trusted Types de Meet ne s'appliquent pas, et la page ne peut pas toucher au modèle). Modèle chargé depuis `chrome.runtime.getURL("modeles/…")` : **aucune requête vers Internet** (vérifié par les tests). WebGL ; « fence » désactivé pour que la lecture du GPU ne dépende pas des minuteries (ralenties en arrière-plan).
3. `getUserMedia({ video: { deviceId: { exact } } })` dans le monde isolé : même caméra que Meet, partagée par le navigateur (même origine, autorisation déjà donnée). Jamais d'autre caméra : sans `deviceId`, pas d'analyse.
4. Images lues avec `MediaStreamTrackProcessor` (au rythme de la caméra, même onglet caché ; repli : `<video>` + minuterie), une toutes les 300 ms, réduite à 320 px de large, puis `detect()`. Chaque `VideoFrame` est fermée aussitôt.
5. `cell phone` ≥ 0,55 sur 2 des 3 dernières images → clic sur le bouton caméra de Meet (seulement s'il est « allumé »), bandeau, analyse arrêtée, repos de 1,5 s.
6. Arrêt immédiat (piste arrêtée) dès que : caméra coupée (bouton ou piste de Meet), fin d'appel, réglage coupé, pause, page quittée. Fin d'appel : le modèle est libéré.

## Frappe au clavier (Meet et Zoom web)

- `garde.js` (toutes les pages, tous les cadres) écoute `keydown` (capture, passif). Compte seulement : événement réel (`isTrusted`), pas une répétition, un caractère (`key.length === 1`), sans ⌘ ni Ctrl seul (AltGr = Ctrl+Alt passe). Dans un champ éditable : dès la 1re touche ; ailleurs : 3 touches en 1,5 s. Seulement si un appel de ce navigateur (Meet / Zoom web) a un micro qui n'est pas coupé. Au plus un envoi toutes les 250 ms. La touche n'est ni gardée ni envoyée.
- Même cadre que Meet : appel direct de `__astraVisio.frappe()` ; sinon `{ t: "frappe", local }` → le service worker relaie `{ t: "frappe" }` aux onglets en appel.
- `visio.js` → événement `astra:micro-muet` (détail `"1500"`) → `visio-main.js` (monde MAIN) rend muettes les pistes micro de la page pendant 1,5 s (renouvelé à chaque frappe ; levé tout seul, même si le script isolé disparaît ; 5 s au plus).
- Mécanisme : `MediaStreamTrack.prototype.enabled` est remplacé (accesseur). Pour les pistes micro suivies, la page lit et écrit son « intention » ; la valeur réelle est `intention && !bloqué`. Meet ne voit donc aucun changement et retrouve son état. Les pistes caméra, partage et distantes ne sont jamais touchées. `visio-main.js` signale aussi tout de suite `stop()` et `enabled` sur les pistes suivies (Astra arrête alors de lire la caméra).

### `chrome.storage.session`
- `appel` : `{ actif, id, depuis, risque, signature, sources: [{ cle, app: "meet"|"zoom-web"|"zoom", libelle, navigateur, micro, camera, partage, ongletId? }] }`. `micro` / `camera` : `true` allumé, `false` coupé, `null` inconnu. `risque` = au moins une source avec micro ≠ false, caméra ≠ false ou partage.
- `visios` : copie brute par onglet (le service worker s'endort après ~30 s : il la relit au réveil et la vérifie avec `chrome.tabs`).
- `ignores` : `{ [origine]: { appelId, signature } }` (« J'ai coupé ») ; `chrome.storage.local` `sitesIgnores` : sites où l'alerte ne s'affiche jamais.
- Accès des scripts de contenu : `setAccessLevel("TRUSTED_AND_UNTRUSTED_CONTEXTS")` au démarrage du service worker.

### Messages (runtime)
- `visio.js → sw` : `{ t: "visio", etat: { app, enAppel, micro, camera, partage, libelle } }`
- `garde.js → sw` : `{ t: "page", sensible, raison, visible }` (cadre principal), `{ t: "cadre", sensible, raison }` (sous-cadre → relayé au cadre principal : `{ t: "cadres", sensible, raison }`)
- `garde.js → sw` : `{ t: "couper" }` → `sw → visio.js` de chaque onglet en appel : `{ t: "couper" }`
- `popup → sw` : `{ t: "etat" }`, `{ t: "tester" }` → `sw → garde.js` : `{ t: "tester" }`
- `garde.js → sw` : `{ t: "frappe", local }` → `sw → visio.js` des onglets en appel : `{ t: "frappe" }`
- `visio.js → sw` : `{ t: "telephone-charger" }` (injection de la détection), `{ t: "telephone-vu", coupe }`
- tests → `visio.js` : `{ t: "telephone-etat" }` (analyse en cours, images lues, caméra lue)

## Protocole avec le compagnon (WebSocket, JSON texte)

- Adresse : `ws://127.0.0.1:47823/` ; le compagnon refuse toute origine autre que `chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd` (une page web ne peut pas s'y brancher ; un programme local peut mentir sur l'origine, d'où : la connexion ne permet que d'afficher ou cacher une alerte).
- Extension → compagnon : `{ t: "bonjour", navigateur, version }`, `{ t: "etat", appels: [sources du navigateur], pageSensible: bool, identifiants: bool }` à chaque changement, `{ t: "ping" }` toutes les 20 s (garde le service worker éveillé).
- Compagnon → extension : `{ t: "etat", zoom: { enAppel, micro, partage, camera } | null, appels: [sources des **autres** navigateurs], plateforme: "mac"|"windows" }` à la connexion et à chaque changement ; `{ t: "ping" }`.

## Compagnon Mac (`mac/`, Swift, sans Xcode)

- `Astra.app` (`LSUIElement`), signé ad hoc, lancé à la connexion par `~/Library/LaunchAgents/com.jules.astra.plist`.
- Toutes les 250 ms : Secure Input (`IsSecureEventInputEnabled`, PID dans `CGSessionCopyCurrentDictionary` → `kCGSSessionSecureInputPID`). Toutes les 500 ms : processus (`proc_listallpids` + `proc_name`), micro par processus (CoreAudio `kAudioHardwarePropertyProcessObjectList`). Toutes les secondes : caméra (CoreMediaIO).
- Zoom en appel = `zoom.us` lancé **et** (processus de réunion **ou** micro ouvert par `us.zoom.*`). Partage = `CptHost`.
- Serveur WebSocket : poignée de main et trames écrites à la main sur un `NWListener` TCP. Une origine autre que l'extension reçoit 403 et la connexion est coupée (le refus de `NWProtocolWebSocket` laissait passer les messages suivants : constaté le 17/12).
- Panneau : `NSPanel` non activant, niveau au-dessus du plein écran, sur tous les bureaux. Affiché quand un appel est en cours et qu'un champ mot de passe prend Secure Input **hors navigateur suivi par l'extension** (l'extension s'en charge dans la page).
- Options : `--diagnostic` (état en JSON), `--debug` (journal chaque seconde), `--simuler-zoom` (essais), `--test-alerte`.

## Compagnon Windows (`windows/Astra.ps1`)

- PowerShell 5.1 (présent sur tout Windows 10/11) + C# 5 compilé au lancement (`Add-Type`).
- Zoom en appel = un processus Zoom tourne (`Zoom.exe` ou un processus de réunion) **et** Zoom se sert du micro ou de la webcam (d'après `HKCU\…\CapabilityAccessManager\ConsentStore\{microphone,webcam}\NonPackaged\*Zoom*` → `LastUsedTimeStop = 0`) **ou** partage l'écran (processus `CptHost`). Les autres processus (`aomhost64`…) ne servent qu'au diagnostic : on ignore s'ils tournent hors réunion sous Windows.
- Même protocole WebSocket (serveur écrit à la main sur `TcpListener`, même contrôle d'origine), icône de zone de notification, raccourci dans le dossier Démarrage.
- **Pas de fenêtre d'alerte native** : Windows n'a pas d'équivalent fiable de la saisie sécurisée de macOS, donc rien pour la déclencher. L'alerte vient de l'extension, dans la page.
