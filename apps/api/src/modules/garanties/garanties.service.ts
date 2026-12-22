import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import {
  calculerPourcentageGarantie,
  DUREE_GARANTIE_JOURS,
  DUREE_GARANTIE_MS,
  Garantie,
  StatutGarantie,
} from './entities/garantie.entity';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import { motifsSansGarantie, type MotifSansGarantie } from './garantie-etat';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../../common/enums';
import {
  eligibiliteRemplacement,
  type EligibiliteRemplacement,
} from '../sav/remplacement-eligibilite';

@Injectable()
export class GarantiesService {
  private readonly logger = new Logger(GarantiesService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Garantie)
    private readonly garantieRepository: Repository<Garantie>,
    private readonly auditService: AuditService,
  ) {}

  private rafraichirEtatGarantie(garantie: Garantie): Garantie {
    const pourcentage = calculerPourcentageGarantie(
      garantie.date_activation,
      garantie.date_expiration,
    );
    garantie.pourcentage_restant = pourcentage;
    garantie.statut =
      pourcentage > 0 ? StatutGarantie.ACTIF : StatutGarantie.EXPIREE;
    return garantie;
  }

  async listerGaranties(): Promise<Garantie[]> {
    const garanties = await this.garantieRepository.find({
      relations: { produit: true, beneficiaire: true, utilisateur: true },
      order: { date_activation: 'DESC' },
    });
    // Les produits rebutés ou retournés n'ont plus de suivi de garantie.
    const motifs = await motifsSansGarantie(
      this.dataSource,
      garanties.map((g) => g.produit_id),
    );
    return garanties
      .filter((g) => !motifs.has(g.produit_id))
      .map((g) => this.rafraichirEtatGarantie(g));
  }

  /**
   * Produit identifié par son numéro de série (ou la valeur de son code QR) et
   * sa garantie éventuelle. `garantie` vaut null si aucune garantie n'a encore
   * été activée (produit pas encore vendu / distribué).
   */
  async obtenirParNumeroSerie(numero: string): Promise<{
    produit: {
      id: string;
      numero_serie: string;
      modele: string | null;
      statut_stock: string | null;
      /** Prix indicatif du modèle (pré-remplissage du prix hors garantie). */
      prix_indicatif: number | null;
    };
    garantie: Garantie | null;
    rebute: boolean;
    retourne: boolean;
    /**
     * Remplacement SAV : seul un produit enregistré au rebut (et pas encore
     * remplacé) est éligible ; la garantie est appréciée à la date du rebut.
     */
    remplacement: EligibiliteRemplacement;
    /** true : garantie activée et non expirée (couverture en cours). */
    sous_garantie: boolean;
    /** Date de la dernière attribution (distribution ou vente) du produit. */
    date_attribution: Date | null;
    duree_garantie_jours: number;
  }> {
    const valeur = numero.trim();
    const produit = await this.dataSource
      .getRepository(Produit)
      .createQueryBuilder('produit')
      .where('produit.numero_serie = :valeur', { valeur })
      .orWhere(
        'produit.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = :valeur)',
        { valeur },
      )
      .getOne();
    if (!produit) {
      throw new NotFoundException(
        `Aucun produit trouvé pour le numéro de série "${valeur}".`,
      );
    }
    // Rebut ou retour : plus de suivi de garantie, jusqu'à une nouvelle
    // distribution ou vente (qui réactive la garantie).
    const motifSansGarantie = await this.motifSansGarantie(produit.id);
    const garantie = motifSansGarantie
      ? null
      : await this.garantieRepository.findOne({
          where: { produit_id: produit.id },
          relations: { beneficiaire: true },
        });
    const garantieAJour = garantie ? this.rafraichirEtatGarantie(garantie) : null;
    const [attribution] = await this.dataSource.query<
      Array<{ date: Date | null }>
    >(
      `SELECT GREATEST(
         (SELECT MAX(d.date_distribution) FROM distributions d WHERE d.produit_id = $1),
         (SELECT MAX(v.date_vente) FROM vente_produits vp
            JOIN ventes v ON v.id = vp.vente_id WHERE vp.produit_id = $1),
         (SELECT MAX(r.date_remplacement) FROM remplacements r WHERE r.nouveau_produit_id = $1)
       ) AS date`,
      [produit.id],
    );
    return {
      rebute: motifSansGarantie === 'rebut',
      retourne: motifSansGarantie === 'retour',
      remplacement: await eligibiliteRemplacement(this.dataSource, produit.id),
      sous_garantie: garantieAJour?.statut === StatutGarantie.ACTIF,
      date_attribution:
        attribution?.date ?? garantieAJour?.date_activation ?? null,
      duree_garantie_jours: DUREE_GARANTIE_JOURS,
      produit: {
        id: produit.id,
        numero_serie: produit.numero_serie,
        modele: produit.modele ?? null,
        statut_stock: produit.statut_stock ?? null,
        prix_indicatif:
          produit.prix_indicatif !== undefined &&
          produit.prix_indicatif !== null &&
          Number.isFinite(Number(produit.prix_indicatif))
            ? Number(produit.prix_indicatif)
            : null,
      },
      garantie: garantieAJour,
    };
  }

  /**
   * 'rebut' ou 'retour' si le dernier mouvement du produit est un rebut ou un
   * retour SAV (pas de garantie), sinon null (garantie applicable).
   */
  private async motifSansGarantie(
    produitId: string,
  ): Promise<MotifSansGarantie | null> {
    const motifs = await motifsSansGarantie(this.dataSource, [produitId]);
    return motifs.get(produitId) ?? null;
  }

  async obtenirParProduit(produitId: string): Promise<Garantie> {
    const garantie = await this.garantieRepository.findOne({
      where: { produit_id: produitId },
      relations: { produit: true, beneficiaire: true, utilisateur: true },
    });
    if (!garantie) {
      throw new NotFoundException(
        `Aucune garantie trouvée pour le produit "${produitId}".`,
      );
    }
    const motif = await this.motifSansGarantie(produitId);
    if (motif) {
      throw new NotFoundException(
        motif === 'rebut'
          ? 'Produit mis au rebut : plus de suivi de garantie.'
          : 'Produit retourné : garantie effacée jusqu’à sa prochaine distribution ou vente.',
      );
    }
    return this.rafraichirEtatGarantie(garantie);
  }

  async activerGarantiePourProduit(params: {
    produitId: string;
    dateActivation?: Date;
    beneficiaireId?: string | null;
    utilisateurId?: string | null;
  }): Promise<Garantie | null> {
    const dateActivation = params.dateActivation
      ? new Date(params.dateActivation)
      : new Date();
    const dateExpiration = new Date(
      dateActivation.getTime() + DUREE_GARANTIE_MS,
    );

    const garantie = await this.dataSource.transaction(async (manager) => {
      const garRepo = manager.getRepository(Garantie);
      const prodRepo = manager.getRepository(Produit);

      const produit = await prodRepo.findOne({
        where: { id: params.produitId },
      });
      if (!produit) return null;

      let existing = await garRepo.findOne({
        where: { produit_id: produit.id },
      });

      const pourcentage = calculerPourcentageGarantie(
        dateActivation,
        dateExpiration,
      );
      const statut =
        pourcentage > 0 ? StatutGarantie.ACTIF : StatutGarantie.EXPIREE;

      if (existing) {
        existing.date_activation = dateActivation;
        existing.date_expiration = dateExpiration;
        existing.statut = statut;
        existing.pourcentage_restant = pourcentage;
        if (params.beneficiaireId !== undefined) {
          existing.beneficiaire_id = params.beneficiaireId;
        }
        if (params.utilisateurId !== undefined) {
          existing.utilisateur_id = params.utilisateurId;
        }
        existing = await garRepo.save(existing);
      } else {
        existing = await garRepo.save(
          garRepo.create({
            produit_id: produit.id,
            beneficiaire_id: params.beneficiaireId ?? null,
            utilisateur_id: params.utilisateurId ?? null,
            date_activation: dateActivation,
            date_expiration: dateExpiration,
            statut,
            pourcentage_restant: pourcentage,
          }),
        );
      }

      if (statut === StatutGarantie.ACTIF) {
        produit.statut_stock = StatutStock.SOUS_GARANTIE;
        await prodRepo.save(produit);
      }

      return existing;
    });

    if (garantie) {
      await this.auditService.log({
        userId: params.utilisateurId ?? undefined,
        action: AuditAction.USER_UPDATE,
        entity: 'Garantie',
        entityId: garantie.id,
        details: {
          produit_id: garantie.produit_id,
          date_activation: garantie.date_activation,
          date_expiration: garantie.date_expiration,
          statut: garantie.statut,
        },
      });
      this.logger.log(
        `[GARANTIE ACTIVÉE] Produit ${garantie.produit_id} sous garantie jusqu'au ${garantie.date_expiration.toISOString()}`,
      );
    }

    return garantie;
  }

  @OnEvent('vente.validee')
  async handleVenteValidee(payload: {
    venteId: string;
    vendeurAgentId?: string;
    menageId?: string | null;
    produitIds?: string[];
    dateVente?: Date;
  }): Promise<void> {
    for (const produitId of payload.produitIds ?? []) {
      try {
        await this.activerGarantiePourProduit({
          produitId,
          dateActivation: payload.dateVente,
          beneficiaireId: payload.menageId ?? null,
          utilisateurId: payload.vendeurAgentId ?? null,
        });
      } catch (err: unknown) {
        this.logger.error(
          `Échec activation garantie pour vente ${payload.venteId} / produit ${produitId}`,
          err instanceof Error ? err.stack : undefined,
        );
      }
    }
  }

  /** Remplacement SAV : le produit neuf remis au foyer reçoit sa garantie. */
  @OnEvent('sav.remplacement.effectue')
  async handleRemplacementEffectue(payload: {
    remplacementId: string;
    nouveauProduitId: string;
    menageId?: string | null;
    agentId?: string | null;
    dateRemplacement?: Date;
  }): Promise<void> {
    try {
      await this.activerGarantiePourProduit({
        produitId: payload.nouveauProduitId,
        dateActivation: payload.dateRemplacement,
        beneficiaireId: payload.menageId ?? null,
        utilisateurId: payload.agentId ?? null,
      });
    } catch (err: unknown) {
      this.logger.error(
        `Échec activation garantie pour le remplacement ${payload.remplacementId} / produit ${payload.nouveauProduitId}`,
        err instanceof Error ? err.stack : undefined,
      );
    }
  }

  @OnEvent('distribution.confirmed')
  async handleDistributionEnregistree(payload: {
    distribution_id?: string;
    produit_id?: string;
    acteur_id?: string;
    beneficiaire_id?: string | null;
    date_distribution?: Date;
  }): Promise<void> {
    if (!payload.produit_id) return;
    try {
      await this.activerGarantiePourProduit({
        produitId: payload.produit_id,
        dateActivation: payload.date_distribution,
        beneficiaireId: payload.beneficiaire_id ?? null,
        utilisateurId: payload.acteur_id ?? null,
      });
    } catch (err: unknown) {
      this.logger.error(
        `Échec activation garantie pour distribution ${payload.distribution_id ?? ''} / produit ${payload.produit_id}`,
        err instanceof Error ? err.stack : undefined,
      );
    }
  }
}
