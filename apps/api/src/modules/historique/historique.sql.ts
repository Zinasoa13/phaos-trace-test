/**
 * Journal unifié des mouvements produit (source de vérité de l'historique).
 *
 * Chaque ligne = un événement daté sur un produit : entrée en stock,
 * activation QR, vente (agent → revendeur, agent → ménage, revendeur →
 * acheteur final), distribution, retour, rebut, suivi d'usage SAV,
 * activation de garantie.
 *
 * Règles de rattachement :
 *  - entreprise : un produit appartient à l'entreprise propriétaire de son lot
 *    (`lots_produit.id_entreprise_ref`). C'est le seul lien fiable : la colonne
 *    `produits.entreprise` est une marque, et l'entrepôt peut être partagé.
 *  - projet (ministère / bailleur) : projet de la distribution
 *    (`projets.distribution_id`), sinon projet du ménage concerné, sinon
 *    projet du ménage bénéficiaire du produit.
 *
 * La requête ne contient AUCUN paramètre : elle peut être imbriquée telle
 * quelle dans un QueryBuilder (`(${SQL_JOURNAL_MOUVEMENTS}) j`) ou une requête
 * brute ; le périmètre est appliqué à l'extérieur.
 */
export const SQL_JOURNAL_MOUVEMENTS = `
SELECT
  mv.type,
  mv.sous_type,
  mv.source_id,
  mv.date_mouvement,
  mv.produit_id,
  COALESCE(p.numero_serie, mv.numero_serie) AS numero_serie,
  p.modele,
  lp.code_lot,
  lp.id_entreprise_ref AS entreprise_id,
  org.name AS entreprise_nom,
  COALESCE(mv.menage_id, b_suivi.id) AS menage_id,
  COALESCE(
    NULLIF(TRIM(COALESCE(b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom, b_suivi.anarana_sy_fanampiny_loham_pianakaviana, b_suivi.nom_chef_menage, b_suivi.nom)), ''),
    mv.personne_nom
  ) AS menage_nom,
  mv.revendeur_id,
  NULLIF(TRIM(CONCAT_WS(' ', ur."firstName", ur."lastName")), '') AS revendeur_nom,
  COALESCE(ur."phoneNumber", ur.telephone) AS revendeur_telephone,
  mv.acheteur_nom,
  mv.acheteur_telephone,
  mv.acheteur_adresse,
  mv.agent_id,
  NULLIF(TRIM(CONCAT_WS(' ', ua."firstName", ua."lastName")), '') AS agent_nom,
  mv.entrepot_id,
  COALESCE(e.nom, e.libelle_lieu, e.code) AS entrepot_nom,
  mv.distribution_id,
  pj.id AS projet_id,
  pj.titre AS projet_titre,
  pj.ministere_id AS projet_ministere_id,
  pj.bailleur_id AS projet_bailleur_id,
  COALESCE(mv.region, b.faritra, b.region) AS region,
  mv.motif,
  mv.details,
  mv.montant
FROM (
  -- Entrée du produit en stock (création / import).
  SELECT 'ENTREE'::text AS type, NULL::text AS sous_type, p0.id::text AS source_id,
         p0.date_creation AS date_mouvement, p0.id AS produit_id, p0.numero_serie::text AS numero_serie,
         NULL::uuid AS menage_id, NULL::text AS personne_nom, NULL::uuid AS revendeur_id,
         NULL::text AS acheteur_nom, NULL::text AS acheteur_telephone, NULL::text AS acheteur_adresse,
         NULL::uuid AS agent_id, p0.entrepot_id AS entrepot_id, NULL::uuid AS distribution_id,
         NULL::uuid AS projet_direct, NULL::text AS region, NULL::text AS motif,
         p0.reference_lot::text AS details, NULL::numeric AS montant, NULL::text AS id_menage_texte
    FROM produits p0

  UNION ALL
  -- Activation du QR code du produit.
  SELECT 'ACTIVATION_QR', NULL, cq.id::text, cq.date_activation, cq.produit_id, NULL,
         NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
         cq.code::text, NULL, NULL
    FROM codes_qr cq
   WHERE cq.produit_id IS NOT NULL AND cq.date_activation IS NOT NULL

  UNION ALL
  -- Ventes : une ligne par produit vendu (lignes de vente, sinon QR foyer saisi).
  SELECT 'VENTE', v.type_vente::text, v.id::text, v.date_vente, vp.produit_id, vp.numero_serie,
         v.menage_id, NULL,
         CASE v.type_vente::text
           WHEN 'VENTE_MENAGE_REVENDEUR' THEN v.vendeur_agent_id
           WHEN 'VENTE_REVENDEUR' THEN v.revendeur_cree_id
         END,
         CASE WHEN v.type_vente::text = 'VENTE_MENAGE_REVENDEUR' THEN v.nom_acheteur::text END,
         CASE WHEN v.type_vente::text = 'VENTE_MENAGE_REVENDEUR' THEN v.telephone_acheteur::text END,
         CASE WHEN v.type_vente::text = 'VENTE_MENAGE_REVENDEUR' THEN v.adresse_village_fokontany::text END,
         CASE WHEN v.type_vente::text <> 'VENTE_MENAGE_REVENDEUR' THEN v.vendeur_agent_id END,
         NULL, NULL, NULL, v.region::text, NULL, v.qr_code_foyer::text, v.montant_total::numeric, NULL
    FROM ventes v
    LEFT JOIN LATERAL (
      SELECT vp0.produit_id, vp0.numero_serie::text AS numero_serie
        FROM vente_produits vp0
       WHERE vp0.vente_id = v.id
      UNION ALL
      SELECT * FROM (
        SELECT pq.id, pq.numero_serie::text
          FROM produits pq
         WHERE v.qr_code_foyer IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM vente_produits vpx WHERE vpx.vente_id = v.id)
           AND (pq.numero_serie = TRIM(v.qr_code_foyer)
                OR pq.id IN (SELECT cqx.produit_id FROM codes_qr cqx WHERE cqx.code = TRIM(v.qr_code_foyer)))
         LIMIT 1
      ) qr
    ) vp ON TRUE

  UNION ALL
  -- Distributions (projets / bailleurs).
  SELECT 'DISTRIBUTION', d.canal::text, d.id::text, d.date_distribution, d.produit_id, NULL,
         COALESCE(d.menage_id, (SELECT bd.id FROM beneficiaires bd WHERE bd.distribution_id = d.id LIMIT 1)),
         NULLIF(TRIM(CONCAT_WS(' ', d.nom_beneficiaire, d.prenom_beneficiaire)), ''),
         NULL, NULL, NULL, NULL, NULL, NULL, d.id,
         (SELECT pjd.id FROM projets pjd WHERE pjd.distribution_id = d.id LIMIT 1),
         d.region::text, NULL, d.nom_projet::text, d.prix::numeric, NULL
    FROM distributions d

  UNION ALL
  -- Retours en entrepôt.
  SELECT 'RETOUR', NULL, r.id::text, r.date_retour, r.produit_id, NULL,
         NULL, NULL, NULL, NULL, NULL, NULL, r.agent_id, r.entrepot_id, NULL, NULL,
         r.region::text, r.motif::text, NULL, NULL, NULL
    FROM retours r

  UNION ALL
  -- Mises au rebut.
  SELECT 'REBUT', NULL, rb.id::text, rb.date_rebut, rb.produit_id, NULL,
         NULL, NULL, NULL, NULL, NULL, NULL, rb.agent_id, rb.entrepot_id, NULL, NULL,
         rb.region::text, rb.motif::text, NULL, NULL, NULL
    FROM rebuts rb

  UNION ALL
  -- Suivis d'usage SAV : ménage (menage_id) ou acheteur simple (vente_id) ;
  -- les anciens suivis ne portent qu'un code ménage texte.
  SELECT 'SUIVI_USAGE', s.categorie_suivi::text, s.id::text, s.date_suivi, s.produit_id, NULL,
         s.menage_id, CASE WHEN s.vente_id IS NULL THEN s.nom_menage::text END, va.vendeur_agent_id,
         va.nom_acheteur::text, va.telephone_acheteur::text, va.adresse_village_fokontany::text,
         s.agent_id, NULL, NULL, NULL,
         va.region::text, NULL, COALESCE(s.detail_incident::text, s.detail_utilisation::text), NULL,
         CASE WHEN s.menage_id IS NULL AND s.vente_id IS NULL THEN s.id_menage::text END
    FROM suivi_usage_sav s
    LEFT JOIN ventes va ON va.id = s.vente_id

  UNION ALL
  -- Activation de garantie.
  SELECT 'GARANTIE', g.statut::text, g.id::text, g.date_activation, g.produit_id, NULL,
         g.beneficiaire_id, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
         NULL, NULL, TO_CHAR(g.date_expiration, 'YYYY-MM-DD'), NULL, NULL
    FROM garanties g
   WHERE g.date_activation IS NOT NULL
) mv
LEFT JOIN produits p ON p.id = mv.produit_id
LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
LEFT JOIN organizations org ON org.id = lp.id_entreprise_ref
LEFT JOIN beneficiaires b ON b.id = mv.menage_id
LEFT JOIN LATERAL (
  SELECT bs.* FROM beneficiaires bs
   WHERE mv.id_menage_texte IS NOT NULL AND mv.menage_id IS NULL
     AND (bs.id::text = mv.id_menage_texte OR bs.menage = mv.id_menage_texte)
   LIMIT 1
) b_suivi ON TRUE
LEFT JOIN LATERAL (
  SELECT bp.projet_id FROM beneficiaires bp
   WHERE mv.produit_id IS NOT NULL AND bp.produit_id = mv.produit_id AND bp.projet_id IS NOT NULL
   LIMIT 1
) b_produit ON TRUE
LEFT JOIN projets pj ON pj.id = COALESCE(mv.projet_direct, b.projet_id, b_suivi.projet_id, b_produit.projet_id)
LEFT JOIN users ur ON ur.id = mv.revendeur_id
LEFT JOIN users ua ON ua.id = mv.agent_id
LEFT JOIN entrepots e ON e.id = mv.entrepot_id
`;

