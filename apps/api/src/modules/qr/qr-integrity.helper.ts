import { ConflictException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  AlerteAnomalie,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
  TypeAnomalie,
} from './entities/alerte-anomalie.entity';
import { CodeQR, StatutCodeQr } from './entities/code-qr.entity';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import { definirGravite } from '../alertes/gravite-alerte';

export type TypeMouvementQr =
  | 'VENTE'
  | 'DISTRIBUTION'
  | 'RETOUR'
  | 'REBUT';

export interface ContexteIntegriteQr {
  produit: Produit;
  codeQrRepository: Repository<CodeQR>;
  alerteRepository: Repository<AlerteAnomalie>;
  typeMouvement: TypeMouvementQr;
  autoriserReventeRevendeur?: boolean;
  mouvementId?: string;
  userId?: string;
}

function construireAnomalie(
  type: TypeAnomalie,
  description: string,
  contexte: ContexteIntegriteQr,
  codeQr?: CodeQR | null,
): AlerteAnomalie {
  const gravite = definirGravite(type);
  const alerte = new AlerteAnomalie();
  alerte.type_anomalie = type;
  alerte.gravite = gravite.gravite as GraviteAlerte;
  alerte.niveau_gravite = gravite.niveau_gravite;
  alerte.couleur = gravite.couleur as CouleurAlerte;
  alerte.statut = StatutAlerte.OUVERTE;
  alerte.description = description;
  alerte.code_qr_id = codeQr?.id;
  alerte.numero_serie = contexte.produit.numero_serie;
  alerte.produit_id = contexte.produit.id;
  alerte.mouvement_id = contexte.mouvementId;
  alerte.mouvement_type = contexte.typeMouvement;
  alerte.metadata = {
    mouvement: contexte.typeMouvement,
    mouvement_id: contexte.mouvementId,
    numero_serie: contexte.produit.numero_serie,
    code_qr: codeQr?.code,
    niveau_gravite: gravite.niveau_gravite,
    score_risque: gravite.score_risque,
    score_risque_minimum: gravite.score_risque_minimum,
    utilisateur_id: contexte.userId,
  };
  return alerte;
}

/**
 * Enregistre (ou réutilise) une anomalie critique liée à l'intégrité d'un QR.
 * Une anomalie déjà ouverte pour le même type et le même QR n'est pas dupliquée.
 */
export async function signalerAnomalieQr(
  contexte: ContexteIntegriteQr,
  type: TypeAnomalie,
  description: string,
  codeQr?: CodeQR | null,
): Promise<AlerteAnomalie> {
  const existante = await contexte.alerteRepository.findOne({
    where: {
      type_anomalie: type,
      statut: StatutAlerte.OUVERTE,
      ...(codeQr?.id
        ? { code_qr_id: codeQr.id }
        : { numero_serie: contexte.produit.numero_serie }),
    },
    order: { date_detection: 'DESC' },
  });
  if (existante) return existante;

  const alerte = construireAnomalie(type, description, contexte, codeQr);
  return contexte.alerteRepository.save(alerte);
}

/**
 * Contrôle systématique du QR code d'un produit avant l'enregistrement d'un
 * mouvement métier (vente ou distribution).
 *
 * - QR code introuvable en base → anomalie QR_CODE_INCONNU + validation bloquée.
 * - QR code déjà utilisé sur un autre mouvement actif → anomalie
 *   DOUBLON_QR_CODE + validation bloquée (ConflictException).
 * - QR code non actif → validation bloquée.
 */
export async function controlerIntegriteQrMouvement(
  contexte: ContexteIntegriteQr,
): Promise<CodeQR> {
  const qr = contexte.produit.code_qr_id
    ? await contexte.codeQrRepository.findOne({
        where: { id: contexte.produit.code_qr_id },
      })
    : await contexte.codeQrRepository.findOne({
        where: { produit_id: contexte.produit.id },
      });

  if (!qr) {
    await signalerAnomalieQr(
      contexte,
      TypeAnomalie.QR_CODE_INCONNU,
      `QR code inconnu pour le produit ${contexte.produit.numero_serie} : aucune correspondance en base PHAOS.`,
    );
    throw new ConflictException(
      `QR code inconnu pour le produit ${contexte.produit.numero_serie}. La validation du mouvement est bloquée.`,
    );
  }

  const dejaUtilise =
    qr.statut === StatutCodeQr.DISTRIBUE ||
    contexte.produit.statut_stock === StatutStock.DISTRIBUE;
  if (dejaUtilise && !contexte.autoriserReventeRevendeur) {
    await signalerAnomalieQr(
      contexte,
      TypeAnomalie.DOUBLON_QR_CODE,
      `Doublon de QR code détecté : le QR ${qr.code} du produit ${contexte.produit.numero_serie} est déjà utilisé sur un autre mouvement actif.`,
      qr,
    );
    throw new ConflictException(
      `QR code ${qr.code} déjà utilisé sur un autre mouvement actif. La validation du mouvement est bloquée.`,
    );
  }

  if (
    qr.statut !== StatutCodeQr.ACTIVE &&
    !(contexte.autoriserReventeRevendeur && qr.statut === StatutCodeQr.DISTRIBUE)
  ) {
    throw new ConflictException(
      `Le QR code ${qr.code} du produit ${contexte.produit.numero_serie} doit être actif pour permettre ce mouvement.`,
    );
  }

  return qr;
}

/**
 * Signale un QR code fourni par l'utilisateur mais absent de la base PHAOS.
 */
export async function signalerQrInconnu(
  alerteRepository: Repository<AlerteAnomalie>,
  params: {
    codeQr: string;
    produitId?: string;
    numeroSerie?: string;
    typeMouvement: TypeMouvementQr;
    mouvementId?: string;
    userId?: string;
  },
): Promise<AlerteAnomalie> {
  const gravite = definirGravite(TypeAnomalie.QR_CODE_INCONNU);
  const alerte = alerteRepository.create({
    type_anomalie: TypeAnomalie.QR_CODE_INCONNU,
    gravite: gravite.gravite as GraviteAlerte,
    niveau_gravite: gravite.niveau_gravite,
    couleur: gravite.couleur as CouleurAlerte,
    statut: StatutAlerte.OUVERTE,
    description: `QR code inconnu "${params.codeQr}" : aucune correspondance en base PHAOS.`,
    code_qr_id: undefined,
    produit_id: params.produitId,
    numero_serie: params.numeroSerie,
    mouvement_id: params.mouvementId,
    mouvement_type: params.typeMouvement,
    metadata: {
      mouvement: params.typeMouvement,
      mouvement_id: params.mouvementId,
      code_qr_saisi: params.codeQr,
      document_manquant: 'QR code inconnu',
      utilisateur_id: params.userId,
      niveau_gravite: gravite.niveau_gravite,
      score_risque: gravite.score_risque,
      score_risque_minimum: gravite.score_risque_minimum,
    },
  });
  return alerteRepository.save(alerte);
}
