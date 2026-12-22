import { Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EntityManager } from 'typeorm';
import {
  AlerteAnomalie,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
  TypeAnomalie,
} from '../qr/entities/alerte-anomalie.entity';
import { definirGravite } from '../alertes/gravite-alerte';

export interface ReferencesAnomalie {
  produitId?: string;
  codeQrId?: string;
  numeroSerie?: string;
}

export interface ParametresAnomalieMouvement {
  type: TypeAnomalie;
  description: string;
  metadata: Record<string, unknown>;
  references?: ReferencesAnomalie;
}

/**
 * Tâche 20.1 — Service central de liaison des anomalies aux mouvements.
 *
 * Il garantit que chaque anomalie (facture manquante, lot insuffisant, stock
 * négatif, etc.) porte l'identifiant et le type du mouvement métier concerné,
 * afin que la section Vérification puisse calculer le statut du mouvement à
 * partir de ses anomalies actives.
 */
@Injectable()
export class AnomaliesService {
  constructor(
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  async enregistrerAnomalie(
    manager: EntityManager,
    parametres: ParametresAnomalieMouvement,
  ): Promise<AlerteAnomalie> {
    const references = parametres.references ?? {};
    const gravite = definirGravite(parametres.type);
    const repo = manager.getRepository(AlerteAnomalie);

    const enregistree = await repo.save(
      repo.create({
        type_anomalie: parametres.type,
        gravite: gravite.gravite as GraviteAlerte,
        niveau_gravite: gravite.niveau_gravite,
        couleur: gravite.couleur as CouleurAlerte,
        statut: StatutAlerte.OUVERTE,
        description: parametres.description,
        produit_id: references.produitId,
        code_qr_id: references.codeQrId,
        numero_serie: references.numeroSerie,
        mouvement_id:
          typeof parametres.metadata.mouvement_id === 'string'
            ? parametres.metadata.mouvement_id
            : undefined,
        mouvement_type:
          typeof parametres.metadata.mouvement === 'string'
            ? parametres.metadata.mouvement
            : undefined,
        metadata: {
          ...parametres.metadata,
          niveau_gravite: gravite.niveau_gravite,
          score_risque: Math.max(
            Number(parametres.metadata.score_risque ?? 0),
            gravite.score_risque_minimum,
          ),
          score_risque_minimum: gravite.score_risque_minimum,
        },
      }),
    );
    this.eventEmitter?.emit('anomalie.detectee', enregistree);
    return enregistree;
  }

  /**
   * Crée l'anomalie MANQUE_PREUVE_FACTURE lorsqu'une vente ou une distribution
   * subventionnée a été enregistrée sans fichier de facture de paiement.
   */
  async enregistrerManquePreuveFacture(
    manager: EntityManager,
    mouvement: 'VENTE' | 'DISTRIBUTION_SUBVENTIONNEE',
    mouvementId: string,
    factureUrl?: string | null,
  ): Promise<AlerteAnomalie | null> {
    if (factureUrl) return null;

    return this.enregistrerAnomalie(manager, {
      type: TypeAnomalie.MANQUE_PREUVE_FACTURE,
      description: `Facture de paiement manquante pour le mouvement ${mouvement}.`,
      metadata: {
        mouvement,
        mouvement_id: mouvementId,
        document_manquant: 'Facture de paiement',
      },
    });
  }
}
