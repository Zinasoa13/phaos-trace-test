import { EntityManager } from 'typeorm';
import {
  CanalMenage,
  StatutAchatMenage,
  StatutValidationMenage,
  StatutVenteMenage,
} from './entities/beneficiaire.entity';

/**
 * Ménages touchés par la suppression de produits, relevés AVANT la suppression
 * (ensuite, les clés étrangères passent à NULL et le lien est perdu).
 */
export interface MenagesLiesAuxProduits {
  menageIds: string[];
  /** Une entrée par distribution supprimée, pour décrémenter les quotas du projet. */
  quotasADecrementer: { projet_id: string; region: string }[];
}

/**
 * Relève les ménages servis avec ces produits : par le produit attribué,
 * par une distribution ou par une vente portant l'un de ces produits.
 */
export async function releverMenagesLiesAuxProduits(
  manager: EntityManager,
  produitIds: string[],
): Promise<MenagesLiesAuxProduits> {
  if (produitIds.length === 0) return { menageIds: [], quotasADecrementer: [] };

  const lignes: { id: string }[] = await manager.query(
    `SELECT b.id FROM beneficiaires b WHERE b.produit_id = ANY($1::uuid[])
     UNION
     SELECT b.id FROM beneficiaires b
       JOIN distributions d ON d.id = b.distribution_id
      WHERE d.produit_id = ANY($1::uuid[])
     UNION
     SELECT d.menage_id FROM distributions d
      WHERE d.produit_id = ANY($1::uuid[]) AND d.menage_id IS NOT NULL
     UNION
     SELECT v.menage_id FROM ventes v
       JOIN vente_produits vp ON vp.vente_id = v.id
      WHERE vp.produit_id = ANY($1::uuid[]) AND v.menage_id IS NOT NULL`,
    [produitIds],
  );

  // Chaque distribution a incrémenté foyers_distribues de la région du projet du ménage.
  const quotas: { projet_id: string; region: string }[] = await manager.query(
    `SELECT b.projet_id, b.region
       FROM distributions d
       JOIN beneficiaires b ON b.id = COALESCE(
         d.menage_id,
         (SELECT bd.id FROM beneficiaires bd WHERE bd.distribution_id = d.id LIMIT 1)
       )
      WHERE d.produit_id = ANY($1::uuid[])
        AND b.projet_id IS NOT NULL
        AND NULLIF(TRIM(b.region), '') IS NOT NULL`,
    [produitIds],
  );

  return { menageIds: lignes.map((l) => l.id), quotasADecrementer: quotas };
}

/**
 * Après la suppression des produits, ventes et distributions : remet à leur
 * statut initial (disponibles pour une vente ou une distribution) les ménages
 * qui n'ont plus ni produit, ni distribution, ni vente, et rend les places
 * correspondantes dans les quotas des projets.
 *
 * Les données importées du ménage (identité, adresse, région, projet) sont conservées.
 */
export async function reinitialiserMenagesLies(
  manager: EntityManager,
  { menageIds, quotasADecrementer }: MenagesLiesAuxProduits,
): Promise<number> {
  for (const { projet_id, region } of quotasADecrementer) {
    await manager.query(
      `UPDATE projet_regions
          SET foyers_distribues = GREATEST(foyers_distribues - 1, 0),
              quota_atteint = GREATEST(foyers_distribues - 1, 0) >= quota_foyers
        WHERE projet_id = $1 AND LOWER(TRIM(region)) = LOWER(TRIM($2))`,
      [projet_id, region],
    );
  }

  if (menageIds.length === 0) return 0;

  const resultat: [unknown[], number] = await manager.query(
    `UPDATE beneficiaires b
        SET statut_vente = $2,
            statut_achat = $3,
            statut_validation = $4,
            canal = $5,
            type_operation = NULL,
            achat_validee = false,
            produit_id = NULL,
            distribution_id = NULL
      WHERE b.id = ANY($1::uuid[])
        AND b.produit_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM distributions d
                         WHERE d.menage_id = b.id OR d.id = b.distribution_id)
        AND NOT EXISTS (SELECT 1 FROM ventes v WHERE v.menage_id = b.id)`,
    [
      menageIds,
      StatutVenteMenage.NON_VALIDEE,
      StatutAchatMenage.NON_VALIDEE,
      StatutValidationMenage.NON_VALIDEE,
      CanalMenage.NON_DEFINI,
    ],
  );
  return resultat[1] ?? 0;
}
