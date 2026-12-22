# Rapport d'audit — Commandes, expéditions, livraisons et transferts

## Résumé

L'audit et le nettoyage ont été réalisés sur les flux obsolètes de commande,
d'expédition, de livraison, de transfert et de contrôle d'inventaire. Les
entrepôts et l'affectation des produits à leur entrepôt ont été conservés.
Les builds passent; les tests ciblés du stock, des produits et des QR passent.
La suite API complète n'est toutefois pas entièrement verte, et `schema:log`
signale encore une différence indépendante de cette tâche sur `projet_regions`.

## Nettoyage du code actif

- Les modules, routes et écrans dédiés aux flux retirés ne sont plus présents
  dans les modules API, les routes et écrans Web ou la navigation Mobile.
- Les entités et services actifs ne conservent plus les états de stock
  `EN_TRANSIT`/`RESERVE`, les compteurs de transit, ni la logique d'ajustement
  de stock correspondante.
- Le module Entrepôts conserve la consultation et l'affectation des produits,
  ainsi que les ajustements de stock nécessaires. Une tentative d'ajustement
  qui rendrait le stock négatif est refusée.
- Les références textuelles génériques restantes dans des commentaires et
  fixtures ont été reformulées afin de distinguer les fonctionnalités retirées
  des opérations de synchronisation encore actives.
- `PiecePreuve` est localisée dans le module de preuves; les références actives
  ont été mises à jour.

Les anciennes migrations historiques sont conservées: elles décrivent
l'évolution des bases existantes et ne constituent pas des routes ou du code
fonctionnel actif.

## Entrepôts et données préservées

- La relation `Produit.entrepot_id` et son association à `Entrepot` sont
  préservées. Les services continuent d'affecter les produits à l'entrepôt et
  de mettre à jour le stock lors des opérations supportées.
- La base auditée contient 1 entrepôt et 30 produits; les 30 produits ont un
  `entrepot_id` non nul qui référence un entrepôt existant.
- Il n'existe pas de table physique `lots` dans ce schéma. Les données de lots
  sont représentées par `lots_produit` et `lots_import` (respectivement 6 et
  8 lignes au moment du contrôle). Ces tables ne portent pas de colonne
  `entrepot_id`; l'affectation au stock est portée par `produits.entrepot_id`.
  Aucune relation `Lot -> Entrepot` inexistante n'a été ajoutée.
- Les tables `retours` et `rebuts` conservent leurs clés étrangères vers
  `entrepots`; elles étaient vides lors du contrôle.

## Base de données et migrations

- Les tables obsolètes ciblées (`commande_produits`, `commandes`,
  `expedition_produits`, `expeditions`, `livraisons`, les tables de transfert
  et les tables de contrôle d'inventaire) sont absentes du schéma vérifié.
- Les migrations de nettoyage 179680 et 179681 sont enregistrées comme
  appliquées. La source `1796810000000-CleanupResidualStockTransit.ts`,
  absente du dépôt au départ de l'audit, a été rétablie pour maintenir la
  cohérence entre les sources et l'historique TypeORM.
- `migration:show` reconnaît les migrations et `migration:run` s'est terminé
  avec « No migrations are pending »; aucune modification supplémentaire de
  la base n'était requise.
- `schema:log` indique encore des écarts sur `projet_regions` (colonne,
  index et contraintes). Ils sont sans lien apparent avec les tables visées
  et n'ont pas été modifiés dans le cadre de cette tâche.

## Vérifications et tests

| Vérification | Résultat |
| --- | --- |
| Build API (`pnpm --filter api run build`) | Réussi |
| Build Web (`pnpm --filter web run build`) | Réussi; avertissement non bloquant sur la taille du bundle principal |
| TypeScript Mobile (`pnpm --filter mobile exec tsc --noEmit`) | Réussi |
| `migration:show` et `migration:run` | Réussis; aucune migration en attente |
| Tests ciblés Entrepôts, Produits et QR | Réussis après correction: 3 suites, 28 tests |
| Tests ciblés Dolibarr | Réussis: 1 suite, 15 tests |
| Suite API complète | 183 tests; 30 réussis et 3 suites en échec lors de l'exécution précédente |
| Runner `test:unitaires` | 15 suites réussies; 3 tests Distribution échouent sur des mocks incomplets (`ProjetRegion.createQueryBuilder`) |
| Démarrage API | Réussi (`Nest application successfully started`); `GET /` répond 401 car la route est protégée |
| Arrêt du serveur de vérification | Réussi; le port 3000 n'écoute plus |
| `git diff --check` | Réussi; seuls des avertissements de conversion LF/CRLF ont été affichés |

Les deux échecs de chargement Jest de la suite API complète sont liés au
chargement ESM de `@nestjs/typeorm`. Le troisième échec de cette exécution
concernait l'apostrophe du message attendu dans le test Entrepôts; le test a
été corrigé, puis la suite ciblée a confirmé le résultat. Les erreurs des
tests Distribution du runner unitaire sont dues à des mocks qui n'implémentent
pas `ProjetRegion.createQueryBuilder`; elles ne sont pas causées par le
nettoyage des flux obsolètes.

## Conclusion

Les fonctionnalités obsolètes vérifiées sont retirées du code actif et le
schéma PostgreSQL ne contient plus leurs tables. L'affectation des produits
aux entrepôts, les données existantes et les opérations de stock conservées
sont intactes. Les builds et tests ciblés passent. La suite complète reste
partiellement bloquée par les problèmes Jest et mocks signalés ci-dessus; le
schéma n'est pas entièrement synchronisé à cause des écarts indépendants de
`projet_regions`.