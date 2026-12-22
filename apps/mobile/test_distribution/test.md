# Rapport SQL — état des distributions en base

## Résumé

La connexion au conteneur PostgreSQL `phaos_postgres` et à la base `phaos_trace_db` a réussi avec l’utilisateur `phaos_admin`. Les requêtes effectuées sont des lectures (`SELECT` et métadonnées); aucune donnée n’a été créée, modifiée ou supprimée.

**Résultat principal : aucune distribution n’est actuellement enregistrée dans `public.distributions`** (0 ligne). Il n’y a donc ni statut de synchronisation Dolibarr, ni preuve associée, ni ménage relié à un mouvement de distribution dans cette base.

Les données de produits indiquent toutefois **25 produits prêts selon les critères du flux** : en stock, conformité `valide`, unité disponible et QR actif. Cinq autres produits sont `en_attente` / `non_conforme`, ils ne sont pas inclus dans ce total.

## Connexion et horodatage

Commande exécutée sans terminal interactif :

```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db
```

La requête `SELECT current_database(), current_user, now()` a renvoyé :

- Base : `phaos_trace_db`
- Utilisateur PostgreSQL : `phaos_admin`
- Horodatage renvoyé par le serveur : `2026-12-05 09:07:03.184995+00`

## Tables examinées

Les tables liées au flux identifiées dans le schéma `public` sont `distributions`, `produits`, `codes_qr`, `beneficiaires` et `pieces_preuve`. La table des ménages est nommée `beneficiaires` dans cette base; il n’existe pas de table `menages` sous ce nom.

Les colonnes utiles observées comprennent :

- `distributions` : `produit_id`, `menage_id`, `canal`, `statut_paiement`, dates, coordonnées et champs de synchronisation Dolibarr.
- `produits` : `statut_stock`, `statut_conformite`, `unites`, `code_qr_id`, `entrepot_id`.
- `codes_qr` : `produit_id`, `statut`, dates de génération et d’activation.
- `beneficiaires` : `distribution_id`, `produit_id`, `achat_validee` et les informations du ménage.
- `pieces_preuve` : `distribution_id`, `source_id`, `source_type` et les métadonnées du justificatif.

## Volumétrie observée

| Table | Lignes |
|---|---:|
| `distributions` | **0** |
| `produits` | 30 |
| `codes_qr` | 30 |
| `beneficiaires` | 579 |
| `pieces_preuve` | 0 |

La requête regroupant les distributions par canal, statut de paiement et statut Dolibarr n’a renvoyé aucune ligne. Les dates de première et dernière distribution sont donc absentes.

## État des produits, QR et ménages

### Produits

| Statut stock | Conformité | Nombre de produits | Somme des unités |
|---|---|---:|---:|
| `en_stock` | `valide` | 25 | 25 |
| `en_attente` | `non_conforme` | 5 | 5 |

### QR codes

| Statut QR | Nombre |
|---|---:|
| `active` | 30 |
| `distribue` | 0 |

Les 30 produits ont un QR lié via `produits.code_qr_id`; 30 de ces QR sont actifs et aucun n’a le statut `distribue`.

### Ménages

- Ménages enregistrés : 579.
- Avec un `distribution_id` renseigné : 0.
- Avec un achat validé (`achat_validee = true`) : 0.
- Avec un `produit_id` renseigné : 0.

## Tests SQL effectués

Les requêtes suivantes sont des contrôles de lecture. Les résultats décrivent l’état au moment de la connexion.

### 1. Comptage des tables

```sql
SELECT 'distributions' AS table_name, count(*) AS rows FROM distributions
UNION ALL SELECT 'produits', count(*) FROM produits
UNION ALL SELECT 'codes_qr', count(*) FROM codes_qr
UNION ALL SELECT 'beneficiaires', count(*) FROM beneficiaires
UNION ALL SELECT 'pieces_preuve', count(*) FROM pieces_preuve
ORDER BY table_name;
```

Résultat pertinent : `distributions = 0`, `pieces_preuve = 0`.

### 2. Vérification des statuts réels des produits

```sql
SELECT statut_stock, statut_conformite, count(*) AS produits,
       coalesce(sum(unites), 0) AS unites
FROM produits
GROUP BY statut_stock, statut_conformite
ORDER BY statut_stock, statut_conformite;
```

