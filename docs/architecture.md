# Architecture

## Direction des dépendances

```
main.ts -> game.ts (composition et orchestration)
            -> domain/ (TypeScript pur)
            -> infrastructure/ (Three.js, Phaser, DOM)
```

Le domaine ne dépend ni du DOM ni des moteurs graphiques. Les règles de session, de collision, de navigation, de zones, de mission et de comportement de l'ennemi sont isolées. Enemy reçoit un port structurel pour la visibilité, le déplacement et la navigation.

L'adaptateur d'entrée combine clavier et tactile; HorrorDirector reçoit un état de HUD et des callbacks de cycle de vie. Les vues Three.js construisent le décor et la mission. L'état de jeu est local à init(), et les sources utilisent TypeScript strict.

## Plan des pièces

`domain/room-layout.ts` décrit les 30 cellules du plan existant, leurs 49 ouvertures et les sections de mur communes au rendu et aux collisions. Les cloisons rejoignent les murs extérieurs (pas de couloir périphérique), avec une ouverture libre de 1,8 × 2,9 unités par séparation. Les linteaux ferment l'espace au-dessus des passages sans bloquer la navigation au sol. Les zones de mission et la sortie restent inchangées.

L'adaptateur Three.js conserve les luminaires thématiques et complète les pièces sans source lumineuse. Les cloisons projettent des ombres; les ombres des luminaires statiques sont mises en cache. Toutes les sources susceptibles de contribuer à l'image sont actives, sans plafond arbitraire. La torche projette une ombre dynamique. Les tests vérifient la géométrie et la traversabilité du décor meublé sans GPU; le rendu et le coût des ombres doivent être validés sur mobile réel.

## Composition du mobilier

Phase 1 : les primitives réutilisables de `infrastructure/furniture-view.ts` sont des groupes Three.js. Leur origine est le sol (meubles) ou la surface de support (vaisselle), +Y est le haut et -Z l'avant. Le dossier d'une chaise est sur +Z ; sa rotation est calculée vers la table, pas saisie manuellement. Les hauteurs de support et les règles de placement sont dans `domain/furniture-placement.ts`. Les colliders des meubles sont calculés à partir des limites de la géométrie transformée. Les assiettes et les verres ont un profil creux orienté vers le haut.

Les tests vérifient les modèles et les instances du niveau (orientation, appui, dimensions et circulation) sans WebGL. Les coordonnées historiques sont encore utilisées à cette étape. Phase 2 : `domain/furniture-assemblies.ts` calcule les positions à partir d'une origine et de dimensions. Les tables dressées ont deux places opposées, chacune avec sa chaise, son assiette et son verre à droite; la bouteille est centrée. Les tables de chevet encadrent la tête du lit. Les plans de travail partagent une hauteur et valident l'encombrement des casseroles (poignées comprises), bouteilles et planche. L'adaptateur du décor compose ces assemblages à partir des primitives. Les neuf tables dressées, deux chambres et deux plans de travail existants utilisent ces règles; les tests contrôlent aussi le décor complet et l'accès aux objectifs.

Phase 3 : `domain/room-decor.ts` contient un catalogue typé des 30 pièces. Chaque entrée possède les origines de ses assemblages, accessoires, luminaires, tapis et éléments muraux. Les modèles Three.js utilisent uniquement des offsets locaux par preset. La validation avant construction rejette les pièces manquantes/dupliquées, les ancres dans la mauvaise pièce, les dimensions invalides, les empreintes qui traversent une cloison ou obstruent l'axe d'une ouverture et les chevauchements entre meubles. Les tapis et éléments muraux ne sont pas des obstacles ; les tapis restent dans leur pièce et le montage mural est limité à la pièce propriétaire. Une lumière est ajoutée aux pièces sans luminaire explicite. Les pièces vides restent volontairement libres pour préserver la circulation.

Les tests du domaine couvrent le catalogue et les cas invalides. Le test du décor réel vérifie en plus que les colliders rendus restent dans les empreintes déclarées, que les 49 passages et les objectifs sont accessibles et que les couverts correspondent aux places assises. Les empreintes sont conservatrices : elles ne remplacent pas une vérification visuelle des accessoires internes à un preset.

## Pannes électriques

Seuls six luminaires identifiés par leurs coordonnées sont défectueux; les autres restent stables. `domain/lamp-fault.ts` possède un état indépendant par luminaire (stable, baisse de tension, coupure, tentative de reprise, récupération). Les durées varient de manière aléatoire à chaque transition et chaque partie. Les coupures principales durent 2 à 6 secondes, avec au maximum une tentative ratée supplémentaire; les transitions ne produisent pas de stroboscope périodique. Le modèle est indépendant du rendu et reçoit une source aléatoire injectable pour les tests.

