# Recherche complémentaire — diagnostic des scènes Three.js lentes

## Source principale — texte intégral fourni par le propriétaire du projet

Peter Csipkay, [Why Is My Three.js Scene Slow? A Step-by-Step Debugging Walkthrough](https://threejsresources.com/blog/why-is-my-three-js-scene-slow), Three.js Resources, 1er décembre 2026, 9 min de lecture. API vérifiées par l'auteur sur r186. Texte intégral transmis dans la conversation le 5 décembre 2026 et lu, y compris la checklist et la FAQ. L'accès direct à la page avait échoué; cette analyse s'appuie maintenant sur le texte fourni.

Voir également [l'analyse des 100 conseils Utsubo](threejs-performance-reference.md).

## Méthodologie complète du guide

Le guide distingue quatre familles de problèmes : préparation CPU, coût des pixels, traitement des sommets et blocages intermittents. Une scène peut cumuler ces causes. L'objectif est de mesurer avant de modifier le rendu.

### Étape 1 — Temps par image plutôt que FPS

À 60 Hz, une image dispose de 16,7 ms; à 120 Hz, de 8,3 ms. La cadence limitée par le rafraîchissement masque la marge disponible. L'auteur propose le panneau MS de Stats et une capture de cinq secondes dans Chrome Performance; le panneau MS mesure le travail JavaScript délimité par begin/end, pas la durée GPU. Le profil doit être vérifié sur l'appareil cible le plus lent. Un ralentissement CPU artificiel de 4x ou 6x peut aider à explorer les coûts CPU mais ne reproduit pas un GPU mobile.

Application au jeu : réutiliser notre traceur par frame et ses mesures GPU asynchrones; distinguer cadence, temps CPU par phase et durée GPU. Comparer P50/P95/P99, maximum et première visite à une visite répétée.

### Étape 2 — Compteurs renderer.info

Le guide recommande des relevés périodiques des appels, triangles, géométries, textures et programmes. Les noms diffèrent avec WebGPURenderer, qui fournit également une taille mémoire des textures. Pour plusieurs render() dans une frame, désactiver autoReset et réinitialiser explicitement au début de la frame.

Repères de l'audit de l'auteur pour un téléphone milieu de gamme (non des limites universelles) :

| Métrique | Repère |
|---|---|
| Appels de rendu | < 100 confortable; environ 300 peut devenir coûteux |
| Triangles | Environ 500 000 |
| Mémoire des textures GPU | < 150 Mo |
| Programmes | Minimiser les variantes inutiles |

Les passes d'ombre répètent les dessins des objets concernés; chaque lumière ponctuelle nécessite six vues lors de la génération de sa carte. Une augmentation persistante des ressources après des parcours répétés justifie un audit de leur durée de vie. Retirer un objet de la scène ne libère pas automatiquement ses ressources; respecter la propriété des ressources partagées avant dispose().

Application : ajouter les géométries et une estimation documentée des octets GPU au rapport. Vérifier les frontières de reset de Three.js r187 pour distinguer monde, ombres et HUD Phaser. Ne pas comparer le nombre de lots statiques au budget des appels réellement soumis par image.

### Étape 3 — Test discriminant de résolution

Le guide propose temporairement setPixelRatio(0.5). Pour comparer à notre configuration native, utiliser la moitié du DPR initial afin de diviser par quatre la surface du drawing buffer. Fixer pose, dimensions CSS, torche, état des lumières, ombres et paramètres; enregistrer plusieurs images à chaud aux deux résolutions, puis restaurer exactement le DPR original.

Si la durée GPU chute nettement, suspecter le coût des fragments et l'overdraw; si elle varie peu, examiner CPU, géométrie, ombres à résolution fixe et blocages. Ce test n'est pas une preuve binaire CPU/GPU : plusieurs coûts peuvent coexister. Les plafonds DPR recommandés par l'auteur ne sont pas adoptés comme réglages de production.

### Étape 4 — Capture Spector.js

Inspecter les appels d'une image WebGL, les programmes, textures liées et rendus intermédiaires. Rechercher des dessins inattendus, répétitions instanciables, textures disproportionnées et variantes excessives. Spector.js ne capture pas le backend WebGPU natif; l'auteur propose forceWebGL pour un renderer WebGPU. Ce repli peut toutefois présenter un coût différent du backend natif.

Application : capturer une image normale, une au seuil d'une porte et une avec murs absents. Identifier le draw d'un mur texturé, ses samplers et son programme, les passes d'ombre et les objets réellement dessinés. Utiliser séparément une trace temporelle Chrome pour le blocage; l'instrumentation Spector peut perturber le temps de la frame.

### Étape 5 — Corriger le goulot mesuré puis mesurer de nouveau

| Goulot | Techniques du guide | Adaptation au projet |
|---|---|---|
| Soumission CPU | InstancedMesh, BatchedMesh, fusion statique, matériaux partagés, atlas; réutiliser objets temporaires | Comparer au batching existant; profiler les allocations et traversées de portails, éviter les lectures de layout dans la boucle |
| Fragments | DPR, effets plein écran, overdraw, matériaux moins coûteux | Test DPR uniquement en debug; mesurer poussière et transparences; préserver la qualité native en production |
| Sommets | Simplification, LOD, frustum culling et bornes correctes | Vérifier le coût réel des géométries et les bornes; pas de dégradation visuelle non approuvée |
| Blocages intermittents | compileAsync, KTX2, réutilisation des objets pour réduire GC | Préparer les variantes valides et textures; stabiliser les signatures de lumières; profiler les allocations à froid |
| Scène statique | Rendu sur demande | Déjà pertinent pour le menu; pas pour l'exploration animée et les pannes électriques |

Le guide mentionne également un audit headless d'une URL publique, des ressources de formation et une offre commerciale. Un audit externe ne remplace pas les traces des appareils réels et n'a pas été lancé dans cette recherche.

### Checklist et FAQ — transposition

1. Mesurer sur l'appareil cible avec Chrome Performance.
2. Relever les compteurs à une cadence raisonnable, avec reset explicite si plusieurs passes render().
3. Comparer les deux résolutions en diagnostic temporaire.
4. Inspecter un frame avec Spector.js.
5. Corriger un facteur à la fois puis répéter le benchmark.

La FAQ reprend la lecture des appels selon le renderer, les budgets indicatifs, le test de résolution, la restriction WebGL de Spector et la distinction entre compilations/transferts à froid et coût régulier. Les trois suspects signalés pour le code généré par IA (matériaux dupliqués, allocations en boucle, DPR élevé) doivent être vérifiés plutôt qu'assumés. Les matériaux sont déjà mutualisés dans une partie de notre décor; le DPR natif est intentionnel.

## Ce que cette source ajoute aux travaux en cours

Le test A/B de résolution et l'inspection d'une image défectueuse constituent les deux prochains diagnostics discriminants, en complément du rapport F8/F9. La compilation et les uploads à froid restent des hypothèses fortes, mais la documentation ne prouve pas la cause précise de tous nos blocages. La saturation des samplers observée dans nos rapports exige un correctif architectural indépendamment de la cadence moyenne.

## Sources complémentaires effectivement consultées

1. Peter Csipkay, [WebGL Explained](https://threejsresources.com/webgl), même éditeur que le lien demandé, vérifié le 31 août 2026, Three.js 0.181.1. La soumission CPU, le coût des fragments, les textures résidentes et les transparences méritent un profilage séparé. Le passage à WebGPU ne remplace pas l'optimisation des assets.
2. 3D Asset, [Why your three.js scene freezes: shader recompilation and light count](https://3d-asset.com/guides/threejs-shader-recompilation-light-count/), 5 novembre 2026. Expérience sur r180, Chrome/ANGLE et RTX 4060 Laptop : masquer une lumière a ajouté 48 programmes et coûté environ 4,8 s; annuler son intensité n'a ajouté aucun programme. Les mesures de rendu incluent une lecture GPU synchronisante : elles ne sont pas directement comparables à notre cadence de frames. Une configuration constante a un coût par fragment même quand ses lumières sont éteintes.
3. [Documentation WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html). Le renderer exige WebGL 2; les erreurs de compilation ou de liaison empêchent l'affichage des matériaux concernés. Garder le diagnostic actif pendant le développement.

## Analyse originale appliquée à Casa della Pasta

### P0 : tester la stabilité structurelle des lumières

Le code vérifié dans src/game.ts affecte light.visible à partir de createLightVisibility(camera) dans updateLighting. Cette sélection varie avec la pose du joueur. La recherche complémentaire donne une hypothèse très précise à tester : la modification du nombre de lumières et d'ombres entraîne des variantes de programmes différentes. La compilation froide peut bloquer même sur un GPU puissant. Les rapports historiques concordent avec cette hypothèse, mais ne démontrent pas que chaque stall a cette origine.

Ne pas simplement remplacer visible=false par intensity=0 sur toutes les lumières du restaurant : cela pourrait conserver un nombre excessif de samplers et augmenter le coût permanent. Ne pas remplacer non plus l'intensité calculée des pannes par une valeur fixe.

Proposer une expérience isolée sur deux pièces et un passage, avec le même ensemble valide de lumières et d'ombres conservé de part et d'autre. Comparer la sélection variable à une structure stable et des intensités pilotées par données. Mesurer avant toute généralisation. Si le nombre de contributions utiles dépasse la capacité d'une variante, évaluer une partition par surface ou un atlas d'ombres; aucun plafond arbitraire ne doit éteindre les contributions visibles.

### Distinguer les causes au lieu d'optimiser au hasard

| Hypothèse | Mesure / test discriminant |
|---|---|
| Compilation de variantes | Nouveaux identifiants de programmes et signature des compteurs de lumières/ombres; capture Chrome des appels de compilation, liaison et attente pilote. |
| Allocation GPU à froid | Compteurs de textures et buffers, première utilisation d'ombres; recherche de transferts dans la trace. |
| Coût CPU des portails | Durée de portalVisibility et lightSelectionAndFaults, nombre de polygones et intersections de la PR #20. |
| Coût de dessin | Appels par passe, CPU de soumission, triangles et fragmentation spatiale des lots. |
| Coût par pixel | Comparaison diagnostique temporaire de résolution ou d'effets à pose constante; aucune modification permanente de qualité. |
| Pression mémoire | Évolution des ressources après un parcours répété, estimation des octets par format et taille, événements de perte du contexte. |
| Logiciel / mauvais adaptateur | Identifier le renderer effectif; ne pas utiliser la CI logicielle comme benchmark RTX/Adreno. |

### Protocole de reproduction

Sur le même build, enregistrer à froid puis à chaud le franchissement d'une même porte, suivi d'une rotation dans chaque pièce. Garder la torche et les paramètres de rendu identiques. Utiliser F9 lors d'une anomalie et F8 pour exporter le traceur de la PR #20. Comparer le numéro de frame, l'identifiant de pièce, les signatures lumineuses, les ombres en attente et les temps CPU/GPU. Si nécessaire, capturer la même transition dans Chrome Performance.

Le chronométrage GPU est facultatif et asynchrone. Ne pas ajouter de readPixels, gl.finish ou de requêtes synchrones répétées au rendu de production pour imiter les mesures d'un article. Ne pas confondre le nombre de programmes, le temps CPU de renderer.render et une durée de compilation directement mesurée.

## Décisions proposées et limites

- Stabiliser d'abord le pipeline lumineux, en respectant les limites fragment et les contributions de la torche, des bougies et des luminaires défectueux.
- Conserver le batching et les textures partagées existants; les évaluer séparément si le profil le justifie.
- La première expérience est une comparaison mesurable, pas une nouvelle migration générale.
- Le résultat publié concerne r180, pas une validation du comportement interne r187 ni un benchmark de notre jeu.
- Le texte de l'article demandé a été lu intégralement; la méthodologie ci-dessus est fondée sur cette copie. Les résultats d'autres publications et nos propositions restent identifiés séparément. Aucune mesure externe n'a été exécutée et aucun correctif de rendu n'est livré ici.
