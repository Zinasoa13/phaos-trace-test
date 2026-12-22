/**
 * Photos prises pendant les mouvements produit (table `pieces_preuve`) et
 * factures de paiement (distributions subventionnées, ventes), enrichies du contexte du mouvement : type, date, région, bénéficiaire,
 * entreprise (lot du produit), projet et ministère.
 *
 * Types de mouvement (codes stables, aussi utilisés dans les noms de fichier) :
 *  - DISTRIBUTION_GRATUITE / DISTRIBUTION_SUBVENTIONNEE ;
 *  - VENTE_REVENDEUR (agent → revendeur), VENTE_MENAGE_AGENT (agent → ménage),
 *    VENTE_MENAGE_REVENDEUR (revendeur → acheteur final) ;
 *  - RETOUR / REBUT (SAV).
 *
 * Région : pour une distribution, celle du ménage (données ménage), sinon
 * celle saisie sur le mouvement.
 *
 * Seuls les fichiers réellement stockés sur le serveur (`/uploads/...`) sont
 * retenus : les anciennes ventes ne portaient que l'URI locale du téléphone.
 *
 * Requête sans paramètre : les filtres sont appliqués à l'extérieur.
 */
const NOM_MENAGE = (alias: string) =>
  `NULLIF(TRIM(COALESCE(${alias}.anarana_sy_fanampiny_loham_pianakaviana, ${alias}.nom_chef_menage, ${alias}.nom)), '')`;

/** Type MIME d'une facture déduit de l'extension de son URL. */
const MIME_DEPUIS_URL = (colonne: string) => `CASE
    WHEN LOWER(${colonne}) LIKE '%.pdf' THEN 'application/pdf'
    WHEN LOWER(${colonne}) LIKE '%.png' THEN 'image/png'
    WHEN LOWER(${colonne}) LIKE '%.webp' THEN 'image/webp'
    ELSE 'image/jpeg' END`;

/**
 * Pièces d'un type de mouvement : photos (`pieces_preuve`) et facture de
 * paiement (colonne `facture_paiement_url` du mouvement). Une facture a pour
 * identifiant celui de son mouvement.
 */
const PIECES_AVEC_FACTURE = (
  table: string,
  colonneLien: string,
  colonneDate: string,
) => `(
    SELECT pp0.id, pp0.url_fichier, pp0.type_mime, pp0.date_capture,
           pp0.${colonneLien} AS source_id, 'PHOTO'::text AS nature
      FROM pieces_preuve pp0
     WHERE pp0.${colonneLien} IS NOT NULL
    UNION ALL
    SELECT f0.id, f0.facture_paiement_url, ${MIME_DEPUIS_URL('f0.facture_paiement_url')},
           f0.${colonneDate}, f0.id, 'FACTURE'::text
      FROM ${table} f0
     WHERE NULLIF(TRIM(f0.facture_paiement_url), '') IS NOT NULL
  )`;

const REGION_MENAGE = (alias: string) =>
  `NULLIF(TRIM(COALESCE(${alias}.faritra, ${alias}.region)), '')`;