L'orchestration avance les pannes même hors du champ de vision, conserve les sources dont le volume d'influence croise le frustum et peut atteindre une pièce potentiellement visible et ne recalcule pas les ombres statiques. Le son de contact est bref, déclenché uniquement aux transitions, atténué par la distance et les murs, et panoramiqué selon l'orientation du joueur. Le son le plus audible est sélectionné si plusieurs transitions coïncident.

## Profil graphique haut de gamme

Le rendu Three.js utilise la densité native de l'écran, l'anticrénelage MSAA demandé au navigateur, le filtrage anisotrope maximal exposé par le GPU, des textures de papier peint et de sol de 1024 × 1024, des ombres ponctuelles de 1024 × 1024 par face et une ombre de torche de 2048 × 2048. Les meubles opaques projettent et reçoivent des ombres; les vitres ne deviennent pas des obstacles opaques. Les ombres des luminaires statiques restent mises en cache; l'ennemi reçoit les ombres mais n'est pas intégré aux cartes statiques. Le nombre de lumières n'est pas limité arbitrairement. La traversée angulaire des ouvertures (`domain/portal-visibility.ts`) conserve les polygones visibles plutôt que les pièces entières. Le renderer intersecte ces polygones avec la projection conservative du frustum, les polygones atteignables par chaque lumière et sa portée. Cela évite de compter des luminaires visibles uniquement à travers des portions différentes d'une pièce. Les résultats des sources statiques sont mis en cache; l'estimation du joueur ne change pas pendant une rotation sur place. Les linteaux et meubles sont ignorés dans cette estimation 2D pour éviter de masquer des sources utiles. Cette optimisation ne modifie ni la résolution des ombres ni les intensités. Les limites de samplers restent dépendantes du GPU; le diagnostic est nécessaire si le noir réapparaît. Pas de réduction automatique de qualité, ni de plafond de FPS Phaser (`fps.limit: 0`). Les limites du navigateur et du GPU restent applicables. Le profil concerne le rendu 3D; le HUD Phaser garde son échelle logique. La charge mémoire des ombres et la fluidité à la résolution native doivent être mesurées sur un téléphone haut de gamme réel.

## Direction artistique : identité et atmosphère

- `domain/room-art.ts` définit une finition unique (motif, teinte et rugosité) par pièce. Les cloisons conservent leurs collisions d'origine, mais les faces reçoivent le matériau de leur pièce et les murs extérieurs sont segmentés visuellement aux frontières. Les UV sont ancrés dans l'espace pour garder les motifs continus entre linteaux et murs.
- `infrastructure/surface-materials.ts` mutualise cinq familles de textures 1024 et leurs normal maps générées par différences centrales. Le plancher bénéficie aussi du relief, des mipmaps trilinéaires et du filtrage anisotrope maximal. Le coût mémoire théorique des six paires RGBA8 avec mipmaps est d'environ 64 Mio côté GPU, hors autres ressources; les textures ne sont pas dupliquées par face.
- Chaque table dressée reçoit une bougie positionnée à côté de la bouteille, sans modifier les colliders. Neuf bougies et la lampe du bureau émettent de vraies lumières chaudes à portée limitée (2,8 à 3,5 unités) sans nouvelle carte d'ombre ponctuelle. Les flammes ont des phases distinctes; les six pannes électriques existantes restent indépendantes.
- `infrastructure/dust-field.ts` construit un seul nuage de 5400 points, répartis dans les volumes intérieurs des 30 pièces. Un shader anime les positions et augmente la visibilité dans le cône de la torche. Le test de profondeur masque les poussières derrière les murs. Il ne s'agit pas d'une simulation de diffusion volumétrique ni d'ombres de poussière; aucun effet plein écran n'est ajouté.

La densité native, les cartes d'ombre existantes et le plafond FPS restent inchangés. Les tests sans GPU couvrent l'identité des matériaux, les faces adjacentes, les placements des bougies et les uniformes du nuage. Le coût réel (temps GPU, mémoire, temps de démarrage), les teintes, les reflets et la visibilité de la poussière restent à mesurer sur téléphone haut de gamme. Ne pas introduire de baisse de qualité automatique.

## Optimisation du décor statique

`infrastructure/static-world-batching.ts` fusionne les triangles opaques du décor par cellule spatiale de 12 unités, matériau, attributs et politique d'ombres. Les transformations sont appliquées aux sommets et normales; les groupes de matériaux des murs sont conservés sous forme de lots distincts. Les surfaces transparentes, les flammes animées et les objets de mission restent indépendants. Les grandes surfaces restent séparées. Les colliders et le catalogue de mobilier ne changent pas. La fusion conserve le culling normal et n'abaisse ni le nombre de triangles ni la qualité des matériaux.

