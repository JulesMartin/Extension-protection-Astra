# Astra · protection en appel

> **Tu veux juste l'installer ?** Va sur la page d'Astra : https://julesmartin.github.io/Extension-protection-Astra/ (ou le guide [INSTALLER.md](INSTALLER.md)).

Tu es en appel Google Meet ou Zoom et tu ouvres une page qui demande un mot de passe, un code ou des identifiants ? Astra affiche aussitôt une grosse alerte rouge : **« Stop, coupe ton micro et ta caméra »**. Quelqu'un dans l'appel pourrait voir ton écran ou t'entendre dicter tes identifiants.

- L'alerte apparaît **dès que le champ s'affiche** (10 à 25 ms dans les tests, 60 à 70 ms pour une fenêtre modale), avant que tu tapes quoi que ce soit. Tant qu'elle est rouge, le clavier est bloqué sur la page.
- Bouton **« Couper micro et caméra »** : sur Google Meet (et Zoom dans le navigateur), Astra coupe pour toi. L'alerte passe au vert puis disparaît.
- Si tu rallumes le micro ou la caméra sur une page d'identifiants, l'alerte revient.
- **« J'ai coupé, continuer »** : l'alerte ne revient pas sur ce site pendant cet appel, sauf si un micro ou une caméra se rallume.
- **« Pas une page d'identifiants ? Ne plus m'alerter sur ce site »** : le site est ignoré pour de bon. Tu peux l'enlever de la liste dans la fenêtre de l'extension.
- Astra ne lit **jamais** ce que tu tapes. Il regarde seulement si la page contient un champ mot de passe, code, carte ou identifiant.

Deux protections de plus depuis la version 1.1 :

- **Téléphone visible (Google Meet)** : si un téléphone apparaît dans ta caméra pendant un appel Meet, Astra coupe ta caméra (environ 0,4 s quand le modèle est déjà chargé, 1,3 s la première fois dans les tests). Tu veux le montrer exprès ? Clique **« Je le montre exprès »** dans le bandeau : la détection se met en pause jusqu'à la fin de l'appel.
- **Frappe au clavier** : pendant un appel Meet ou Zoom dans le navigateur, ton micro devient muet dès que tu tapes du texte, dans n'importe quel onglet, et revient 1,5 s après la dernière touche. Le bruit des touches peut trahir un mot de passe.

Chaque protection se coupe seule, dans la fenêtre de l'extension (section « Protections ») ou dans sa page de réglages. Par exemple : seulement le clavier, seulement le téléphone, seulement les pages d'identifiants, ou tout ensemble. Tout est actif par défaut.

## Les trois protections en détail

### Pages d'identifiants

L'alerte rouge décrite plus haut. Si tu la coupes, le compagnon Mac n'affiche plus non plus son alerte de mot de passe hors du navigateur.

### Téléphone visible (Google Meet seulement)

- Astra regarde ta caméra **sur ton ordinateur**, environ 3 images par seconde, avec un modèle de reconnaissance d'objets inclus dans l'extension (COCO-SSD, catégorie « téléphone »). **Aucune image ne quitte ton ordinateur** et rien n'est enregistré.
- Astra ne lit ta caméra que pendant un appel Meet, quand Meet l'a lui-même allumée, et seulement celle que Meet utilise. Quand tu coupes ta caméra dans Meet, Astra arrête de la lire aussitôt : la lumière de la caméra s'éteint comme d'habitude.
- Un téléphone vu sur au moins 2 des 3 dernières images : Astra clique sur le bouton caméra de Meet et affiche un bandeau « Caméra coupée : un téléphone est visible ». Tu la rallumes toi-même quand il est rangé.
- **« Je le montre exprès »** met la détection en pause jusqu'à la fin de l'appel. **« Réactiver »** la remet.
- Ça marche aussi quand l'onglet Meet est en arrière-plan.

### Frappe au clavier (Meet et Zoom dans le navigateur)

