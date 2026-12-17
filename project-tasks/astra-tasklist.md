# Astra : liste de tâches

Format de l'Agents Orchestrator : une tâche = `### [ ]`, cochée `### [x]` quand le QA l'a validée (preuve dans `project-docs/qa/`). 3 essais au plus par tâche, puis remontée à Jules.

## Phase 1 : extension (Mac + Windows)

### [x] T1. Manifeste, identité fixe, icônes
- `extension/manifest.json` MV3, clé publique (`key`) → identifiant fixe `ibkhefnjicphhdjjdeahjacfacefbegd` dans Dia, Chrome, Edge, Brave.
- Critère : l'extension se charge sans erreur dans Chrome for Testing ; l'identifiant est le bon.
- ✅ QA (Evidence Collector, 17/12) : PASS. Dia, Edge et Brave non essayés (essai réel de Jules).

### [x] T2. Détection des pages d'identifiants (E3, E4, E5)
- Champ mot de passe visible, `autocomplete` current-password / new-password / one-time-code / cc-*, code 2FA, clé API ; champ identifiant (e-mail, nom d'utilisateur) seulement sur une page de connexion (adresse connue, mot de passe caché, formulaire « Se connecter »).
- Dès le chargement (`document_start` + MutationObserver), dans tous les cadres (iframes), champs qui apparaissent plus tard, champ « afficher le mot de passe ».
- Critères : pages d'essai `connexion`, `differee`, `google-identifiant`, `iframe`, `code-2fa` détectées ; `newsletter` et `normale` **pas** détectées ; délai mesuré entre l'apparition du champ et l'alerte.
- ❌ QA (essai 1) : FAIL sur 3 cas adverses (recherche « mot de passe oublié », newsletter + lien « Se connecter », shadow DOM ajouté tard / fermé).
- 🔧 Essai 2 : corrigé dans `garde.js` ; 5 tests ajoutés, qui échouent sur l'ancienne version (38/43) et passent sur la nouvelle (43/43). Reality Checker : les 4 cas de la QA passent. Il a trouvé un autre défaut (mot de passe après 400 champs), corrigé avec son test. Suite complète 46/46. Scripts du Reality Checker et de la QA relancés **sans modification** sur le code final : 10/10, 12/12, 7/7 (`project-docs/qa/suivi.md`).

### [x] T3. Détection des appels dans le navigateur (E1, E2)
- Onglet `meet.google.com/xxx-xxxx-xxx` (salle d'attente comprise), Zoom web (`*.zoom.us/wc/…`).
- Micro / caméra / partage d'écran : pistes `getUserMedia` / `getDisplayMedia` (monde MAIN) + boutons de Meet (`data-is-muted`).
- Fin d'appel : onglet fermé, quitté, pistes arrêtées.
- Critères : faux Meet (pages d'essai) → appel détecté, micro et caméra lus ; onglet fermé → plus d'appel.
- ✅ QA : PASS (faux Meet, Zoom web, partage d'écran, fin d'appel).
- 🔧 Reality Checker : alerte qui restait après avoir quitté Meet dans le même onglet (lecture périmée de `storage.session`). Corrigé, test sur 4 essais ; script du Reality Checker relancé sans modification : A1/A2 OK.

### [x] T4. Alerte dans la page (E4, E6, E7)
- Plein écran, flou sur la page, texte « Stop, coupe ton micro et ta caméra… », état de chaque appel, raccourcis (⌘D / ⌘E Meet, ⌘⇧A / ⌘⇧V Zoom ; Ctrl/Alt sur Windows).
- Bouton « Couper micro + caméra » (clique les boutons de Meet), « J'ai coupé, continuer », « Pas une page d'identifiants : ignorer ce site ».
- Devient verte et disparaît quand tout est coupé ; revient si le micro se rallume ; disparaît si l'appel ou le champ disparaît.
- Critères : captures d'écran de chaque état ; le bouton coupe vraiment le faux Meet.
- ✅ QA : PASS avec réserve : pas de raccourcis affichés pour Zoom web (le bouton « Couper » y marche).

### [x] T5. Popup de l'extension
- État (appel, compagnon, page), « Tester l'alerte », sites ignorés.
- ✅ QA : PASS (`preuves/6-popup.png`).

## Phase 2 : compagnon Mac

### [x] T6. Détection Zoom (appli) + caméra + Secure Input
- Processus de réunion (`ZoomMeeting`, `aomhost`, `CptHost`, `zCCIMeetingHost`), micro ouvert par un processus `us.zoom.*` (CoreAudio), caméra allumée (CoreMediaIO), Secure Input + processus qui le tient.
- Critères : `Astra --diagnostic` donne un état juste au repos ; Secure Input activé par un programme d'essai → vu.
- ✅ QA : PASS sur les critères ; vraie réunion Zoom non observée (essai réel de Jules).

### [x] T7. Serveur local pour l'extension
- WebSocket `127.0.0.1:47823`, origine exacte de l'extension (refus sinon), plusieurs navigateurs à la fois, état mis en commun, ping 20 s.
- Critères : l'extension (Chrome for Testing) se connecte, reçoit « Zoom en appel » (`--simuler-zoom`) et affiche l'alerte sur une page de connexion ; une autre origine est refusée.
- ✅ QA : PASS (`resultats-compagnon.json` 8/8 ; 6 origines hostiles refusées en 403, aucun état reçu).

### [ ] T8. Alerte flottante + barre des menus + démarrage
- Panneau rouge qui ne prend pas le focus, au-dessus de tout (Zoom plein écran compris), pour un champ mot de passe hors navigateur pendant un appel ; icône dans la barre des menus (état, « Tester l'alerte », « Ouvrir au démarrage », « Quitter »).
- `mac/build.sh`, `mac/installer.sh`, `mac/desinstaller.sh` (LaunchAgent).
- Critères : capture du panneau ; installé, il redémarre à la connexion.
- QA (essai 1) : NON DÉTERMINÉ (focus, plein écran, démarrage non vérifiés).
- 🔧 Essai 2 : bug trouvé, le panneau était au niveau 3 (`isFloatingPanel` écrasait `.screenSaver`), corrigé. `tests/compagnon-mac.sh` 5/5 : niveau 1000, pas de vol de focus, Zoom + saisie sécurisée → panneau affiché puis retiré. Reste : démarrage automatique après `installer.sh` (pas lancé ici, `--essai` seulement).

## Phase 3 : compagnon Windows (non testable ici)

### [ ] T9. `windows/Astra.ps1`
- Zoom (registre CapabilityAccessManager micro/webcam + `CptHost` pour le partage), même protocole WebSocket, icône dans la zone de notification, installation au démarrage. Pas de fenêtre d'alerte native : rien sous Windows ne signale de façon fiable un champ mot de passe hors navigateur, l'alerte reste celle de l'extension.
- Critères : relecture du code (QA) ; marqué « à essayer sur ton PC ».
- QA : jamais exécuté (pas de PowerShell ni de .NET sur ce Mac ; le téléchargement d'un SDK .NET temporaire a été refusé par le mode auto). Relu à la main pour C# 5 (pas de HashSet, pas de `=>`, pas de `?.`).

## Phase 4 : intégration

### [ ] T10. Contrôle final (Reality Checker) + README + mode debug + test en vrai par Jules
- Reality Checker : NEEDS WORK (2 bloquants), corrigés et testés (`project-docs/qa/suivi.md`). README, journal et `--debug`/`--diagnostic` : faits. **Reste l'essai réel de Jules.**

## Phase 5 : version 1.1 (demande du 17/12/2026)

### [x] T11. Licence et documents
- `LICENSE` (PolyForm Strict 1.0.0, texte officiel inchangé, tag 1.0.0 du dépôt polyformproject), copie `extension/LICENSE.txt` ; `THIRD_PARTY_NOTICES.md` (+ `extension/vendor/NOTICES.txt`, `LICENSE-APACHE-2.0.txt` officiel d'apache.org) ; `CONFIDENTIALITE.md` ; en-têtes de copyright dans les sources d'Astra (pas dans les fichiers tiers) ; section « Licence » du README ; pied du popup et page de réglages.

### [x] T12. Réglages
- Trois protections indépendantes, actives par défaut, dans le popup et une page de réglages ; appliquées tout de suite (`storage.onChanged`). Compagnon Mac : suit « Pages d'identifiants ».
- Preuves : `tests/protections.test.mjs` (popup, page de réglages, identifiants coupé puis rétabli sur une page ouverte) ; captures 11 et 12.

### [x] T13. Téléphone visible (Meet)
- COCO-SSD lite dans le monde isolé de Meet, modèle local, caméra de Meet seulement, coupure par le bouton de Meet, « Je le montre exprès » (pause pour l'appel), « Réactiver ».
- Preuves (fausse caméra) : 1re coupure ≈ 1,2 s après l'ouverture de Meet (chargement compris), ≈ 0,35 s ensuite, ≈ 0,35–0,55 s Meet en arrière-plan ; aucune coupure sans téléphone ; même caméra que Meet ; analyse arrêtée < 5 ms après la caméra coupée. Faux Meet qui arrête sa piste caméra puis en rouvre une (comme le vrai) : Astra arrête la sienne ≈ 1 ms après, reprend sur la nouvelle piste, recoupe ≈ 0,5 s après la réouverture. Aucune requête réseau hors Meet et extension. Captures 13 et 14.
- Reste : essai de Jules sur sa vraie caméra et le vrai Meet.

### [x] T14. Frappe au clavier
- Micro muet (piste désactivée côté page, Meet ne voit rien) pendant la frappe dans tout onglet du navigateur, retour 1,5 s après la dernière touche ; raccourcis, touche isolée, Espace maintenu ignorés.
- Preuves (faux micro, son continu mesuré dans la page) : muet ≈ 0–1 ms après la 1re touche (service worker éveillé), retour ≈ 1,4 s ; aussi sur le faux Zoom web ; mutation testée (sans le filtre des répétitions, l'essai « Espace maintenu » échoue). Capture 10.
- Compagnon Mac (réglage « identifiants ») : `test:compagnon` 8/8, `test:mac` 7/7 (nouveau : extension connectée avec « Pages d'identifiants » coupé → pas de panneau ; actif → panneau). Réinstallé avec `mac/installer.sh` le 17/12.
- Reste : essai de Jules dans un vrai appel.