Les matériaux identiques produits par les presets sont mutualisés. La torche conserve son ombre de 2048 et la recalcule uniquement si sa pose change; le décor et la porte sont statiques, les objets animés actuels ne projettent pas d'ombre. Si un futur objet dynamique doit projeter une ombre, il devra explicitement invalider ce cache. La restauration du contexte invalide toutes les ombres.

Le test du décor complet compare le nombre de triangles par matériau et politique d'ombres, les distances d'intersection de 120 rayons et le nombre de soumissions statiques avant/après. Le nombre de soumissions théoriques n'est pas une mesure du gain FPS: les performances Chrome/GPU restent à mesurer sur matériel réel.

## Préchauffage GPU

L'écran de démarrage reste actif pendant `infrastructure/render-warmup.ts`. Les textures de matériau sont envoyées au GPU une seule fois avec `initTexture`. Les cartes d'ombre ponctuelles statiques sont préparées avant ENTRER, puis une seule signature de lumières est compilée avec `compileAsync`, y compris les matériaux de l'ennemi initialement caché. Huit orientations initiales sont rendues derrière le menu. Les centres des pièces sont échantillonnés uniquement pour les statistiques de visibilité. La pose initiale est restaurée et la simulation n'avance pas.

### Éclairage ponctuel à signature stable

