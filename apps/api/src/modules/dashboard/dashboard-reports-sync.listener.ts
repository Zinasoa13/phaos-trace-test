import { Injectable } from '@nestjs/common';
import { OnEvent, EventEmitter2 } from '@nestjs/event-emitter';

type MovementPayload = {
  venteId?: string;
  vente_id?: string;
  mouvement_id?: string;
  abonnement_id?: string;
  retourId?: string;
  rebutId?: string;
  distribution_id?: string;
  produit_id?: string;
  produitIds?: string[];
  produit_ids?: string[];
  latitude?: number | null;
  longitude?: number | null;
  region?: string | null;
  dateVente?: Date;
  date_distribution?: Date;
  date?: Date;
  [key: string]: unknown;
};

@Injectable()
export class DashboardReportsSyncListener {
  constructor(
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent('vente.validee')
  handleVenteValidee(payload: MovementPayload): void {
    this.publierMiseAJour('vente', payload);
  }

  @OnEvent('vente.finale.enregistree')
  handleVenteFinale(payload: MovementPayload): void {
    this.publierMiseAJour('vente_finale', payload);
  }

  @OnEvent('vente.revendeur.enregistree')
  handleVenteRevendeur(payload: MovementPayload): void {
    this.publierMiseAJour('vente_revendeur', payload);
  }

  @OnEvent('vente.par_revendeur.enregistree')
  handleVenteParRevendeur(payload: MovementPayload): void {
    this.publierMiseAJour('vente_par_revendeur', payload);
  }

  @OnEvent('distribution.enregistree')
  handleDistribution(payload: MovementPayload): void {
    this.publierMiseAJour('distribution', payload);
  }

  @OnEvent('produit.active')
  handleProduitActif(payload: MovementPayload): void {
    this.publierMiseAJour('produit_actif', payload);
  }

  @OnEvent('stock.mouvement')
  handleMouvementStock(payload: MovementPayload): void {
    this.publierMiseAJour('stock', payload);
  }

  @OnEvent('sav.retour.effectue')
  handleRetourSav(payload: MovementPayload): void {
    this.publierMiseAJour('sav_retour', payload);
  }

  @OnEvent('sav.rebut.confirme')
  handleRebutSav(payload: MovementPayload): void {
    this.publierMiseAJour('sav_rebut', payload);
  }

  @OnEvent('menages.importes')
  handleMenagesImportes(payload: MovementPayload): void {
    this.publierMiseAJour('menages_importes', payload);
  }

  @OnEvent('abonnement.mis_a_jour')
  handleAbonnement(payload: MovementPayload): void {
    this.publierMiseAJour('abonnement', payload);
  }

  private publierMiseAJour(source: string, payload: MovementPayload): void {
    this.eventEmitter.emit('dashboard.reporting.updated', {
      source,
      reference_id:
        payload.venteId ??
        payload.vente_id ??
        payload.distribution_id ??
        payload.mouvement_id ??
        payload.abonnement_id ??
        payload.retourId ??
        payload.rebutId ??
        payload.produit_id ??
        null,
      produit_ids: payload.produitIds ?? payload.produit_ids ?? [],
      localisation:
        payload.latitude !== undefined &&
        payload.longitude !== undefined &&
        payload.region
          ? {
              latitude: payload.latitude,
              longitude: payload.longitude,
              region: payload.region,
            }
          : null,
      date:
        payload.dateVente ??
        payload.date_distribution ??
        payload.date ??
        new Date(),
    });
  }
}