export const SQL_PHOTOS_MOUVEMENTS = `
SELECT
  ph.*,
  org.name AS entreprise_nom,
  pj.id AS projet_id,
  COALESCE(pj.titre, ph.projet_nom_saisi) AS projet_nom,
  pj.ministere_id,
  mo.name AS ministere_nom
FROM (
  -- Distributions (gratuites / subventionnées).
  SELECT pp.id, pp.url_fichier, pp.type_mime, pp.date_capture, pp.nature,
         CASE WHEN d.canal::text = 'subventionne' THEN 'DISTRIBUTION_SUBVENTIONNEE'
              ELSE 'DISTRIBUTION_GRATUITE' END AS type_mouvement,
         d.id AS mouvement_id,
         d.date_distribution AS date_mouvement,
         COALESCE(${REGION_MENAGE('b')}, NULLIF(TRIM(d.region), '')) AS region,
         'MENAGE'::text AS beneficiaire_type,
         COALESCE(${NOM_MENAGE('b')},
                  NULLIF(TRIM(CONCAT_WS(' ', d.nom_beneficiaire, d.prenom_beneficiaire)), '')) AS beneficiaire_nom,
         p.numero_serie::text AS numero_serie,
         lp.id_entreprise_ref AS entreprise_id,
         COALESCE((SELECT pjd.id FROM projets pjd WHERE pjd.distribution_id = d.id LIMIT 1), b.projet_id) AS projet_ref,
         NULLIF(TRIM(d.nom_projet), '') AS projet_nom_saisi
    FROM ${PIECES_AVEC_FACTURE('distributions', 'distribution_id', 'date_distribution')} pp
    JOIN distributions d ON d.id = pp.source_id
    LEFT JOIN beneficiaires b ON b.id = COALESCE(
      d.menage_id,
      (SELECT bd.id FROM beneficiaires bd WHERE bd.distribution_id = d.id LIMIT 1))
    LEFT JOIN produits p ON p.id = d.produit_id
    LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id

  UNION ALL
  -- Ventes (agent → revendeur, agent → ménage, revendeur → acheteur final).
  SELECT pp.id, pp.url_fichier, pp.type_mime, pp.date_capture, pp.nature,
         v.type_vente::text,
         v.id,
         v.date_vente,
         COALESCE(NULLIF(TRIM(v.region), ''), ${REGION_MENAGE('b')}),
         CASE v.type_vente::text
           WHEN 'VENTE_REVENDEUR' THEN 'REVENDEUR'
           WHEN 'VENTE_MENAGE_AGENT' THEN 'MENAGE'
           ELSE 'ACHETEUR' END,
         CASE v.type_vente::text
           WHEN 'VENTE_REVENDEUR' THEN COALESCE(
             NULLIF(TRIM(CONCAT_WS(' ', ur."firstName", ur."lastName")), ''),
             NULLIF(TRIM(v.nom_acheteur), ''))
           WHEN 'VENTE_MENAGE_AGENT' THEN COALESCE(${NOM_MENAGE('b')}, NULLIF(TRIM(v.nom_acheteur), ''))
           ELSE NULLIF(TRIM(v.nom_acheteur), '') END,
         vp.numero_serie,
         vp.entreprise_id,
         b.projet_id,
         NULL::text
    FROM ${PIECES_AVEC_FACTURE('ventes', 'vente_id', 'date_vente')} pp
    JOIN ventes v ON v.id = pp.source_id
    LEFT JOIN beneficiaires b ON b.id = v.menage_id
    LEFT JOIN users ur ON ur.id = v.revendeur_cree_id
    LEFT JOIN LATERAL (
      SELECT STRING_AGG(DISTINCT p0.numero_serie::text, ', ') AS numero_serie,
             (ARRAY_AGG(lp0.id_entreprise_ref) FILTER (WHERE lp0.id_entreprise_ref IS NOT NULL))[1] AS entreprise_id
        FROM produits p0
        LEFT JOIN lots_produit lp0 ON lp0.id = p0.lot_produit_id
       WHERE p0.id IN (SELECT vp0.produit_id FROM vente_produits vp0 WHERE vp0.vente_id = v.id)
          OR (v.qr_code_foyer IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM vente_produits vpx WHERE vpx.vente_id = v.id)
              AND (p0.numero_serie = TRIM(v.qr_code_foyer)
                   OR p0.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = TRIM(v.qr_code_foyer))))
    ) vp ON TRUE

  UNION ALL
  -- Retours en entrepôt (SAV).
  SELECT pp.id, pp.url_fichier, pp.type_mime, pp.date_capture, 'PHOTO',
         'RETOUR', r.id, r.date_retour,
         COALESCE(NULLIF(TRIM(r.region), ''), ${REGION_MENAGE('b')}),
         CASE WHEN b.id IS NOT NULL THEN 'MENAGE' END,
         ${NOM_MENAGE('b')},
         p.numero_serie::text, lp.id_entreprise_ref, b.projet_id, NULL::text
    FROM pieces_preuve pp
    JOIN retours r ON r.id = pp.retour_id
    LEFT JOIN produits p ON p.id = r.produit_id
    LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
    LEFT JOIN LATERAL (
      SELECT bb.* FROM beneficiaires bb WHERE bb.produit_id = r.produit_id LIMIT 1
    ) b ON TRUE

  UNION ALL
  -- Mises au rebut (SAV).
  SELECT pp.id, pp.url_fichier, pp.type_mime, pp.date_capture, 'PHOTO',
         'REBUT', rb.id, rb.date_rebut,
         COALESCE(NULLIF(TRIM(rb.region), ''), ${REGION_MENAGE('b')}),
         CASE WHEN b.id IS NOT NULL THEN 'MENAGE' END,
         ${NOM_MENAGE('b')},
         p.numero_serie::text, lp.id_entreprise_ref, b.projet_id, NULL::text
    FROM pieces_preuve pp
    JOIN rebuts rb ON rb.id = pp.rebut_id
    LEFT JOIN produits p ON p.id = rb.produit_id
    LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
    LEFT JOIN LATERAL (
      SELECT bb.* FROM beneficiaires bb WHERE bb.produit_id = rb.produit_id LIMIT 1
    ) b ON TRUE
) ph
LEFT JOIN organizations org ON org.id = ph.entreprise_id
LEFT JOIN projets pj ON pj.id = ph.projet_ref
LEFT JOIN organizations mo ON mo.id = pj.ministere_id
WHERE ph.url_fichier ~ '/uploads/(preuves|sav)/[^/]+$'
`;

export const TYPES_MOUVEMENT_PHOTO = [
  'DISTRIBUTION_GRATUITE',
  'DISTRIBUTION_SUBVENTIONNEE',
  'VENTE_REVENDEUR',
  'VENTE_MENAGE_AGENT',
  'VENTE_MENAGE_REVENDEUR',
  'RETOUR',
  'REBUT',
] as const;

export type TypeMouvementPhoto = (typeof TYPES_MOUVEMENT_PHOTO)[number];

export const NATURES_PIECE = ['PHOTO', 'FACTURE'] as const;

export const TYPES_BENEFICIAIRE_PHOTO = [
  'MENAGE',
  'ACHETEUR',
  'REVENDEUR',
] as const;
