# Cent jours

Jeu de survie à la première personne, en 3D dans le navigateur, à l'écran ou en réalité virtuelle, seul ou à deux, entièrement parlé. Six minutes enfermés dans une grande maison pour remplir l'abri, cent jours à tenir sans personne d'autre que les joueurs, une ville d'environ quinze cents bâtiments à fouiller, tous ouverts, et un bunker caché à trouver.

## En ligne

Le jeu : https://louisgestin001-cmd.github.io/cent-jours/

Le code : https://github.com/louisgestin001-cmd/cent-jours. À chaque envoi sur `main`, `.github/workflows/pages.yml` fabrique le jeu et le publie ; compter une minute ou deux. Pour modifier le jeu et le republier :

```sh
git clone https://github.com/louisgestin001-cmd/cent-jours.git
cd cent-jours
# modifier, essayer avec npm install puis npm run dev
git add .
git commit -m "Ce qui change"
git push
```

L'adresse en `https` suffit pour la VR et pour jouer à deux : aucun serveur à louer. Pour l'héberger ailleurs, `npm run build` et déposer le dossier `dist/`.

## Jouer en VR sur un Quest 3, sans PC

1. Dans le casque, ouvrir le navigateur Meta et aller à l'adresse du jeu.
2. Choisir « Jouer en VR ».

Le casque prend de lui-même le rendu léger : une seule passe par œil, matières cuites au chargement, moins de détails au loin, bords du champ de vision moins fins. La définition s'ajuste seule pour tenir la cadence. Pour comparer, « Rendu » dans les réglages, ou `?leger` et `?leger=0` au bout de l'adresse.

| Geste | Effet |
| --- | --- |
| Balancer les deux bras | Avancer là où on regarde ; plus vite et plus large, courir ; bras arrêtés, on s'arrête |
| Gâchette ou poignée | Prendre, agir, choisir dans un panneau |
| Manche droit | Tourner ; vers le bas, se baisser ; dans un panneau, défiler ou zoomer |
| A, B | Lampe, hache |
| X | Journal ; garder appuyé, pause et réglages |
| Y | Carte ; refermer |
| Poignée au visage | Mettre ou ôter le masque |
| Poignée derrière l'épaule, sur la poitrine | Sortir la hache, la lampe |
| Lever la main gauche | Jauges, sac, minuteur |
| Donner un vrai coup | Frapper, repousser un rôdeur |

Un bras seul, les deux mains ensemble ou un coup de hache ne font pas avancer : il faut le va-et-vient de la marche. Le manche gauche peut aussi servir à marcher : réglages, « Déplacement », où l'on trouve aussi les bonds. En cas de mal au cœur : crans pour tourner, et œillères.

### Si quelque chose ne va pas dans le casque

Le numéro de version est affiché sous le menu, avec un bouton « Rapport technique » : le photographier, il dit ce qui s'est passé à l'entrée en VR. Si aucune image n'arrive ou si la tête n'est pas suivie, le jeu revient de lui-même à la page et explique pourquoi. « VR, mode compatible » essaie une image plus petite, sans réglages fins.

## Jouer en VR avec le PC

1. Brancher le casque (Quest par Link, Air Link ou Virtual Desktop ; ou un casque SteamVR) et vérifier que son accueil s'affiche.
2. Ouvrir l'adresse du jeu dans Chrome, ou double-cliquer sur `Jouer en VR.bat` pour la copie de ce dossier. Garder la fenêtre noire ouverte pendant la partie.
3. Choisir « Jouer en VR ». Si le bouton dit « aucun casque détecté », Meta Quest Link ou SteamVR n'est pas l'application OpenXR active. Le bouton se met à jour tout seul.

Le PC garde le rendu complet. Au tout premier lancement, la carte graphique prépare le décor ; Chrome garde ensuite le résultat.

## Lancer

```sh
npm install
npm run dev          # adresse affichée dans le terminal, recharge à chaque modification
npm run build        # dossier dist/ à mettre en ligne
npm run un-fichier   # dist/cent-jours.html, qui s'ouvre d'un double-clic
npm run repliques    # refait la liste des textes à dire, après un changement de texte
```

## Les voix

Chaque texte du jeu est dit : le narrateur, les visiteurs, les gens de la ville, les documents lus par celui qui les a écrits, la voix de l'alerte, les cris des rôdeurs. Les enregistrements sont dans `public/voix/`, faits par VoxCPM2 à partir du dossier voisin `VoxCPM2-RTX`. Volume à part dans les réglages ; à zéro, le jeu redevient muet et le texte s'écrit à son rythme.

