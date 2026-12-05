# Référence de recherche — performance Three.js (2026)

## Source et périmètre

Jocelyn Lecamus, Utsubo, [100 Three.js Tips That Actually Improve Performance (2026)](https://www.utsubo.com/blog/threejs-best-practices-100-tips), mise à jour du 11 septembre 2026, consultée le 5 décembre 2026. Lecture des 100 conseils et de la FAQ. La source cible r186; notre jeu utilise r187 et Phaser 4.2.1. L'article original reste la référence pour ses explications et exemples; cette note est une analyse originale de leur applicabilité au jeu, pas une reproduction.

Consulter aussi [architecture.md](architecture.md). Les décisions et budgets ci-dessous sont des propositions à valider, pas des résultats de benchmark ni une modification des exigences graphiques.

## Résumé décisionnel

Priorité absolue : supprimer les variantes de programmes impossibles à lier sur les GPU réels. Les rapports précédents indiquent une limite fragment de 16 unités, des vues avec 14 à 17 ombres ponctuelles, des blocages jusqu'à 4,12 s et une hausse du nombre de programmes après préchauffage. Ces observations historiques sont à reconfirmer sur le build courant. Une erreur de liaison de shader explique des surfaces absentes; elle ne démontre pas à elle seule l'origine de toutes les saccades. Le nombre de textures allouées et le nombre de samplers d'un programme sont deux métriques différentes. La VRAM totale n'est pas déductible de MAX_TEXTURE_IMAGE_UNITS.

Notre scène intérieure statique est un bon candidat à une architecture d'éclairage spatialement partitionnée. Le précalcul des ombres, les matériaux partagés et le batching existants sont utiles, mais ne résolvent pas le budget de samplers. Le nombre de lumières actives variable favorise aussi la multiplication des permutations. Ne pas remplacer le bug par un plafond global arbitraire ou un mur masqué.

## Recherche croisée (sources primaires)

- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) : compileAsync, initTexture, info, paramètres de contexte. Préparer les textures et les programmes ne signifie pas nécessairement que tous les chemins de rendu, cibles d'ombre et variantes réellement utilisées sont prêts.
- [Manuel Three.js : ombres](https://threejs.org/manual/pages/shadows.html) : une lumière ponctuelle ombrée implique six perspectives lors de la génération. Pour 14 lumières nouvellement générées, cela représente jusqu'à 84 vues d'ombre, hors torche. Ce n'est pas le coût récurrent si les cartes sont en cache.
- [Manuel WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer.html) : le backend de repli WebGL 2 n'est pas l'ancien WebGLRenderer. Les matériaux GLSL personnalisés et les modifications onBeforeCompile ne sont pas directement compatibles. Notre poussière doit être portée et validée.
- [BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html) et [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) : vérifier les limites de géométrie, les bornes et la disponibilité du multi-draw. Un lot logique n'est pas nécessairement un appel matériel unique sur chaque backend.
- [Libération des objets](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) : prévoir la propriété et le partage des ressources. Libérer une texture encore utilisée par une autre pièce peut recréer des allocations et des erreurs; un compteur non nul n'est pas à lui seul une fuite.
- [MDN : bonnes pratiques WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) et [constantes WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/Constants) : interroger les limites au démarrage, ne pas confondre limites par étage et limites combinées, éviter les lectures synchrones en boucle. Estimer les ressources en octets plutôt que prétendre mesurer la VRAM disponible.
- [MDN : requêtes de durée GPU](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query) : résultats asynchrones, extension optionnelle, mesures invalides lors d'une discontinuité.
- [Spector.js](https://github.com/BabylonJS/Spector.js) : capture ciblée du frame WebGL avec état et ressources.

La documentation publique est une référence d'API, pas une garantie de comportement exact de toutes les révisions. La tentative d'accès direct aux trois fichiers source du tag r187 n'a pas abouti; vérifier les détails internes sur la dépendance effectivement installée avant toute modification de shader.

## Matrice d'applicabilité — 100/100

Les numéros renvoient à l'article. Chaque ligne décrit une décision spécifique au projet. Statuts : A = déjà présent selon l'architecture documentée; P0 = fiabilité immédiate; P1 = optimisation à mesurer; P2 = exploration; N = non applicable actuellement; R = nécessite accord sur le profil graphique. A ne signifie pas testé sur tous les appareils.

### 1–20 : backend et calcul GPU

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 1 | P2 | Prototype isolé du monde 3D; Phaser conserve l'orchestration. |
| 2 | P2 | Tester le repli séparément sur Adreno et PC, pas seulement le chemin natif. |
| 3 | P2 | Porter le shader de poussière sur une branche expérimentale. |
| 4 | N | 5400 points déjà animés sur GPU; ne pas ajouter de simulation compute sans besoin. |
| 5 | A/P0 | Vérifier les variantes réelles aux ouvertures, pas uniquement les centres. |
| 6 | P2 | Comparer backend actuel et prototype après stabilisation des erreurs. |
| 7 | P2 | Établir une matrice Chrome Windows/Android et Safari iOS réels. |
| 8 | P2 | Exécuter les mêmes captures sur les deux backends du prototype. |
| 9 | P2 | Mesurer P99 et stalls plutôt que présumer un gain de migration. |
| 10 | P2 | Garder le catalogue de matériaux indépendant du backend. |
| 11 | P2 | Auditer les API r187 avant de modifier l'orchestration asynchrone. |
| 12 | P1 | Tester occultation de mobilier derrière cloisons; jamais supprimer les murs sur résultat retardé. |
| 13 | N | Aucun effet actuel ne justifie une texture compute inscriptible. |
| 14 | P0 | Inventorier limites et extensions au démarrage, inclure dans JSON. |
| 15 | P2 | Comparer Inspector au traceur F8 lors du prototype. |
| 16 | A | Garder la poussière animée via uniformes, pas de transfert de positions par frame. |
| 17 | N | Collisions et navigation CPU légères; conserver leur testabilité. |
| 18 | N | Le plan intérieur ne nécessite pas de terrain GPU. |
| 19 | N | Aucun noyau compute critique démontré. |
| 20 | P2 | Seulement si un benchmark montre que les soumissions restent dominantes. |

### 21–29 : assets

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 21 | N | Le mobilier procédural ne nécessite pas de décodeur glTF. |
| 22 | P1 | Préfabriquer un jeu de textures 1024 compressées, vérifier la normal map sous torche. |
| 23 | P1 | Auditer attributs inutilisés, indices et sommets du batching. |
| 24 | N | Réserver cet outillage aux futurs assets importés. |
| 25 | P1 | Comparer captures identiques du carrelage et papier peint avant adoption. |
| 26 | R | Aucun LOD dégradant les silhouettes visibles sans validation artistique. |
| 27 | A/P1 | Préserver les mipmaps et anisotropie; tester atlas sans coutures. |
| 28 | N | Si import KTX2, valider chemins relatifs GitHub Pages et transcodage réel. |
| 29 | N | Comparer les codecs uniquement si le téléchargement de modèles devient significatif. |

### 30–36 : soumission du décor

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 30 | P1 | Objectif exploratoire ~100 appels visibles mobiles, non une limite forcée. Compter les passes séparément. |
| 31 | P1 | Instancier chaises, assiettes, verres et composants de mobilier répétitifs par pièce. |
| 32 | P1 | Comparer lots hétérogènes au batching spatial de 12 unités. |
| 33 | A | Conserver le cache de matériaux; vérifier qu'il n'explose pas en variantes. |
| 34 | A/P1 | Mesurer duplication des attributs après découpe multi-matériaux; figer les matrices réellement statiques. |
| 35 | P1 | Tester array textures pour finitions de murs, sans modifier leur identité. |
| 36 | A/P0 | Tests de bornes des lots, rayons et captures pendant rotation et franchissement. |

### 37–42 : propriété des ressources

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 37 | P1 | Inventaire de propriétaires des textures et géométries; vérification au redémarrage. |
| 38 | N | Pas de dépendance actuelle aux ImageBitmap glTF. |
| 39 | P1 | Réutiliser les structures temporaires des portails si le profil CPU le justifie. |
| 40 | A | Garder les cinq familles de finitions et la paire du sol mutualisées. |
| 41 | P0 | Recenser cibles d'ombre réellement allouées, invalidées et libérées. |
| 42 | N | Pas de React; appliquer la propriété explicite au cycle de vie du jeu. |

### 43–52 : matériaux

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 43 | R | Ne réduire la précision d'un shader qu'après comparaison d'images. |
| 44 | P1 | Examiner les interpolants de la poussière et du futur shader d'éclairage. |
| 45 | P1 | Bench de divergence uniquement sur fragment shaders réellement coûteux. |
| 46 | P1 | Étudier canaux de rugosité/AO futurs; préserver espaces colorimétriques. |
| 47 | P1 | Inspecter les boucles des lumières, éviter permutations incontrôlées. |
| 48 | P1 | Vérifier plans caméra et précision aux cloisons avant solution de profondeur exotique. |
| 49 | P1 | Capturer overdraw des vitres, poussières et ombres de contact. |
| 50 | P2 | Fonctions communes pour le prototype TSL, pas de migration implicite. |
| 51 | P2 | Tester bruit organique seulement avec besoin artistique précis. |
| 52 | P0 | Stabiliser signatures de programmes; intensité et panne via données, pas changement structurel. |

### 53–62 : éclairage

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 53 | P0 | Partitionner les contributions par surface; ne pas couper arbitrairement des luminaires utiles. |
| 54 | P0 | Chronométrer et compter les six faces de chaque ombre nouvellement générée. |
| 55 | P1 | Étudier éclairage indirect/AO et visibilité statique précalculés; conserver pannes indépendantes. |
| 56 | N | Pas de soleil extérieur ni grande scène directionnelle dans le niveau actuel. |
| 57 | R | Maintenir la résolution 1024/2048 documentée; optimiser d'abord représentation et cache. |
| 58 | P1 | Réduire seulement le travail invisible, vérifier les petites ombres de mobilier. |
| 59 | P2 | Évaluer des sondes localisées sans effacer le contraste lugubre. |
| 60 | P1 | Ajuster les limites des caméras d'ombre à la géométrie réellement influencée. |
| 61 | A/P0 | Préparer cartes statiques avant première utilisation; tester invalidation et restauration. |
| 62 | A | Conserver les ombres de contact existantes, comparer leur contribution. |

### 63–72 : React Three Fiber

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 63 | A | La simulation modifie directement les objets, sans couche React. |
| 64 | A | Ne plus rendre le monde derrière le menu inactif. |
| 65 | N | Aucun système R3F d'invalidation; Phaser orchestre le jeu. |
| 66 | P1 | Profiler allocations et GC dans les portails, la navigation et le diagnostic. |
| 67 | A | Conserver le delta de jeu; mesurer séparément le temps mural non plafonné. |
| 68 | R | Pas d'adaptation automatique de qualité sans accord. |
| 69 | N | Pas de useGLTF; notre préchauffage est explicite. |
| 70 | N | Ne pas introduire React pour optimiser le rendu. |
| 71 | A/P0 | Garder les ressources de pièces résidentes; attention aux changements de structure des lumières. |
| 72 | N | Conserver le traceur natif plutôt qu'une dépendance R3F. |

### 73–82 : effets

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 73 | P2 | Aucun compositeur à ajouter tant que les erreurs P0 persistent. |
| 74 | R | Valider profondeur/AA selon pipeline réel; ne pas copier des options de framebuffer génériques. |
| 75 | R | MSAA conservé en l'absence de comparaison visuelle approuvée. |
| 76 | P2 | Éviter double tone mapping si un compositeur est adopté. |
| 77 | P2 | Réserver le halo aux bougies et ampoules; benchmark du coût. |
| 78 | R | Vérifier netteté du papier peint si alternative à MSAA. |
| 79 | P2 | Tuner les halos selon exposition et atmosphère; comparaison native. |
| 80 | R | Résolution native maintenue, pas de plafond DPR automatique. |
| 81 | P2 | Regrouper seulement les effets compatibles dans un futur pipeline. |
| 82 | P2 | Prototype d'effets natifs uniquement si migration justifiée. |

### 83–90 : démarrage et ressources

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 83 | N | Le monde est le contenu principal, pas un décor web secondaire. |
| 84 | P2 | Séparer diagnostic et outils optionnels si la taille du bundle le justifie. |
| 85 | A/P0 | Préparer les ressources requises avant ENTRER; mesurer le vrai premier usage. |
| 86 | R | Pas d'apparition de murs ou de matériaux basse qualité pendant exploration. |
| 87 | P1 | Worker pour génération/précalcul si la trace CPU révèle un blocage; pas de transfert massif par frame. |
| 88 | N | 30 pièces fixes : pas de streaming destructif pendant les portes sans preuve mémoire. |
| 89 | P1 | Vérifier cache et compression réels de GitHub Pages sur les futurs assets. |
| 90 | N | Pas de Suspense React. |

### 91–100 : mesure et validation

| N° | Statut | Décision Casa della Pasta |
|---:|:---:|---|
| 91 | P1 | Comparer stats-gl au diagnostic interne, sans doubler inutilement les mesures. |
| 92 | A | Garder le panneau d'isolation réversible existant. |
| 93 | P0 | Capturer une image normale et une image sans murs, inspecter programmes et samplers. |
| 94 | A/P0 | Distinguer compteurs du monde, passes d'ombre et HUD; tester autoReset. |
| 95 | P1 | BVH seulement si les rayons de la géométrie 3D sont un vrai goulot; collisions actuelles analytiques. |
| 96 | P0 | Tracer une traversée de porte lente puis chaude dans Chrome Performance. |
| 97 | A/P0 | PR #20 : requêtes GPU optionnelles, corrélation par frame, valeurs indisponibles explicites. |
| 98 | P0 | Tester perte/restauration du contexte et invalidation complète des ombres. |
| 99 | A/P0 | PR #20 : décomposer phases CPU, comparer debug activé/désactivé. |
| 100 | A/P2 | Conserver une boucle de simulation propriétaire; ne pas ajouter une deuxième boucle concurrente. |

## Analyse approfondie du blocage aux portes

Quatre hypothèses séparées à tester, pouvant coexister :

1. **Permutation de shaders** : les listes de lumières changent avec le frustum et la position. Comparer nombre de programmes avant/après, coût CPU de renderer.render et captures du programme. Un compteur qui augmente est un indice, pas un chronomètre de compilation.
2. **Première génération d'ombres** : une nouvelle pièce peut activer plusieurs cartes qui n'existaient pas au spawn. Compter les cartes nouvelles, les faces rendues, les pixels des cibles et la durée GPU. Garder le cache statique valable entre deux visites.
3. **Calcul de portails** : traverser l'épaisseur d'une cloison modifie les intervalles angulaires; le nombre de polygones et leurs intersections peut exploser. Chronométrer séparément l'exploration, les clips, le cache des sources et les allocations. Un worker n'est pertinent qu'après mesure.
4. **Soumission et fill-rate** : un nouveau champ de vision peut rendre plusieurs zones et multiplier les ombres et le mélange transparent. Compter les appels de rendu par passe, comparer les mêmes poses à froid et à chaud; vérifier l'overdraw.

Le renderer.info n'est pas une mesure directe du GPU. Vérifier comment la version installée réinitialise les compteurs autour des ombres. Utiliser info.autoReset=false et reset aux bornes de la frame si approprié, sans interférer avec le HUD. En mode WebGPU les noms des compteurs diffèrent. Ne pas interroger getError, getParameter ou les états des programmes à chaque draw : ils peuvent introduire des synchronisations. Ne pas utiliser gl.finish pour profiler le jeu réel.

### Coût mémoire théorique

Un RGBA8 1024² avec une chaîne complète de mipmaps représente environ 5,33 Mio; douze textures de ce format environ 64 Mio. Une carte cube 1024² à 4 octets par texel représente 24 Mio de stockage brut pour six faces; 30 cartes représenteraient 720 Mio pour cette seule composante hypothétique, hors ressources de profondeur supplémentaires. Le stockage réel dépend de l'implémentation r187, des formats, des faces effectivement allouées et du backend. Ne pas présenter cette estimation comme une mesure VRAM. Un atlas peut économiser des unités de sampler sans nécessairement économiser des octets.

### Options d'architecture de l'éclairage

| Option | Bénéfice recherché | Risque / preuve requise |
|---|---|---|
| A. Groupes de surfaces par ensemble de lumières | Réduire les samplers et calculs sans perdre les contributions locales. | Three.js WebGL standard utilise des lumières de scène; une séparation réelle exige un adaptateur ou des passes. Éviter coutures, double tone mapping et mauvais blending. |
| B. Atlas / tableau d'ombres | Réutiliser des unités de sampler, nombre de cartes découplé du nombre de bindings. | Nécessite échantillonnage, indexation, padding PCF et vérification des limites de taille/couches. Préserver les six directions et la résolution. |
| C. Visibilité statique précalculée + intensité variable | Retirer la génération répétitive, préserver les pannes. | Un lightmap unique fige les contributions; séparer celles des luminaires défectueux ou utiliser des masques de visibilité. La torche reste dynamique. |
| D. WebGPU / TSL | Explorer une architecture de données et soumissions plus flexible. | Pas un correctif automatique. Vérifier les limites de textures par étage, la compatibilité de repli, les matériaux, les captures et le coût de migration. |

Commencer par une preuve de concept A/B ou C sur deux pièces et leur porte, en conservant matériaux, torche, six pannes et résolution. Comparer à la même scène de référence. Ne pas multiplier les passes plein écran ou ajouter un G-buffer avant d'avoir mesuré le coût mémoire et les transparences. Choisir ensuite une architecture sur données, pas une réécriture générale.

## Plan de validation reproductible

- Rejouer les poses des rapports et traverser les 49 ouvertures dans les deux sens; échantillonner l'intérieur des seuils, rotation et inclinaison, orientations proches des limites. Tester torche active/inactive et états de panne.
- Tester les limites fragment réellement exposées, y compris 16 unités; vérifier les samplers déclarés par les variantes effectives et leurs autres entrées. Échec explicite en test si dépassement; ne pas simplement ignorer un programme invalide.
- Mesurer lancement à froid, temps jusqu'à ENTRER, première visite, deuxième visite, puis parcours répété. Journaliser CPU P50/P95/P99, pire frame, GPU si disponible, nouvelles permutations, cartes d'ombre, appels par passe et mémoire estimée. Inclure version, GPU, résolution et debug.
- Comparer RTX 3060 Ti sous Chrome et téléphone Adreno 830. Utiliser des parcours identiques et des captures visuelles appariées. Ne pas confondre FPS plafonnés par écran et performance maximale.
- Critères proposés : zéro erreur de compilation/liaison, zéro disparition de mur, aucun nouveau programme inattendu pendant parcours chaud, aucune croissance inexpliquée des ressources après répétitions; viser P95 <= 16,67 ms et P99 <= 33,3 ms sur les appareils cibles. À valider avec mesures, non garantis.
- Maintenir ESLint, TypeScript strict et tests de composants sans GPU. Un test navigateur ciblé peut vérifier les transitions et erreurs; la validation visuelle réelle reste nécessaire.

## Ordre des livraisons

1. P0 : instrumentation de la PR #20 et captures ciblées; établir un parcours de référence.
2. P0 : architecture d'éclairage respectant le budget de samplers; tests des seuils et des variantes. Ne pas compenser par une baisse de qualité.
3. P1 : éliminer allocations à froid et stabiliser les programmes, en mesurant la durée de démarrage.
4. P1 : instancing/batching amélioré, ressources partagées, coûts CPU des portails si confirmés.
5. P2 : compression de textures et prototype WebGPU sur branche distincte.
6. Après stabilisation : effets atmosphériques supplémentaires, avec benchmark et comparaison visuelle.

Chaque PR de rendu doit lier cette référence, préciser ses mesures avant/après, ses invariants visuels, ses risques de compatibilité et ses résultats de CI. Les techniques incompatibles avec le profil graphique actuel restent soumises à accord.
