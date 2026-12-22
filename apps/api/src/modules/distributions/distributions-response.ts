import type { Distribution } from './entities/distribution.entity/distribution.entity';

export function serialiserDistribution(distribution: Distribution) {
  return {
    id: distribution.id,
    canal: distribution.canal,
    produit_id: distribution.produit_id,
    menage_id: distribution.menage_id ?? null,
    beneficiaire: distribution.beneficiaire,
    nom_beneficiaire: distribution.nom_beneficiaire,
    prenom_beneficiaire: distribution.prenom_beneficiaire,
    piece_identite: distribution.piece_identite,
    nom_projet: distribution.nom_projet,
    type_projet: distribution.type_projet,
    responsable_financement: distribution.responsable_financement,
    responsable_distributeur: distribution.responsable_distributeur,
    region: distribution.region,
    commune: distribution.commune,
    district: distribution.district,
    localite: distribution.localite,
    prix: distribution.prix,
    statut_paiement: distribution.statut_paiement,
    facture_paiement_url: distribution.facture_paiement_url ?? null,
    latitude: distribution.latitude,
    longitude: distribution.longitude,
    precision_gps: distribution.precision_gps,
    date_capture_appareil: distribution.date_capture_appareil,
    date_distribution: distribution.date_distribution,
    date_creation: distribution.date_creation,
    dolibarr_sync_status: distribution.dolibarr_sync_status,
    dolibarr_sync_error: distribution.dolibarr_sync_error,
    produit: distribution.produit
      ? {
          id: distribution.produit.id,
          numero_serie: distribution.produit.numero_serie,
          modele: distribution.produit.modele,
          categorie: distribution.produit.categorie,
          statut_stock: distribution.produit.statut_stock,
          statut_conformite: distribution.produit.statut_conformite,
          codeQr: distribution.produit.codeQr
            ? {
                id: distribution.produit.codeQr.id,
                code: distribution.produit.codeQr.code,
                statut: distribution.produit.codeQr.statut,
              }
            : null,
        }
      : null,
    menage: distribution.menage
      ? {
          id: distribution.menage.id,
          nom_chef_menage: distribution.menage.nom_chef_menage,
          numero_serie: distribution.menage.numero_serie ?? null,
        }
      : null,
    piecesPreuve: (distribution.piecesPreuve ?? []).map((piece) => ({
      id: piece.id,
      url_fichier: piece.url_fichier,
      type_mime: piece.type_mime,
      date_capture: piece.date_capture,
    })),
  };
}
