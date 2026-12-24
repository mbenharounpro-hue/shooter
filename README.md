# Shooter TPS

Maquette jouable d'un jeu de tir à la troisième personne : couverture, shootdodge, parkour, ralenti par ligne de vue. Une balle en tête suffit. Solo (parcours, stand de tir, couloir de couverts, arène avec bots) et multijoueur de 1 contre 1 à 5 contre 5.

## Jouer

Il faut un ordinateur avec clavier et souris, et une version récente de Chrome, Edge ou Firefox.

Pour une partie en ligne : **Multijoueur → Créer un groupe → Copier le lien**, puis envoie le lien à tes amis. Tout le monde se retrouve dans le hub. Le chef du groupe choisit le mode, la carte, le format et le ralenti ; chacun se dit prêt avec **G** et le match part quand tout le groupe est prêt.

Touches, viseur, tenue et direction du shootdodge se règlent dans **Options**.

## Lancer sur son ordinateur

Le jeu doit passer par un petit serveur local (ouvrir `index.html` directement ne marche pas) :

```
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000.

## Mettre en ligne

Dans **Settings → Pages**, choisis **Deploy from a branch**, branche `main`, dossier `/ (root)`. Chaque envoi sur `main` met le site à jour. Avant d'envoyer, lance `./version.sh` : il numérote les scripts pour que les navigateurs ne gardent pas une ancienne version.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/config.js` | tous les réglages : vitesses, armes, dégâts, ralenti |
| `js/game.js` | joueur, tirs, bots, caméra, affichage |
| `js/man.js` | personnages et animations |
| `js/level.js` | map d'entraînement et collisions |
| `js/maps.js` | les sept cartes de match (dont trois à étages) et leurs versions cloisonnées |
| `js/guns.js` | modèles et finitions des armes |
| `js/stash.js` | pièces, caisses et inventaire |
| `js/body.js` | forme du personnage et zones touchées, dans une seule table |
| `js/audio.js` | moteur sonore : son 3D, distance, murs, écho |
| `js/sons.js`, `son/` | banque de sons enregistrés et ses sources, toutes en CC0 |
| `js/prefs.js` | options du joueur : touches, viseur, tenue |
| `js/world.js` | décor et lumière |
| `js/physics.js` | corps désarticulés et caisses (Jolt) |
| `js/net.js` | règles du multijoueur : groupe, prêt, manches, scores |
| `js/p2p.js` | liaison directe entre les navigateurs |
| `js/lobby.js` | menu du groupe et tableau des scores |

## Limites connues

- Les joueurs sont reliés directement : chacun peut voir l'adresse IP des autres. Certains réseaux (école, entreprise) bloquent ce type de liaison ; il faut alors ajouter un serveur TURN dans `js/p2p.js`.
- Pas d'anti-triche : c'est l'ordinateur du tireur qui décide si la balle touche.
- Three.js et Jolt sont chargés depuis jsDelivr.

## Équipement

Un pistolet à la cuisse et deux armes longues au choix, visibles sur le personnage. Au pistolet, la dernière arme longue reste dans la main gauche.

## Pièces et caisses

Chaque élimination rapporte des pièces, plus en ligne, dans la tête, en pleine figure ou en série. 150 pièces ouvrent une caisse : une finition d'arme, purement visuelle. Rien ne s'achète avec de l'argent, et tout est gardé dans le navigateur.