- Dès que tu tapes un caractère dans un champ, ou 3 touches rapides ailleurs, le micro de l'appel devient muet. Il revient 1,5 s après la dernière touche.
- Ça vaut dans tous les onglets du navigateur où l'appel est ouvert, y compris la discussion de Meet.
- Meet ne voit rien : son bouton micro reste « allumé » et le son revient tout seul. Les autres participants entendent un silence pendant que tu tapes.
- Les raccourcis (⌘D, ⌘E, Ctrl+…), une touche seule hors d'un champ et la barre d'espace maintenue (« appuyer pour parler » de Meet) ne coupent rien.
- Si ton micro est déjà coupé dans Meet, Astra ne fait rien.
- **« Pas pendant cet appel »** dans le bandeau arrête cette protection jusqu'à la fin de l'appel.
- Astra ne sait jamais **quelle** touche tu tapes, seulement que tu tapes.

## Ce qu'il faut installer

| Pièce | Rôle | Obligatoire ? |
|---|---|---|
| **Extension** (`extension/`) | Repère les pages d'identifiants et les appels Google Meet et Zoom ouverts dans le navigateur, puis affiche l'alerte dans la page. | Oui |
| **Compagnon Mac** (`mac/`) | Repère l'**appli Zoom**. Fait le lien entre tes navigateurs (Meet dans Chrome, connexion dans Dia…). Affiche aussi une alerte quand macOS demande un mot de passe pendant un appel (Trousseau, installation, `sudo` dans une appli…). | Seulement si tu utilises l'appli Zoom ou plusieurs navigateurs |
| **Compagnon Windows** (`windows/`) | Même rôle pour l'appli Zoom sous Windows. | Pareil |

### 1. L'extension (Mac et Windows)

Elle marche dans Dia, Chrome, Edge et Brave.

1. Ouvre la page des extensions :
   - Dia : `dia://extensions`
   - Chrome : `chrome://extensions`
   - Edge : `edge://extensions`
   - Brave : `brave://extensions`
2. Active le **Mode développeur** (en haut à droite).
3. Clique **« Charger l'extension non empaquetée »** et choisis le dossier `extension` de ce projet.
4. Épingle l'icône (le bouclier rouge) pour voir l'état d'un coup d'œil. Dans la fenêtre de l'extension, **« Tester l'alerte sur cette page »** te montre l'alerte.

Les pages déjà ouvertes sont protégées tout de suite, sans les recharger.

### 2. Le compagnon Mac

```bash
bash mac/installer.sh
```

Le script :
- construit l'appli (il faut les outils en ligne de commande Xcode : `xcode-select --install`) ;
- la copie dans `~/Applications/Astra.app` ;
- la lance à chaque ouverture de session.

Un bouclier apparaît dans la barre des menus. Ensuite, aucune autorisation macOS n'est demandée.

Le bouclier :
- plein : tu es en appel ;
- rouge : alerte en cours.

Son menu affiche l'état de Zoom, les navigateurs connectés, « Tester l'alerte », « Ouvrir au démarrage du Mac » et le journal.

Pour le retirer : `bash mac/desinstaller.sh`.

### 3. Le compagnon Windows

Il n'a **pas encore été essayé sur un vrai PC**. Il est écrit et relu, mais pas lancé : voir « Pas encore vérifié » plus bas.

1. Dans le dossier `windows`, clic droit sur `installer.ps1`, puis **« Exécuter avec PowerShell »**.
2. Un bouclier apparaît dans la zone de notification. Astra se relance à chaque ouverture de session.

Pour voir ce qu'il détecte :

```powershell
powershell -ExecutionPolicy Bypass -File windows\Astra.ps1 -Diagnostic
```

Pour le retirer : `windows\desinstaller.ps1`.

## Comment Astra décide

**Tu es en appel quand :**
- **Google Meet** : un onglet est dans une réunion, c'est-à-dire que le bouton « Quitter l'appel » est présent, ou que le micro ou la caméra sont pris.
- **Zoom dans le navigateur** : un onglet `app.zoom.us/wc/…` utilise le micro ou la caméra.
- **Appli Zoom (Mac)** : un processus de réunion Zoom tourne, ou Zoom utilise le micro. Astra le lit sans autorisation macOS.
- **Appli Zoom (Windows)** : Windows indique que Zoom utilise le micro ou la webcam, ou que Zoom partage l'écran.

