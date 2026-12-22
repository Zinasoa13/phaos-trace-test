import { DataSource, EntityManager } from 'typeorm';

/**
 * Règle métier du remplacement SAV : seul un produit ENREGISTRÉ AU REBUT peut
 * être remplacé, une seule fois, au profit du ménage (ou de l'acheteur) qui
 * en était équipé.
 *
 * La garantie est appréciée à la date du rebut : le produit était « sous
 * garantie » si sa garantie couvrait encore cette date. (Après un rebut, le
 * produit n'a plus de suivi de garantie en cours.)
 */
export interface EligibiliteRemplacement {
  /** true : le produit a un rebut enregistré et n'a pas encore été remplacé. */
  eligible: boolean;
  /** Raison du refus, prête à afficher (null si éligible). */
  raison: string | null;
  rebut: { id: string; date_rebut: Date; motif: string } | null;
  deja_remplace: boolean;
  /** Produit remis lors du remplacement déjà effectué, le cas échéant. */
  remplacant: { id: string; numero_serie: string } | null;
  /** Garantie active à la date du rebut. */
  sous_garantie: boolean;
  garantie: { date_activation: Date; date_expiration: Date } | null;
}

export async function eligibiliteRemplacement(
  source: DataSource | EntityManager,
  produitId: string,
): Promise<EligibiliteRemplacement> {
  const [ligne] = await source.query<
    Array<{
      rebut_id: string | null;
      date_rebut: Date | null;
      motif: string | null;
      remplacant_id: string | null;
      remplacant_numero_serie: string | null;
      date_activation: Date | null;
      date_expiration: Date | null;
    }>
  >(
    `SELECT rb.id AS rebut_id, rb.date_rebut, rb.motif,
            rp.nouveau_produit_id AS remplacant_id,
            pn.numero_serie AS remplacant_numero_serie,
            g.date_activation, g.date_expiration
       FROM (SELECT $1::uuid AS id) p
       LEFT JOIN LATERAL (
         SELECT r.id, r.date_rebut, r.motif FROM rebuts r
          WHERE r.produit_id = p.id ORDER BY r.date_rebut DESC LIMIT 1
       ) rb ON TRUE
       LEFT JOIN LATERAL (
         SELECT r.nouveau_produit_id FROM remplacements r
          WHERE r.ancien_produit_id = p.id ORDER BY r.date_remplacement DESC LIMIT 1
       ) rp ON TRUE
       LEFT JOIN produits pn ON pn.id = rp.nouveau_produit_id
       LEFT JOIN garanties g ON g.produit_id = p.id`,
    [produitId],
  );

  const rebut =
    ligne?.rebut_id && ligne.date_rebut
      ? {
          id: ligne.rebut_id,
          date_rebut: new Date(ligne.date_rebut),
          motif: ligne.motif ?? '',
        }
      : null;
  const garantie =
    ligne?.date_activation && ligne.date_expiration
      ? {
          date_activation: new Date(ligne.date_activation),
          date_expiration: new Date(ligne.date_expiration),
        }
      : null;
  const dejaRemplace = !!ligne?.remplacant_id;
  const sousGarantie =
    !!rebut &&
    !!garantie &&
    garantie.date_activation.getTime() <= rebut.date_rebut.getTime() &&
    rebut.date_rebut.getTime() <= garantie.date_expiration.getTime();

  let raison: string | null = null;
  if (!rebut) {
    raison =
      'Ce produit n’est pas enregistré au rebut : seul un produit mis au rebut peut être remplacé. Enregistrez d’abord le rebut.';
  } else if (dejaRemplace) {
    raison = `Ce produit a déjà été remplacé par ${ligne?.remplacant_numero_serie ?? 'un autre produit'}.`;
  }

  return {
    eligible: !raison,
    raison,
    rebut,
    deja_remplace: dejaRemplace,
    remplacant:
      dejaRemplace && ligne?.remplacant_id
        ? {
            id: ligne.remplacant_id,
            numero_serie: ligne.remplacant_numero_serie ?? '',
          }
        : null,
    sous_garantie: sousGarantie,
    garantie,
  };
}