`stable-lighting.ts` retire les sources ponctuelles du tableau natif Three.js et conserve leurs données (position, portée, couleur, intensité, paramètres d'ombre) dans une texture flottante. La visibilité par portail, les pannes et les flammes restent calculées comme auparavant, sans plafond de contributions. `array-light-shader.ts` applique les contributions au BRDF PBR natif; la torche, la lumière hémisphérique, le brouillard et le tone mapping restent natifs. Le nombre de lumières actives ne change plus la signature du programme.

`point-shadow-array.ts` conserve six couches de 1024² par luminaire statique dans un seul tableau de textures RGBA8; le filtrage PCF traverse les coutures des faces. Les casters sont capturés une fois, sans l'ennemi. Le budget des samplers est vérifié explicitement. Le diagnostic expose les couches, octets théoriques, cartes préparées et samplers requis. Les ombres statiques ne sont pas régénérées lors du déplacement ni lors du basculement manuel du debug; elles sont invalidées lors d'une restauration du contexte.

Le build 64.1 sur Adreno 830 a montré des gels de 375 à 542,5 ms lorsque les ombres actives passent de 5 à 12 et que les programmes passent de 249 à 264. La compilation est une hypothèse forte, pas une durée GPU isolée. Le nouveau pipeline conserve la résolution native et toutes les contributions; il augmente potentiellement la mémoire résidente et le temps de démarrage (24 Mio RGBA8 par luminaire, hors profondeur). Le coût et la parité visuelle doivent être validés sur Adreno 830; ne pas considérer le smoke test logiciel comme un benchmark mobile. Les changements manuels du mode debug peuvent toujours compiler des programmes. Les contrôles de démarrage et de restauration doivent signaler les erreurs, sans réduction silencieuse de qualité.

### P1 — Premier dessin GPU et trace des compilations

Après les cartes d'ombre et `compileAsync`, le préchauffage exerce le véritable chemin de dessin de tous les maillages et nuages de points, y compris les objets de mission cachés au départ. Le scissor de 64 × 64 unités CSS limite le travail des fragments uniquement derrière l'écran de chargement; les objets hors frustum sont soumis pour initialiser leurs buffers. Le framebuffer, les matériaux, le DPR et le profil de rendu de jeu restent inchangés. Visibilité, culling, scissor et indicateurs de mise à jour des ombres sont restaurés même en cas d'exception. Les statistiques firstDraw indiquent les objets soumis potentiels, nouveaux programmes et géométries allouées, et durée CPU. Une soumission hors écran ne garantit pas l'exécution de chaque fragment sur tous les pilotes.

En debug, `shader-trace.ts` observe les appels existants compileShader, linkProgram, getProgramParameter, getShaderParameter, getActiveUniform, getUniformLocation et le premier useProgram. Il n'ajoute ni requête GL ni attente forcée, ne relit pas le statut des programmes et ne modifie pas les shaders. Les temps mesurent la durée des appels côté CPU, pas l'intégralité d'une compilation asynchrone interne au pilote. Les événements (512 derniers, 40 plus longs), compteurs et samplers réfléchis (512 derniers programmes) sont exportés avec les identifiants de frame et la phase. La réflexion WebGL donne les samplers actifs du programme entier, pas leur répartition par étage; leur somme constitue une borne supérieure conservatrice du nombre de samplers fragment pour les matériaux actuels. Les tests vérifient le budget des programmes utilisant casaShadowAtlas. Ces données permettent de séparer une attente du pilote d'un coût de dessin régulier. Le coût du traceur doit être comparé avec debug désactivé.

Références : [recherche Three.js](threejs-performance-reference.md) et [diagnostic des scènes lentes](threejs-slow-scene-research.md).

## Diagnostic du rendu WebGL

En période de développement, `isDebug` est actif par défaut (`?renderDebug=0` permet de le désactiver). Le panneau repliable DEBUG affiche le nombre de lumières et d'ombres ponctuelles actives, la limite de textures par shader, les draw calls, triangles, textures et programmes alloués, ainsi que l'état du contexte WebGL. Il affiche également le renderer GPU déclaré par Chrome (si exposé), les FPS et les temps entre images, la résolution du canvas et les soumissions statiques avant/après regroupement. Le panneau est actualisé quatre fois par seconde uniquement en mode debug. Le bouton Export JSON ou F8 télécharge les 120 dernières mesures (environ 30 secondes), la version, la pose de caméra, les positions des lumières actives, les erreurs de shader et l'état du contexte. Le code WebGL d'erreur en attente est lu uniquement lors de cet export. Le contrôle Surface permet d'isoler les normal maps puis le matériau éclairé des murs/sols (mode unlit avec la même texture de couleur); les ombres peuvent être isolées séparément. Reset rendering rétablit le profil original et invalide les ombres si nécessaire. Ces contrôles sont manuels, pas des adaptations de qualité de production. Les erreurs de compilation et de contexte sont journalisées avec les compteurs correspondants, sans modifier le profil graphique. Le smoke test effectue une rotation complète et vérifie les erreurs de rendu, mais ne reproduit pas nécessairement les limites du GPU de l'utilisateur.

### Enregistreur de transitions et de blocages (schéma 2)

Le rapport du build 55.1 sur RTX 3060 Ti présente 75 FPS médians, des blocages jusqu'à 4121,6 ms et deux échecs de shader à 14 ombres ponctuelles pour une limite de 16 unités fragment. Les échantillons à 250 ms ne permettent pas d'attribuer exactement les blocages à la simulation, à la compilation, aux ombres ou au GPU.

En mode debug, l'enregistreur conserve 3600 frames récentes, les 40 plus coûteuses depuis le lancement, les 120 dernières transitions de pièce et 120 changements de lumières/programmes/ombres. Chaque frame contient la pose, le véritable identifiant de pièce, les étapes CPU, le temps entre débuts de frames, les polygones de visibilité, les changements de lumière, les ombres en attente et terminées et les compteurs de textures/programmes avant et après Three.js. Le temps CPU du rendu inclut la soumission des ombres et les compilations synchrones éventuelles; il ne mesure pas leur durée individuelle. Le temps GPU est mesuré via `EXT_disjoint_timer_query_webgl2` quand exposé, avec lecture uniquement des résultats disponibles et huit requêtes en vol au maximum. Les mesures invalidées ou indisponibles sont identifiées; aucune attente GPU forcée. Les entrées longtask/long-animation-frame sont incluses quand supportées. Les erreurs de shader portent désormais le numéro de frame et l'étape courante. Les marqueurs F9 (ou bouton Signaler un bug) indiquent les incidents visuels; F8 exporte les données sans transmission réseau.

Les compteurs ne changent pas le profil graphique. La mesure peut néanmoins ajouter un coût en mode debug. Le diagnostic est borné et ne sérialise plus le panneau fermé à chaque rafraîchissement. Les tests Node vérifient l'historique et la corrélation GPU; le smoke test existant vérifie le rapport exporté.

## Règles de développement

- Les nouvelles règles sont en TypeScript strict, testables avec Node sans WebGL.
- Une seule source de vérité pour les pages collectées et l'état de partie.
- Ne pas ajouter de dépendance au moteur graphique dans le domaine.
- Conserver les paramètres de gameplay pendant les refactorisations.
- Privilégier les tests unitaires; conserver le smoke test navigateur pour l'intégration.
- `npm run verify` doit réussir avant une livraison.

## Étapes suivantes

Valider les performances et le rendu sur appareils réels, puis améliorer les tests d'intégration sans multiplier les tests navigateur.

Pas de framework DDD, bus d'événements ou dépôt artificiel : privilégier des frontières simples adaptées au jeu.