**Une page est « d'identifiants » quand un de ses champs visibles est :**
- un mot de passe (y compris après « afficher le mot de passe ») ;
- un code de validation, un code à usage unique ou un 2FA ;
- un numéro de carte ;
- une clé d'API ou un secret ;
- un champ e-mail ou identifiant sur une page de connexion (`accounts.google.com`, `/login`, `/signin`, formulaire « Se connecter »…).

Un formulaire de newsletter ou de contact ne déclenche rien.

Astra cherche aussi dans les cadres (iframes), les fenêtres modales et les composants web.

**Le compagnon Mac** affiche sa propre alerte, par-dessus tout et même en plein écran, quand :
- tu es en appel ;
- **et** une appli active la « saisie sécurisée » de macOS : champ mot de passe d'une appli, fenêtre de mot de passe du système, Trousseau.

Les pages web sont déjà couvertes par l'extension. Les terminaux (Terminal, iTerm, Warp, Ghostty, kitty, Alacritty) sont ignorés : ils peuvent activer la saisie sécurisée en permanence.

## Le tester en 2 minutes

1. Installe l'extension (et le compagnon Mac si tu veux tester l'appli Zoom).
2. **Meet** : ouvre une réunion sur `meet.google.com`, seul, avec micro et caméra allumés. Dans un autre onglet, va sur une page de connexion, par exemple `accounts.google.com` en navigation normale. L'alerte rouge doit apparaître tout de suite. Clique **« Couper micro et caméra »** : les boutons de Meet doivent se couper et l'alerte passer au vert.
3. **Téléphone (Meet)** : dans ta réunion, caméra allumée, montre ton téléphone à la caméra. La caméra doit se couper en moins d'une seconde, avec le bandeau « Caméra coupée : un téléphone est visible ». Range-le et rallume ta caméra : elle doit rester allumée. Puis montre-le encore, clique « Je le montre exprès » et rallume ta caméra : elle doit rester allumée, téléphone visible.
4. **Clavier** : toujours en réunion, micro allumé, ouvre un autre onglet et tape une phrase dans un champ. Dans Meet, le bandeau « Micro coupé pendant que tu tapes » apparaît, et l'indicateur de voix de Meet ne bouge plus si tu parles en tapant. Le son revient 1,5 s après ta dernière touche. Le plus simple pour le vérifier : demande à quelqu'un dans l'appel, ou rejoins la réunion depuis ton téléphone, son coupé, et regarde ton indicateur de voix.
5. **Appli Zoom** : lance une réunion de test (`zoom.us/test`) et ouvre une page de connexion. L'alerte doit citer « Zoom (appli) » et ses raccourcis (⌘⇧A, ⌘⇧V). Pour voir ce que le compagnon détecte, ouvre le journal depuis le menu du bouclier, ou lance `~/Applications/Astra.app/Contents/MacOS/Astra --diagnostic`.

Si quelque chose ne se déclenche pas, envoie-moi le journal :
- Mac : `~/Library/Logs/Astra/astra.log`
- Windows : `%LOCALAPPDATA%\Astra\astra.log`

## Pas encore vérifié

- **Les vrais Google Meet et Zoom** : les tests utilisent des copies fidèles de leurs boutons (`data-is-muted`, libellés « Quitter l'appel »…). Si Google ou Zoom changent leur page, la détection des boutons peut casser. La détection par le micro et la caméra, elle, continue de marcher.
- **Appli Zoom quand tu es en sourdine** : Zoom garde parfois le micro ouvert en sourdine. Astra affiche alors « micro à vérifier » plutôt que « coupé ».
- **Dia et Chrome 159 ↔ compagnon** : la connexion de l'extension au compagnon (`ws://127.0.0.1:47823`) a été testée dans Chrome for Testing 152. Si le navigateur la bloque, la fenêtre de l'extension affiche « Compagnon non lancé ». L'alerte marche quand même pour Meet et Zoom dans le navigateur.
- **Windows** : le compagnon n'a pas été lancé. L'extension, elle, est la même sur Mac et sur Windows.
- **Téléphone sur ta vraie caméra** : testé avec une fausse caméra qui montre un rendu d'iPhone (reconnu à 93 %). Dans la vraie vie, un téléphone tenu en main, de côté ou à moitié caché peut être moins bien reconnu ; à l'inverse, une télécommande ou un portefeuille noir peuvent parfois passer pour un téléphone. Le seuil (55 %, 2 images sur 3) est réglable dans `extension/contenu/visio.js` (`TEL`).
- **Bouton caméra du vrai Meet** : Astra clique sur le même bouton que « Couper micro et caméra », qui marche chez toi. Si Meet change sa page, le bandeau devient « Un téléphone est visible : coupe ta caméra ».

## Ce qu'Astra ne fait pas (limites connues)

- **Téléphone** : Meet seulement (pas Zoom). Il faut une demi-seconde à une seconde pour couper : le téléphone peut être visible pendant ce temps.
- **Clavier** :
  - seulement ce que tu tapes dans ce navigateur : pas la barre d'adresse, pas les pages du navigateur (`chrome://…`), pas les autres applis (il faudrait l'autorisation « Surveillance de la saisie » de macOS) ;
  - seulement pour un appel ouvert dans le même navigateur (Meet ou Zoom web), pas pour l'appli Zoom ;
  - la toute première touche peut passer, si l'extension était en veille.