/** Types de mouvements visibles par un ministère / bailleur. */
export const TYPES_MOUVEMENT_INSTITUTION = [
  'VENTE',
  'DISTRIBUTION',
  'RETOUR',
  'REBUT',
  'SUIVI_USAGE',
  'GARANTIE',
] as const;

export const TYPES_MOUVEMENT = [
  'ENTREE',
  'ACTIVATION_QR',
  ...TYPES_MOUVEMENT_INSTITUTION,
] as const;

export type TypeMouvement = (typeof TYPES_MOUVEMENT)[number];

/**
 * Condition SQL (alias `j` = journal) limitant le journal au périmètre
 * d'une organisation. `param` est le nom du paramètre QueryBuilder (`:x`)
 * ou le placeholder brut (`$n`).
 */
export function conditionPerimetreJournal(
  perimetre: 'ENTREPRISE' | 'INSTITUTION',
  param: string,
  alias = 'j',
): string {
  if (perimetre === 'ENTREPRISE') {
    return `${alias}.entreprise_id = ${param}`;
  }
  const types = TYPES_MOUVEMENT_INSTITUTION.map((t) => `'${t}'`).join(', ');
  return `(${alias}.type IN (${types}) AND (${alias}.projet_ministere_id = ${param} OR ${alias}.projet_bailleur_id = ${param}))`;
}
