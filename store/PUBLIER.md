# Publier Astra sur le Chrome Web Store

Tout est prêt : le zip, les images et chaque texte à coller. Compte 20 minutes pour remplir la fiche, puis l'examen de Google : « quelques jours pour la plupart des extensions, parfois quelques semaines » selon Google. Les extensions qui ont accès à tous les sites (c'est le cas d'Astra) sont examinées plus longtemps.

## 0. Avant de commencer

- Compte développeur créé, 5 $ payés : https://chrome.google.com/webstore/devconsole
- Dans **Compte** : nom d'éditeur (par exemple « Jules Martin »), adresse e-mail de contact **vérifiée** (elle est visible sur la fiche).
- **Statut de professionnel (Union européenne)** : Google te demande si tu publies en tant que professionnel (« trader »). Si tu réponds oui, ton adresse et ton téléphone deviennent publics sur la fiche. Astra est gratuit et sans revenus : c'est ton choix, demande à ton comptable si tu as un doute.
- Le zip : `dist/astra-1.1.0.zip`. Pour le refaire : `npm run paquet` (il retire la clé du manifeste, que le Store refuse).

## 1. Envoyer le zip

**Ajouter un élément** → choisis `dist/astra-1.1.0.zip`.

➡️ **Dès que le brouillon existe, envoie-moi son identifiant** (32 lettres, dans l'adresse de la page et en haut de la fiche). Le Store donne un nouvel identifiant à Astra : j'ajoute celui-ci au compagnon Mac pour que l'appli Zoom reste couverte avec la version du Store. Rien d'autre ne dépend de cet identifiant.

## 2. Onglet « Fiche » (Store listing)

**Description** (colle tel quel) :

```
Tu es en appel Google Meet ou Zoom et une page te demande un mot de passe ? Astra affiche aussitôt une alerte : « Stop, coupe ton micro et ta caméra ». Quelqu'un dans l'appel pourrait voir ton écran ou t'entendre dicter tes identifiants.

Trois protections, chacune réglable en un clic depuis l'icône d'Astra :

• Pages d'identifiants (Google Meet et Zoom) : dès qu'un champ de mot de passe, de code ou de carte bancaire s'affiche pendant un appel, Astra t'alerte avant que tu tapes. Dans Meet et Zoom sur le navigateur, un bouton coupe le micro et la caméra pour toi.

• Téléphone visible (Google Meet) : si un téléphone apparaît dans ton image pendant un appel, Astra coupe ta caméra. Tu veux le montrer exprès ? « Je le montre exprès » met la détection en pause jusqu'à la fin de l'appel.

• Frappe au clavier (Google Meet et Zoom sur le navigateur) : ton micro devient muet pendant que tu tapes du texte, dans n'importe quel onglet, puis revient tout seul une seconde et demie après la dernière touche. Le bruit des touches peut trahir ce que tu tapes.

Ce qui reste sur ton ordinateur
• Astra ne lit jamais ce que tu tapes dans un champ : seulement le type de champ (mot de passe, code…).
• Pour le clavier, Astra sait seulement que tu tapes, jamais quelle touche.
• Les images de ta caméra sont analysées dans ton navigateur par un modèle inclus dans l'extension (TensorFlow.js et COCO-SSD), puis oubliées. Aucune image n'est envoyée ni enregistrée.
• Astra n'a ni compte, ni serveur, ni statistiques.

Fonctionne dans Chrome, Edge, Brave, Dia et Arc, sur Mac et Windows. Pour l'appli Zoom (hors navigateur), un compagnon gratuit pour Mac est expliqué sur le site d'Astra.

Gratuit, y compris pour un usage professionnel.

Google Meet et Zoom sont des marques de leurs propriétaires respectifs. Astra n'est affilié ni à Google ni à Zoom.
```

| Champ | À mettre |
|---|---|
| Catégorie | **Confidentialité et sécurité** (Privacy & Security). Sinon : Communication |
| Langue | Français |
| Icône de la fiche (128×128) | `store/images/icone-128.png` |
| Captures d'écran (1280×800), dans cet ordre | `capture-1-identifiants.png`, `capture-2-telephone.png`, `capture-3-clavier.png`, `capture-4-reglages.png`, `capture-5-confidentialite.png` (dossier `store/images/`) |
| Petite tuile promotionnelle (440×280) | `store/images/tuile-440x280.png` (facultative, mais les extensions sans tuile passent après les autres) |
| Grande tuile (1400×560) | `store/images/banniere-1400x560.png` (facultative) |
| Vidéo YouTube | Facultative : ta vidéo de présentation si elle est sur YouTube |
| Site d'accueil (Homepage URL) | `https://julesmartin.github.io/Extension-protection-Astra/` |
| URL d'assistance | `https://github.com/JulesMartin/Extension-protection-Astra/issues` |
| Contenu pour adultes | Non |

Le nom et le résumé viennent du manifeste (déjà remplis) : « Astra · protection en appel » et « En appel Meet ou Zoom : alerte sur les pages d'identifiants, coupe la caméra si un téléphone apparaît et le micro quand tu tapes. »

## 3. Onglet « Pratiques de confidentialité » (Privacy practices)

**Objectif unique** (Single purpose) :

```
Protéger l'utilisateur pendant ses appels vidéo (Google Meet, Zoom) contre la fuite de ses identifiants et de ce qu'il tape. Les trois fonctions servent ce seul objectif et se règlent séparément : une alerte quand une page demande des identifiants pendant un appel, la caméra coupée si un téléphone apparaît à l'image (Google Meet), le micro rendu muet pendant la frappe au clavier.
```

**Justification de `storage`** :

```
Garder les trois réglages de l'utilisateur (quelles protections sont actives) et la liste des sites où il a choisi de ne plus être alerté (chrome.storage.local), ainsi que l'état des appels en cours, partagé entre les onglets (chrome.storage.session). Rien n'est synchronisé ni envoyé.
```

**Justification de `scripting`** :

```
Charger la détection du téléphone (TensorFlow.js et le modèle COCO-SSD, inclus dans l'extension) seulement dans l'onglet Google Meet où un appel avec caméra est en cours, et seulement si l'utilisateur a laissé cette protection active. Ce code (1,5 Mo) et le modèle (18 Mo, lu depuis l'extension) ne sont donc jamais chargés dans les autres onglets.
```

**Justification de `alarms`** :

```
Toutes les minutes, retenter la connexion au compagnon Astra installé sur l'ordinateur (127.0.0.1) s'il démarre après le navigateur. Le compagnon sert à savoir si l'appli Zoom (hors navigateur) est en réunion. Aucune connexion vers Internet.
```

**Justification de l'accès aux sites (host permission `<all_urls>`)** :

```
Une page qui demande des identifiants peut se trouver sur n'importe quel site (banque, messagerie, outil de travail, page de connexion d'une entreprise), et souvent dans un cadre intégré. Le script de contenu doit donc tourner sur tous les sites et dans tous les cadres pour repérer, dès son affichage, un champ de mot de passe, de code ou de carte bancaire, et afficher l'alerte avant que l'utilisateur tape. Il ne lit que le type des champs, leurs libellés et leur visibilité, jamais leur valeur, et n'affiche rien si aucun appel n'est en cours. Le même script repère que l'utilisateur tape du texte (jamais quelle touche) dans n'importe quel onglet, pour rendre muet le micro de l'appel. Les scripts propres aux appels ne sont injectés que sur meet.google.com, *.zoom.us et *.zoom.com.
```

**Code distant** (Remote code) : **Non, je n'utilise pas de code distant.** Tout est dans le zip : `vendor/tf.min.js` et `vendor/coco-ssd.min.js` sont les fichiers des paquets npm `@tensorflow/tfjs` 4.22.0 et `@tensorflow-models/coco-ssd` 2.2.3, sans modification, et le modèle est dans `modeles/`.

**Utilisation des données** : coche ces deux types de données, et rien d'autre.

- ☑️ **Activité de l'utilisateur** (User activity) : Astra repère que tu tapes (jamais quelle touche).
- ☑️ **Contenu des sites Web** (Website content) : type et libellés des champs, images de la caméra pendant un appel Meet.

Google demande de déclarer les données traitées même quand elles ne quittent pas l'ordinateur : c'est le cas ici. La politique de confidentialité dit exactement la même chose.

Puis coche les **trois certifications** : pas de vente à des tiers, pas d'usage sans rapport avec l'objectif unique, pas d'usage pour évaluer une solvabilité ou accorder un prêt.

**URL de la politique de confidentialité** :

```
https://github.com/JulesMartin/Extension-protection-Astra/blob/main/CONFIDENTIALITE.md
```

⚠️ Ce lien, la page de téléchargement et le zip de GitHub ne marchent que si le dépôt GitHub **reste public**. Ne le passe pas en privé.

## 4. Onglet « Distribution »

- **Paiement** : gratuit.
- **Visibilité** : **Public** (on trouve Astra en tapant son nom dans le Store) ou **Non répertorié** (seulement avec le lien). Même examen dans les deux cas, et tu peux changer plus tard. Pour une vidéo, Public apporte en plus la recherche et les avis.
- **Régions** : toutes.

## 5. Envoyer pour examen

**Envoyer pour examen** (Submit for review). Coche « Publier automatiquement après l'examen » si tu veux qu'elle sorte dès qu'elle est acceptée.

Si Google refuse : tu reçois un e-mail avec la raison. Envoie-la-moi, je corrige et on renvoie (chaque nouvel envoi doit avoir un numéro de version plus grand : je m'en occupe).

## 6. Une fois acceptée

1. Envoie-moi le lien de la fiche : je remplace le bouton de la page de téléchargement par « Ajouter à Chrome ». Ton lien ManyChat ne change pas.
2. Ceux qui ont installé la version GitHub doivent **la supprimer avant** d'installer celle du Store, sinon Astra tourne en double (deux alertes, deux analyses de la caméra). C'est écrit dans le guide et dans le message ManyChat prévu pour ce jour-là.

## Edge Add-ons (facultatif, gratuit)

Pour les utilisateurs d'Edge, qui peuvent aussi installer depuis le Chrome Web Store :

1. Compte gratuit sur https://partner.microsoft.com/dashboard/microsoftedge (inscription au programme Microsoft Edge).
2. **Créer une extension** → même zip `dist/astra-1.1.0.zip`.
3. Mêmes textes : description, justifications, politique de confidentialité, captures.