## Licence

© 2026 Jules Martin. Astra est sous **licence PolyForm Strict 1.0.0** (fichier `LICENSE`, le texte anglais fait foi). En résumé :

- **permis à tout le monde** : télécharger, installer et utiliser Astra tel que distribué (ce dépôt ou sa fiche officielle sur une boutique), pour tout usage, **y compris au travail** (appels clients, entreprise…). C'est l'« autorisation supplémentaire » en tête du fichier `LICENSE` ;
- **interdit sans accord écrit** : le copier pour le partager ou le redistribuer (autre site, autre boutique), le modifier, le vendre, ou s'en inspirer pour un autre logiciel ;
- **pas de garantie** : le logiciel est fourni tel quel.

En tant qu'auteur, tu restes libre de le publier (Chrome Web Store, Edge…), de le vendre ou de changer de licence plus tard.

Les fichiers tiers inclus gardent leur propre licence, détaillée dans `THIRD_PARTY_NOTICES.md` : TensorFlow.js et COCO-SSD (Google, Apache 2.0 et MIT) dans `extension/vendor/` et `extension/modeles/`.

Les données : voir `CONFIDENTIALITE.md`. Astra n'envoie rien et n'a pas de serveur.

## Pour développer

```bash
npm install          # puppeteer-core (tests), TensorFlow.js et COCO-SSD (source des fichiers de extension/vendor)
npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer   # Chrome for Testing : Chrome classique ignore --load-extension
npm test             # extension : 46 vérifications (fausses pages Meet, Zoom, Google, iframe, shadow DOM…)
                     #   puis 53 pour le téléphone, le clavier (Meet et Zoom web), les réglages et la licence (fausse caméra et faux micro faits avec ffmpeg)
npm run test:protections # seulement les 53 dernières
npm run test:compagnon   # extension + compagnon Mac (Zoom simulé, deux navigateurs) ; quitte Astra avant (port 47823)
npm run test:mac     # alerte du compagnon Mac : niveau, focus, saisie sécurisée, réglage « Pages d'identifiants » ; quitte Astra avant
bash mac/build.sh    # construit mac/build/Astra.app
npm run paquet       # dist/astra-<version>.zip pour le Chrome Web Store et Edge (sans la "key" du manifeste)
npm run test:paquet  # ce zip, chargé tel quel (autre identifiant) : popup, alerte pendant un appel
npm run captures     # images de la fiche (store/images/) et de la page de téléchargement (docs/images/)
```

Publication : pas-à-pas du Chrome Web Store et textes à coller dans `store/PUBLIER.md` ; vidéo et ManyChat dans `diffusion/MANYCHAT.md`. La page de téléchargement est `docs/index.html`, servie par GitHub Pages.

Options du compagnon Mac :
- `--debug` : journal dans le terminal ;
- `--diagnostic` : état en JSON, puis quitte ;
- `--simuler-zoom` : fait comme si une réunion Zoom était en cours ;
- `--test-alerte` : affiche l'alerte du compagnon ;
- `--sans-barre` : pas d'icône dans la barre des menus.

Les preuves des tests (captures, résultats) sont dans `project-docs/qa/`. L'architecture est décrite dans `project-docs/astra-architecture.md`.
