import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { VerificationService } from './verification.service';

/**
 * Écoute les événements métier (mouvements et anomalies) afin d'invalider
 * immédiatement le cache Redis de la section Vérification.
 */
@Injectable()
export class VerificationListener {
  constructor(private readonly verificationService: VerificationService) {}

  @OnEvent('vente.validee')
  @OnEvent('vente.revendeur.validee')
  @OnEvent('vente.menage_agent.validee')
  @OnEvent('vente.menage_revendeur.validee')
  @OnEvent('distribution.enregistree')
  @OnEvent('distribution.confirmed')
  @OnEvent('sav.retour.effectue')
  @OnEvent('sav.rebut.confirme')
  @OnEvent('stock.mouvement')
  @OnEvent('alerte.created')
  @OnEvent('alerte.rouge.created')
  @OnEvent('alerte.updated')
  @OnEvent('anomalie.detectee')
  @OnEvent('anomalie.traitee')
  async onMouvementOuAnomalie(): Promise<void> {
    await this.verificationService.invaliderCache();
  }
}
