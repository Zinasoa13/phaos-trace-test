import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { regionDepuisCoordonnees } from '../../common/constants/madagascar-regions';
import { AuditAction } from '../../common/enums';
import { AuditService } from '../audit/audit.service';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from '../products/entities/produit.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { Entrepot } from '../entrepots/entities/entrepot.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Vente, TypeVente } from '../ventes/entities/vente.entity';
import { Remplacement } from './entities/remplacement.entity';
import { eligibiliteRemplacement } from './remplacement-eligibilite';
import { CreateReplacementDto } from './dto/create-replacement.dto';

/** Produit neuf proposé pour un remplacement. */
export interface ProduitRemplacementOption {
  id: string;
  numero_serie: string;
  modele: string;
  combustible: string | null;
  code_qr: string | null;
  entrepot: { id: string; nom: string } | null;
  prix_indicatif: number | null;
}

/** Produit mis au rebut, en attente de remplacement, avec son foyer. */
export interface RebutARemplacer {
  produit_id: string;
  numero_serie: string;
  modele: string;
  date_rebut: Date;
  motif_rebut: string;
  sous_garantie: boolean;
  prix_indicatif: number | null;
  type_beneficiaire: 'MENAGE' | 'ACHETEUR' | null;
  /** Ménage : id du bénéficiaire. Acheteur : id de sa vente finale. */
  beneficiaire_id: string | null;
  beneficiaire_nom: string | null;
}

