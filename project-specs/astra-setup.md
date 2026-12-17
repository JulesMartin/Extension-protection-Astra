# Astra : spécification

Projet lancé le 17/12/2026 avec le pipeline de l'**Agents Orchestrator** du board (`mon-board/lib/agents/agency-agents.json`, agent `agents-orchestrator`) : spec → liste de tâches → architecture → boucle dev ↔ QA → contrôle final.

## Demande de Jules (texte exact)

> crée un projet qui marche à la fois sur Mac et Windows qui permet de capter quand je suis en appel Google Meet ou Zoom. quand je suis sur une page où je vais rentrer des identifiants ou des mots de passe et il faut que l'app soit hyper réactive c'est à dire dès que j'arrive sur la page elle me dit de couper mon micro et couper ma caméra dans l'appel il faut que ça soit juste un petit gadget pas forcément besoin d'interface juste que j'ai un message d'alerte quelque part qui me dise ok arrête c'est dangereux quelqu'un pourrait capter tes identifiants. Tu le fais dans le langage que tu veux. Il faut juste que ça marche. Que ça soit ultra actif et que ça capte les deux outils. Si tu as trop de problèmes par exemple avec Zoom c'est pas grave on fait que google meet pour l'instant et si tu as trop de problèmes avec le fait que ce soit sur windows c'est pas grave on peut faire que sur mac pour l'instant c'est pas prioritaire.

## Exigences

| # | Exigence | Source |
|---|---|---|
| E1 | Savoir quand Jules est **en appel Google Meet** | « capter quand je suis en appel Google Meet » |
| E2 | Savoir quand Jules est **en appel Zoom** (priorité 2 : on peut s'en passer si ça bloque) | « ou Zoom », « si tu as trop de problèmes avec Zoom… » |
| E3 | Savoir quand Jules est **sur une page où il va entrer des identifiants ou des mots de passe** | « une page où je vais rentrer des identifiants ou des mots de passe » |
| E4 | **Dès l'arrivée sur la page** (pas au moment de taper) : message qui dit de **couper micro et caméra** | « dès que j'arrive sur la page elle me dit de couper mon micro et couper ma caméra » |
| E5 | **Hyper réactif** | « hyper réactive », « ultra actif » |
| E6 | **Petit gadget**, pas d'interface nécessaire, juste un **message d'alerte** visible | « juste un petit gadget… un message d'alerte quelque part » |
| E7 | Texte d'alerte : arrête, c'est dangereux, quelqu'un pourrait capter tes identifiants | idem |
| E8 | **Mac** (prioritaire) et **Windows** (secondaire) | « Mac et Windows… Windows… pas prioritaire » |
| E9 | Langage libre, **il faut que ça marche** | « dans le langage que tu veux. Il faut juste que ça marche » |

## Contexte constaté sur le Mac (17/12)

- macOS 26.5, Apple Silicon. Navigateur par défaut : **Dia** (Chromium 159, accepte les extensions Chrome) ; Google Chrome 159 installé. Zoom 7.2.5 installé (`us.zoom.xos`).
- Au repos, Zoom ne lance que `zoom.us` et `caphost` (observé). `ZoomMeeting`, `aomhost`, `CptHost` (partage d'écran) ne devraient apparaître qu'en réunion : **non observé ici** (pas de vraie réunion pendant le développement), à confirmer au test de Jules.
- La liste des processus qui utilisent le micro (CoreAudio, macOS 14+) se lit **sans autorisation**.
- Une extension (service worker) joint bien un serveur WebSocket sur `127.0.0.1` ; l'en-tête `Origin` = `chrome-extension://<id>`.

## Décisions

- **Extension Chromium (Manifest V3)** : cœur du produit. Elle couvre Meet, Zoom dans le navigateur et toutes les pages d'identifiants, sur Mac **et** Windows, sans code natif.
- **Compagnon Mac (Swift)**, icône dans la barre des menus : appli Zoom, champs mot de passe hors navigateur (Secure Input), alerte flottante système.
- **Compagnon Windows (PowerShell + C#, rien à installer)** : appli Zoom ; **non testé** (pas de Windows ici).
- **Pas de notifications système** (macOS les masque pendant un partage d'écran et en mode Ne pas déranger) : alerte dans la page + panneau flottant.
- **Aucune autorisation macOS à donner** (pas d'Accessibilité, pas d'Enregistrement d'écran).
- On ne lit **jamais** le contenu des champs ; seulement leur type et leurs attributs.
- La salle d'attente de Meet compte comme un appel (caméra déjà allumée).

## Hors périmètre (pour l'instant)

Teams, FaceTime, Slack, Discord ; Safari (extension Safari = projet Xcode signé) ; couper Zoom (l'appli) à la place de Jules (il faudrait l'autorisation Accessibilité et Zoom n'indique pas son état).