Après avoir changé un texte :

```sh
npm run repliques
```

puis double-cliquer sur `Enregistrer les voix.bat` : seules les répliques nouvelles sont enregistrées. Refaire ensuite `npm run build`.

Pour changer la voix d'un personnage, corriger sa description dans `VOIX` (`src/jeu/diction.ts`), lancer `npm run repliques`, puis `python voix/generer_voix.py --refaire marcel`.

## Jouer à deux

1. L'un choisit « Jouer à deux », « Créer une partie » : un code à six chiffres s'affiche. « Copier le lien de la partie » donne une adresse qui mène droit dedans.
2. L'autre choisit « Rejoindre une partie » et tape le code, au clavier ou sur le pavé, à l'écran ou dans le casque.
3. Celui qui a créé la partie choisit « Commencer ».

L'un peut être en VR et l'autre à l'écran. Avec « Activer mon micro », on s'entend : la voix vient de l'endroit où l'autre se tient, et passe par le poste quand on est séparés. Dans le casque, autoriser le micro avant d'entrer en VR.

Si l'un des deux perd la liaison ou recharge la page, la place reste ouverte : « Rejoindre une partie », le code est déjà rempli. Une partie commencée se reprend un autre jour depuis l'un ou l'autre des navigateurs, avec le même code. Celui qui crée la partie fait les tirages (nuits, événements, rôdeurs).

Il n'y a pas de serveur de jeu. Les deux navigateurs se trouvent par des relais publics (Nostr et WebTorrent, bibliothèque Trystero), où ne passe qu'une prise de contact chiffrée, puis ils se parlent directement. Deux limites :

- Certains réseaux (4G, entreprise, école) refusent la liaison directe. Le jeu le dit. Pour ces cas, créer un relais TURN (Cloudflare Realtime ou Metered ont une offre gratuite) et coller ses adresses dans `TURN`, en haut de `src/jeu/ligne.ts`.
- Si les relais publics sont en panne ou filtrés, « Autre moyen » donne un long code d'invitation à envoyer par message, sans aucun relais.

Pour essayer seul : deux onglets du même navigateur, ou `node`, un relais Nostr local et `?relais=ws://127.0.0.1:7777`.

## Les onze fins

| Fin | Comment |
| --- | --- |
| Les secours | Tenir cent jours, à deux, ou seul en s'étant fait au moins un ami en ville |
| La voix dans le filtre | Tenir cent jours seul, sans avoir ouvert à personne |
| Le livre des Tilleuls | Avoir lu tous les récits de la ville au centième jour |
| Le Merle s'ouvre, Le silence du Merle | Trouver le bunker caché, puis ouvrir ou non la porte aux autres |
| Le 16 h 12 | Réparer la draisine derrière la gare |
| La mer | Réparer l'auto sous la bâche du garage et trouver quatre jerrycans |
| La ville debout | Remonter la cloche de l'église et avoir cinq amis en ville |
| Quatre places | Réparer l'émetteur de la gendarmerie, appeler, monter |
| Ceux qui sont restés | Le même hélicoptère, mais donner les places |
| Le Corbeau | Refermer sur le chef des rôdeurs, puis prendre son masque |

## Où changer quoi

