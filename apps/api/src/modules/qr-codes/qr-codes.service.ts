import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AlerteAnomalie,
  TypeAnomalie,
} from '../qr/entities/alerte-anomalie.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { Produit } from '../products/entities/produit.entity';
import {
  controlerIntegriteQrMouvement,
  signalerAnomalieQr,
  signalerQrInconnu,
  type TypeMouvementQr,
} from '../qr/qr-integrity.helper';

export interface ControleQrMouvementParams {
  produit: Produit;
  typeMouvement: TypeMouvementQr;
  mouvementId?: string;
  userId?: string;
}

export interface SignalementQrInconnuParams {
  codeQr: string;
  produitId?: string;
  numeroSerie?: string;
  typeMouvement: TypeMouvementQr;
  mouvementId?: string;
  userId?: string;
}

/**
 * Tâche 20.1 — Contrôle d'intégrité des QR codes sur les mouvements produits.
 *
 * - QR code inconnu : anomalie critique QR_CODE_INCONNU et blocage.
 * - QR code déjà utilisé : anomalie DOUBLON_QR_CODE et ConflictException.
 */
@Injectable()
export class QrCodesService {
  constructor(
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
  ) {}

  async controlerIntegriteMouvement(
    params: ControleQrMouvementParams,
  ): Promise<CodeQR> {
    return controlerIntegriteQrMouvement({
      produit: params.produit,
      typeMouvement: params.typeMouvement,
      mouvementId: params.mouvementId,
      userId: params.userId,
      codeQrRepository: this.codeQrRepository,
      alerteRepository: this.alerteRepository,
    });
  }

  async signalerQrInconnu(
    params: SignalementQrInconnuParams,
  ): Promise<AlerteAnomalie> {
    return signalerQrInconnu(this.alerteRepository, params);
  }

  async signalerAnomalieQr(
    params: ControleQrMouvementParams,
    type: TypeAnomalie,
    description: string,
    codeQr?: CodeQR | null,
  ): Promise<AlerteAnomalie> {
    return signalerAnomalieQr(
      {
        produit: params.produit,
        typeMouvement: params.typeMouvement,
        mouvementId: params.mouvementId,
        userId: params.userId,
        codeQrRepository: this.codeQrRepository,
        alerteRepository: this.alerteRepository,
      },
      type,
      description,
      codeQr,
    );
  }
}