Résultat : 25 `en_stock` / `valide` et 5 `en_attente` / `non_conforme`.

### 3. Comptage des produits répondant aux critères d’éligibilité

```sql
SELECT count(*) AS produits_eligibles_distribution
FROM produits p
JOIN codes_qr q ON q.id = p.code_qr_id
WHERE p.statut_stock = 'en_stock'
  AND p.statut_conformite IN ('conforme', 'valide')
  AND p.unites > 0
  AND q.statut = 'active';
```

Résultat : **25 produits éligibles**.

### 4. Contrôle des produits/QR au statut distribué

```sql
SELECT count(*) FILTER (WHERE p.statut_stock = 'distribue') AS produits_statut_distribue,
       count(*) FILTER (WHERE q.statut = 'distribue') AS qrs_statut_distribue,
       count(*) FILTER (
         WHERE p.statut_stock = 'distribue' AND d.id IS NULL
       ) AS produits_distribues_sans_mouvement
FROM produits p
LEFT JOIN codes_qr q ON q.id = p.code_qr_id
LEFT JOIN distributions d ON d.produit_id = p.id;
```

Résultat : `0`, `0`, `0`.

### 5. Contrôles de références, statuts et preuves

```sql
SELECT count(*) AS distributions_sans_produit
FROM distributions d
LEFT JOIN produits p ON p.id = d.produit_id
WHERE p.id IS NULL;

SELECT count(*) AS mouvements_avec_statuts_non_distribues
FROM distributions d
JOIN produits p ON p.id = d.produit_id
LEFT JOIN codes_qr q ON q.id = p.code_qr_id
WHERE p.statut_stock <> 'distribue'
   OR q.statut IS DISTINCT FROM 'distribue';

SELECT count(*) AS preuves_associees_distribution
FROM pieces_preuve
WHERE distribution_id IS NOT NULL;

SELECT count(*) AS menages_lies_a_une_distribution_valide
FROM beneficiaires b
JOIN distributions d ON d.id = b.distribution_id;
```

Résultats : 0 dans les quatre contrôles. Les deux vérifications de cohérence entre distribution, produit et QR sont nécessairement vides tant qu’aucune distribution n’existe; elles ne prouvent pas le succès d’un mouvement réel.

### 6. Valeurs d’énumération

Les valeurs SQL observées incluent `en_stock`, `en_attente`, `distribue` pour le stock; `active`, `bloque`, `distribue`, `non-attribue`, `reserve` pour les QR; et `conforme`, `valide`, `non_conforme` ainsi que d’autres états de conformité.

Une première requête exploratoire a utilisé la valeur inexistante `conformes` (pluriel) et PostgreSQL l’a refusée comme valeur d’énumération. Elle a été corrigée en `conforme`; la requête corrigée a réussi et aucune donnée n’a été modifiée.

## Diagnostic

1. **Il n’y a pas encore de distribution persistée côté serveur** dans cette base. La vue Web des distributions devrait donc être vide pour cet état de base.
2. **25 produits sont disponibles pour un test de distribution** selon les critères SQL ci-dessus. Les 5 autres ne sont pas admissibles avec leur état courant.
3. **Aucun stock produit ni QR n’est marqué distribué** et aucun justificatif n’est associé à une distribution.
4. Les 579 ménages sont présents, mais aucun n’a de `distribution_id` renseigné.
5. Une distribution encore en attente dans la file SQLite du mobile ne serait pas visible dans PostgreSQL tant que son POST n’a pas été accepté par l’API. Cette vérification a porté uniquement sur PostgreSQL; la base SQLite locale du téléphone n’a pas été interrogée.

## Conclusion et suite conseillée

La base PostgreSQL répond correctement, mais ne contient aucun mouvement de distribution à consulter. Pour vérifier le flux de bout en bout, soumettre une distribution avec l’application mobile, puis relancer les comptages et contrôles ci-dessus. Il faudra alors confirmer qu’une ligne apparaît dans `distributions`, que le produit et son QR passent à `distribue`, qu’une preuve est liée si elle a été envoyée et que le statut Dolibarr reflète le résultat de synchronisation.