| Pour changer | Ouvrir |
| --- | --- |
| Faim, soif, dose, nuits | `src/jeu/etat.ts` |
| Visiteurs, incidents, choix | `src/jeu/evenements.ts` |
| Documents, caches, histoire des lieux | `src/jeu/histoire.ts` |
| Établi, recettes, froid de l'hiver | `src/jeu/atelier.ts` |
| Ce que contient chaque bâtiment, par pièce et par commerce | `src/jeu/exploration.ts` (`PIECES`, `BOUTIQUES`, `VUES`) |
| Vivres et points d'eau des lieux de l'histoire | `POSES` et `SOURCES` dans `src/jeu/butin.ts` |
| Les 207 objets de la maison, et leurs pièces préférées | `LISTE` dans `src/monde/foyer.ts` |
| Qui parle, avec quelle voix ; cris des rôdeurs ; annonces | `src/jeu/diction.ts` |
| Façon dont le jeu lit les textes | `src/jeu/voix.ts` |
| Commandes et gestes en VR, confort | `src/vr/Vr.ts` |
| Entrée en VR, rapport technique | `src/vr/Casque.ts`, `src/core/diag.ts`. Ne jamais rien attendre entre l'ouverture de la session et la première image : le Quest resterait noir |
| Marche en balançant les bras : seuil, vitesse, course | `src/vr/Balancier.ts` (`BRAS`) |
| Choix du rendu, léger ou complet | `src/engine/Leger.ts` |
| Rendu léger : distances, meubles, débris | `src/monde/Cite.ts`, `src/shaders/surfaces-leger.ts` ; matières cuites : `src/shaders/tuiles.ts` |
| Carnet au poignet | `src/vr/Montre.ts` |
| Panneaux du casque, recopiés de la page | `src/vr/Panneaux.ts`, `src/vr/Peintre.ts` |
| Textes et liste des onze fins | `src/jeu/fins.ts` |
| Draisine, auto, cloche, émetteur : étapes, matériaux, départ | `src/jeu/chantiers.ts` |
| Durée de l'alerte, tempêtes, rôdeurs | `src/jeu/jeu.ts` |
| Parties à code, relais, TURN | `src/jeu/ligne.ts` |
| Échanges entre joueurs, longs codes | `src/jeu/duo.ts` |
| Allure de l'autre joueur | `src/jeu/ami.ts` |
| La maison de départ : pièces, portes, meubles | `src/monde/maison.ts` |
| Modèles de bâtiments, générés à partir d'une base | `src/monde/modele.ts` (`catalogue`) |
| Meubles posés tout seuls selon la pièce et le commerce | `src/monde/meubler.ts` |
| Tracé de la ville : rues, quartiers, canal, places des lieux | `src/monde/tracer.ts` |
| Lieux de l'histoire, dessinés à la main | `src/monde/quartier.ts` |
| Enseignes et décor propres à ces lieux | `src/monde/ornements.ts` |
| Affichage de la ville : distances, niveaux de détail | `src/monde/Cite.ts` |
| Façon dont les murs et les dalles cassent | `src/monde/batir.ts` |
| Abri, Site Merle | `src/monde/abri.ts`, `src/monde/merle.ts` |
| Décors des fins : plage, tunnel du col | `src/monde/mer.ts`, `src/monde/tunnel.ts` |
| Meubles, objets, vivres, machines, humains | `src/briques/` |
| Matières, cendre, suie, ciel | `src/shaders/surfaces.ts` ; pour le Quest, la liste des matières cuites est `CARREAUX`, dans `src/shaders/tuiles.ts` |

## Comment la ville tient dans une page

Une quarantaine de modèles suffisent : 27 bâtiments générés à partir d'une même base (pavillons, maisons de ville, immeubles, tours, bureaux, commerces, entrepôts), la maison de départ et 11 lieux dessinés à la main. La lumière de chaque modèle est calculée une seule fois. `tracer(graine)` pose ensuite entre 1 200 et 1 800 exemplaires, avec leur façade, leur couleur, leur enseigne, leurs meubles et leurs provisions. Même graine, même ville : les deux joueurs marchent dans la même, et chaque nouvelle partie en tire une autre.

Seuls les bâtiments proches ont leurs meubles, leurs débris et leurs collisions. Au loin, il ne reste que l'enveloppe. Pendant les six minutes, la ville n'existe pas : on ne construit que l'intérieur de la maison.

## Recalculer la lumière

La lumière indirecte est calculée d'avance par le traceur C++ de `src/cpp-gi-baker/`. Après tout changement de mur, de sol, d'impact ou de gravats :

```sh
node tools/cuire.mjs foyer              # un décor : foyer, ville, abri, merle, mer ou tunnel
node tools/cuire.mjs                    # les six
node tools/cuire.mjs ville --spp 9      # brouillon rapide
```

Il faut `g++`. La ville demande une dizaine de minutes en qualité finale, la maison deux. Changer le tracé de la ville, les couleurs, les meubles, les objets ou les personnages ne demande aucun calcul.

## Shaders et puces mobiles

`smoothstep` avec des bornes inversées et `pow` d'un nombre négatif sont « indéfinis » en GLSL : corrects sur PC, faux sur Quest (chaussée blanche, taches). `material()` remplace donc `smoothstep` par sa formule ; pour un carré, écrire `carre(x)`. Le rapport technique relève la teinte de la route et l'état des matières.

## Limite à respecter dans les shaders

Beaucoup de cartes graphiques n'acceptent que 16 textures par shader. Les plus gourmands du jeu en lisent déjà 16 : avant d'ajouter un `sampler`, en réutiliser un. En ville, les sondes des bâtiments passent par `uProbe2R/G/B`, qui servent à la grille fine dans les autres décors.
