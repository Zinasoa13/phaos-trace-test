import { DataSource } from 'typeorm';
import { Rebut } from '../sav/entities/rebut.entity';
import { Retour } from '../sav/entities/retour.entity';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';

/** Motif pour lequel la garantie d'un produit est désactivée (et non expirée). */
export type MotifSansGarantie = 'rebut' | 'retour';

/**
 * Pour chaque produit dont le dernier mouvement est un retour SAV ou un rebut,
 * renvoie le motif de désactivation de sa garantie. Les produits sous garantie
 * normale sont absents du résultat.
 *
 * - Rebut : le produit est bloqué définitivement → garantie désactivée à vie.
 * - Retour : garantie désactivée jusqu'à une nouvelle distribution ou vente
 *   (qui réactive la garantie à 100 %).
 */
export async function motifsSansGarantie(
  dataSource: DataSource,
  produitIds: string[],
): Promise<Map<string, MotifSansGarantie>> {
  const resultat = new Map<string, MotifSansGarantie>();
  if (produitIds.length === 0) return resultat;

  const derniers = async (
    entity: new () => object,
    alias: string,
    champDate: string,
    avecVente = false,
  ): Promise<Map<string, number>> => {
    const qb = dataSource
      .getRepository(entity)
      .createQueryBuilder(alias)
      .where(`${alias}.produit_id IN (:...produitIds)`, { produitIds });
    if (avecVente) qb.innerJoin(`${alias}.vente`, 'v');
    const lignes = await qb
      .select(`${alias}.produit_id`, 'produit_id')
      .addSelect(`MAX(${champDate})`, 'max')
      .groupBy(`${alias}.produit_id`)
      .getRawMany<{ produit_id: string; max: Date | null }>();
    return new Map(
      lignes.map((l) => [l.produit_id, l.max ? new Date(l.max).getTime() : 0]),
    );
  };

  const [rebuts, retours, ventes, distributions] = await Promise.all([
    derniers(Rebut, 'r', 'r.date_rebut'),
    derniers(Retour, 'r', 'r.date_retour'),
    derniers(VenteProduit, 'vp', 'v.date_vente', true),
    derniers(Distribution, 'd', 'd.date_distribution'),
  ]);

  for (const id of produitIds) {
    if ((rebuts.get(id) ?? 0) > 0) {
      resultat.set(id, 'rebut');
      continue;
    }
    const retour = retours.get(id) ?? 0;
    if (
      retour > 0 &&
      retour >= Math.max(ventes.get(id) ?? 0, distributions.get(id) ?? 0)
    ) {
      resultat.set(id, 'retour');
    }
  }
  return resultat;
}