const STATUTS_CONFORMES = [StatutConformite.CONFORME, StatutConformite.VALIDE];

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class RemplacementsService {
  private readonly logger = new Logger(RemplacementsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Remplacement)
    private readonly remplacementRepository: Repository<Remplacement>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Produits neufs pouvant remplacer un foyer : en stock, conformes, avec un
   * QR actif et jamais attribués (ni distribués, ni vendus, ni déjà remis lors
   * d'un remplacement).
   */
  async listerProduitsDisponibles(options: {
    search?: string;
    limit?: number;
  }): Promise<ProduitRemplacementOption[]> {
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 30)));
    const qb = this.requeteProduitsDisponibles(this.dataSource.manager)
      .leftJoinAndSelect('produit.entrepot', 'entrepot')
      .orderBy('produit.numero_serie', 'ASC')
      .take(limit);
    const recherche = options.search?.trim();
    if (recherche) {
      qb.andWhere(
        '(produit.numero_serie ILIKE :recherche OR produit.modele ILIKE :recherche OR codeQr.code ILIKE :recherche)',
        { recherche: `%${recherche}%` },
      );
    }
    const produits = await qb.getMany();
    return produits.map((produit) => ({
      id: produit.id,
      numero_serie: produit.numero_serie,
      modele: produit.modele,
      combustible: produit.combustible ?? null,
      code_qr: (produit as Produit & { codeQr?: CodeQR }).codeQr?.code ?? null,
      entrepot: produit.entrepot
        ? { id: produit.entrepot.id, nom: produit.entrepot.nom }
        : null,
      prix_indicatif:
        produit.prix_indicatif !== undefined && produit.prix_indicatif !== null
          ? Number(produit.prix_indicatif)
          : null,
    }));
  }

  /**
   * Produits mis au rebut et pas encore remplacés, avec le ménage ou
   * l'acheteur qui en était équipé : ce sont les seuls remplacements possibles.
   */
  async listerRebutsARemplacer(options: {
    search?: string;
    limit?: number;
  }): Promise<RebutARemplacer[]> {
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 30)));
    const recherche = options.search?.trim()
      ? `%${options.search.trim()}%`
      : null;
    const lignes = await this.dataSource.query<
      Array<{
        produit_id: string;
        numero_serie: string;
        modele: string;
        date_rebut: Date;
        motif_rebut: string;
        prix_indicatif: string | null;
        date_activation: Date | null;
        date_expiration: Date | null;
        menage_id: string | null;
        menage_nom: string | null;
        vente_id: string | null;
        acheteur_nom: string | null;
      }>
    >(
      `SELECT p.id AS produit_id, p.numero_serie, p.modele, p.prix_indicatif,
              rb.date_rebut, rb.motif AS motif_rebut,
              g.date_activation, g.date_expiration,
              m.id AS menage_id, m.nom AS menage_nom,
              a.id AS vente_id, a.nom AS acheteur_nom
         FROM produits p
         JOIN LATERAL (
           SELECT r.date_rebut, r.motif FROM rebuts r
            WHERE r.produit_id = p.id ORDER BY r.date_rebut DESC LIMIT 1
         ) rb ON TRUE
         LEFT JOIN garanties g ON g.produit_id = p.id
         LEFT JOIN LATERAL (
           SELECT b.id,
                  COALESCE(NULLIF(TRIM(COALESCE(b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom)), ''), 'Ménage') AS nom
             FROM beneficiaires b
            WHERE b.produit_id = p.id
               OR EXISTS (SELECT 1 FROM distributions d WHERE d.produit_id = p.id AND (d.menage_id = b.id OR d.id = b.distribution_id))
               OR EXISTS (SELECT 1 FROM ventes v JOIN vente_produits vp ON vp.vente_id = v.id WHERE v.menage_id = b.id AND vp.produit_id = p.id)
               OR EXISTS (SELECT 1 FROM remplacements rp WHERE rp.menage_id = b.id AND rp.nouveau_produit_id = p.id)
            LIMIT 1
         ) m ON TRUE
         LEFT JOIN LATERAL (
           SELECT v.id, COALESCE(NULLIF(TRIM(v.nom_acheteur), ''), 'Acheteur') AS nom
             FROM ventes v
            WHERE v.type_vente = '${TypeVente.VENTE_MENAGE_REVENDEUR}'
              AND (EXISTS (SELECT 1 FROM vente_produits vp WHERE vp.vente_id = v.id AND vp.produit_id = p.id)
                   OR EXISTS (SELECT 1 FROM remplacements rp WHERE rp.vente_id = v.id AND rp.nouveau_produit_id = p.id))
            LIMIT 1
         ) a ON m.id IS NULL
        WHERE NOT EXISTS (SELECT 1 FROM remplacements rp WHERE rp.ancien_produit_id = p.id)
          AND ($1::text IS NULL OR CONCAT_WS(' ', p.numero_serie, p.modele, m.nom, a.nom) ILIKE $1)
        ORDER BY rb.date_rebut DESC
        LIMIT $2`,
      [recherche, limit],
    );
    return lignes.map((l) => {
      const debut = l.date_activation
        ? new Date(l.date_activation).getTime()
        : null;
      const fin = l.date_expiration
        ? new Date(l.date_expiration).getTime()
        : null;
      const rebut = new Date(l.date_rebut).getTime();
      return {
        produit_id: l.produit_id,
        numero_serie: l.numero_serie,
        modele: l.modele,
        date_rebut: l.date_rebut,
        motif_rebut: l.motif_rebut,
        sous_garantie:
          debut !== null && fin !== null && debut <= rebut && rebut <= fin,
        prix_indicatif:
          l.prix_indicatif !== null ? Number(l.prix_indicatif) : null,
        type_beneficiaire: l.menage_id
          ? 'MENAGE'
          : l.vente_id
            ? 'ACHETEUR'
            : null,
        beneficiaire_id: l.menage_id ?? l.vente_id ?? null,
        beneficiaire_nom: l.menage_nom ?? l.acheteur_nom ?? null,
      };
    });
  }

  async listerRemplacements(): Promise<Remplacement[]> {
    return this.remplacementRepository.find({
      relations: {
        ancienProduit: true,
        nouveauProduit: true,
        menage: true,
        vente: true,
        agent: true,
        entrepot: true,
      },
      order: { date_remplacement: 'DESC' },
    });
  }

  async creerRemplacement(
    dto: CreateReplacementDto,
    agentId: string,
  ): Promise<Remplacement> {
    const ancien = await this.trouverProduit(
      this.dataSource.manager,
      dto.ancien_produit_id || dto.ancien_numero_serie,
      'à remplacer',
    );
    const nouveauRef = await this.trouverProduit(
      this.dataSource.manager,
      dto.nouveau_produit_id || dto.nouveau_numero_serie,
      'de remplacement',
    );
    if (ancien.id === nouveauRef.id) {
      throw new BadRequestException(
        'Le produit de remplacement doit être différent du produit à remplacer.',
      );
    }

    // 1. Règle métier : seul un produit enregistré au rebut, pas encore
    //    remplacé, peut l'être — au profit du foyer qui en était équipé.
    const eligibilite = await eligibiliteRemplacement(
      this.dataSource,
      ancien.id,
    );
    if (!eligibilite.eligible) {
      throw new ConflictException(
        `Remplacement impossible pour ${ancien.numero_serie} : ${eligibilite.raison}`,
      );
    }
    const menageId = dto.type_beneficiaire === 'MENAGE' ? dto.menage_id! : null;
    const venteId = dto.type_beneficiaire === 'ACHETEUR' ? dto.vente_id! : null;
    await this.verifierRattachement(ancien.id, menageId, venteId);

    // 2. Garantie appréciée à la date du rebut, décidée par le serveur.
    const sousGarantie = eligibilite.sous_garantie;
    const prixIndicatif =
      ancien.prix_indicatif !== undefined && ancien.prix_indicatif !== null
        ? Number(ancien.prix_indicatif)
        : null;
    if (!sousGarantie && (dto.prix === undefined || dto.prix === null)) {
      throw new BadRequestException(
        'Produit hors garantie : le prix du produit de remplacement est obligatoire.',
      );
    }
    const prix = sousGarantie ? null : Number(dto.prix);

    const dateRemplacement = dto.date_remplacement
      ? new Date(dto.date_remplacement)
      : new Date();

    const resultat = await this.dataSource.transaction(async (manager) => {
      // Verrou sur le produit rebuté : deux remplacements simultanés du même
      // produit sont impossibles (la seconde transaction voit le premier).
      await manager
        .getRepository(Produit)
        .createQueryBuilder('produit')
        .where('produit.id = :id', { id: ancien.id })
        .setLock('pessimistic_write')
        .getOne();
      const encoreEligible = await eligibiliteRemplacement(manager, ancien.id);
      if (!encoreEligible.eligible) {
        throw new ConflictException(
          `Remplacement impossible pour ${ancien.numero_serie} : ${encoreEligible.raison}`,
        );
      }

      // 3. Produit neuf : verrouillé puis revérifié (concurrence).
      const nouveau = await this.requeteProduitsDisponibles(manager)
        .andWhere('produit.id = :id', { id: nouveauRef.id })
        .setLock('pessimistic_write', undefined, ['produit'])
        .getOne();
      if (!nouveau) {
        throw new ConflictException(
          `Le produit ${nouveauRef.numero_serie} n'est pas disponible pour un remplacement : il doit être en stock, conforme, muni d'un QR actif et n'avoir jamais été attribué.`,
        );
      }
      const qrNouveau = (nouveau as Produit & { codeQr?: CodeQR }).codeQr!;

      const entrepotRepo = manager.getRepository(Entrepot);
      const entrepot = await entrepotRepo.findOne({
        where: { id: nouveau.entrepot_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entrepot) {
        throw new ConflictException(
          'L’entrepôt du produit de remplacement est introuvable.',
        );
      }
      const region =
        dto.region?.trim() ||
        regionDepuisCoordonnees(dto.latitude, dto.longitude) ||
        entrepot.region?.trim() ||
        null;

      const remplacement = await manager.getRepository(Remplacement).save(
        manager.getRepository(Remplacement).create({
          ancien_produit_id: ancien.id,
          nouveau_produit_id: nouveau.id,
          menage_id: menageId,
          vente_id: venteId,
          agent_id: agentId,
          entrepot_id: entrepot.id,
          sous_garantie: sousGarantie,
          prix,
          prix_indicatif: prixIndicatif,
          motif: dto.motif.trim(),
          latitude: dto.latitude,
          longitude: dto.longitude,
          region,
          date_remplacement: dateRemplacement,
        }),
      );

      const produits = manager.getRepository(Produit);
      const qrs = manager.getRepository(CodeQR);

      // Sortie de stock du produit neuf, remis au foyer.
      nouveau.statut_stock = StatutStock.DISTRIBUE;
      await produits.save(nouveau);
      await qrs.update(
        { id: qrNouveau.id },
        { statut: StatutCodeQr.DISTRIBUE },
      );
      entrepot.stock_disponible = Math.max(
        0,
        Number(entrepot.stock_disponible ?? 0) - 1,
      );
      await entrepotRepo.save(entrepot);

      // L'ancien produit reste tel que le rebut l'a laissé (réformé, QR
      // bloqué, déjà sorti du stock) : il n'est pas modifié ici.

      // Le ménage est désormais équipé du produit neuf.
      if (menageId) {
        await manager
          .getRepository(Beneficiaire)
          .update({ id: menageId }, { produit_id: nouveau.id });
      }

      return { remplacement, nouveau, entrepot };
    });

    const { remplacement, nouveau, entrepot } = resultat;
    await this.auditService.log({
      userId: agentId,
      action: AuditAction.USER_UPDATE,
      entity: 'Remplacement',
      entityId: remplacement.id,
      details: {
        section: 'SAV_REMPLACEMENT',
        ancien_produit_id: ancien.id,
        ancien_numero_serie: ancien.numero_serie,
        nouveau_produit_id: nouveau.id,
        nouveau_numero_serie: nouveau.numero_serie,
        menage_id: menageId,
        vente_id: venteId,
        sous_garantie: sousGarantie,
        prix,
        entrepot_id: entrepot.id,
        region: remplacement.region,
      },
    });

    this.eventEmitter.emit('sav.remplacement.effectue', {
      remplacementId: remplacement.id,
      ancienProduitId: ancien.id,
      ancienNumeroSerie: ancien.numero_serie,
      nouveauProduitId: nouveau.id,
      nouveauNumeroSerie: nouveau.numero_serie,
      menageId,
      venteId,
      agentId,
      sousGarantie,
      prix,
      entrepotId: entrepot.id,
      dateRemplacement: remplacement.date_remplacement,
      dateRebut: eligibilite.rebut?.date_rebut ?? null,
      region: remplacement.region,
    });
    this.eventEmitter.emit('stock.mouvement', {
      mouvement_id: remplacement.id,
      type: 'sortie_sav_remplacement',
      produit_ids: [nouveau.id],
      latitude: remplacement.latitude,
      longitude: remplacement.longitude,
      region: remplacement.region,
      date: remplacement.date_remplacement,
    });

    this.logger.log(
      `[SAV REMPLACEMENT] ${ancien.numero_serie} → ${nouveau.numero_serie} (${sousGarantie ? 'sous garantie' : `hors garantie, ${prix} Ar`})`,
    );

    remplacement.ancienProduit = ancien;
    remplacement.nouveauProduit = nouveau;
    remplacement.entrepot = entrepot;
    return remplacement;
  }

  /** Produits en stock attribuables (même règle que la distribution). */
  private requeteProduitsDisponibles(manager: EntityManager) {
    return manager
      .getRepository(Produit)
      .createQueryBuilder('produit')
      .innerJoinAndMapOne(
        'produit.codeQr',
        CodeQR,
        'codeQr',
        'codeQr.produit_id = produit.id AND codeQr.statut = :statutQr',
        { statutQr: StatutCodeQr.ACTIVE },
      )
      .where('produit.statut_stock = :statutStock', {
        statutStock: StatutStock.EN_STOCK,
      })
      .andWhere('produit.statut_conformite IN (:...statutsConformes)', {
        statutsConformes: STATUTS_CONFORMES,
      })
      .andWhere('produit.unites > 0')
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM distributions d WHERE d.produit_id = produit.id)',
      )
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM vente_produits vp WHERE vp.produit_id = produit.id)',
      )
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM remplacements rp WHERE rp.nouveau_produit_id = produit.id OR rp.ancien_produit_id = produit.id)',
      );
  }

  /** Produit par identifiant, numéro de série ou valeur de son code QR. */
  private async trouverProduit(
    manager: EntityManager,
    reference: string | undefined,
    role: string,
  ): Promise<Produit> {
    const valeur = reference?.trim();
    if (!valeur) {
      throw new BadRequestException(`Le produit ${role} est obligatoire.`);
    }
    const qb = manager
      .getRepository(Produit)
      .createQueryBuilder('produit')
      .where('produit.numero_serie = :valeur', { valeur })
      .orWhere(
        'produit.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = :valeur)',
        { valeur },
      );
    if (UUID.test(valeur)) qb.orWhere('produit.id = :id', { id: valeur });
    const produit = await qb.getOne();
    if (!produit) {
      throw new NotFoundException(
        `Produit ${role} introuvable (« ${valeur} »).`,
      );
    }
    return produit;
  }

  /**
   * Le produit à remplacer doit être celui du ménage (distribution, vente
   * agent, lien direct ou remplacement précédent) ou de l'acheteur.
   */
  private async verifierRattachement(
    produitId: string,
    menageId: string | null,
    venteId: string | null,
  ): Promise<void> {
    if (menageId) {
      const menage = await this.dataSource
        .getRepository(Beneficiaire)
        .findOne({ where: { id: menageId }, select: { id: true } });
      if (!menage) throw new NotFoundException('Ménage introuvable.');
      const [lien] = await this.dataSource.query<Array<{ ok: boolean }>>(
        `SELECT EXISTS (
           SELECT 1 FROM beneficiaires b WHERE b.id = $1 AND b.produit_id = $2
           UNION ALL
           SELECT 1 FROM distributions d
            WHERE d.produit_id = $2 AND (d.menage_id = $1
              OR d.id = (SELECT distribution_id FROM beneficiaires WHERE id = $1))
           UNION ALL
           SELECT 1 FROM ventes v JOIN vente_produits vp ON vp.vente_id = v.id
            WHERE v.menage_id = $1 AND vp.produit_id = $2
           UNION ALL
           SELECT 1 FROM remplacements r
            WHERE r.menage_id = $1 AND r.nouveau_produit_id = $2
         ) AS ok`,
        [menageId, produitId],
      );
      if (!lien?.ok) {
        throw new BadRequestException(
          "Le produit à remplacer n'est pas rattaché à ce ménage.",
        );
      }
      return;
    }
    if (venteId) {
      const vente = await this.dataSource.getRepository(Vente).findOne({
        where: { id: venteId },
        select: { id: true, type_vente: true },
      });
      if (!vente || vente.type_vente !== TypeVente.VENTE_MENAGE_REVENDEUR) {
        throw new NotFoundException("Vente de l'acheteur introuvable.");
      }
      const [lien] = await this.dataSource.query<Array<{ ok: boolean }>>(
        `SELECT EXISTS (
           SELECT 1 FROM vente_produits vp WHERE vp.vente_id = $1 AND vp.produit_id = $2
           UNION ALL
           SELECT 1 FROM ventes v JOIN produits p ON p.id = $2
            WHERE v.id = $1 AND v.qr_code_foyer IS NOT NULL
              AND (p.numero_serie = TRIM(v.qr_code_foyer)
                   OR p.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = TRIM(v.qr_code_foyer)))
           UNION ALL
           SELECT 1 FROM remplacements r
            WHERE r.vente_id = $1 AND r.nouveau_produit_id = $2
         ) AS ok`,
        [venteId, produitId],
      );
      if (!lien?.ok) {
        throw new BadRequestException(
          "Le produit à remplacer n'est pas rattaché à cet acheteur.",
        );
      }
      return;
    }
    throw new BadRequestException(
      'Le ménage ou l’acheteur équipé du produit est obligatoire.',
    );
  }
}
