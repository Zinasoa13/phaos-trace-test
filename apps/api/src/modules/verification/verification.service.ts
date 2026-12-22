import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RedisService } from '../../infrastructure/redis/redis.service';
import {
  AlerteAnomalie,
  StatutAlerte,
  TypeAnomalie,
} from '../qr/entities/alerte-anomalie.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { Produit } from '../products/entities/produit.entity';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { Vente } from '../ventes/entities/vente.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { User } from '../identity/users/entities/user.entity';
import { RoleName } from '../../common/enums';
import {
  SQL_JOURNAL_MOUVEMENTS,
  conditionPerimetreJournal,
} from '../historique/historique.sql';
import {
  AnomalieMouvement,
  FiltresMouvements,
  MouvementVerification,
  ProduitMouvement,
  ReponseMouvements,
  StatutMetierMouvement,
  StatutVerification,
  TypeMouvementVerification,
} from './verification.types';

const LIBELLES_TYPE: Record<TypeMouvementVerification, string> = {
  VENTE: 'Vente',
  DISTRIBUTION: 'Distribution',
  RETOUR: 'Retour',
  REBUT: 'Rebut',
};

const LIBELLES_CANAL: Record<string, string> = {
  VENTE_REVENDEUR: 'vente à revendeur',
  VENTE_MENAGE_AGENT: 'vente finale',
  VENTE_MENAGE_REVENDEUR: 'vente finale par revendeur',
  DISTRIBUTION_GRATUITE: 'Distribution gratuite',
  DISTRIBUTION_SUBVENTIONNEE: 'Distribution subventionnée',
};

const LIBELLES_ANOMALIE: Record<string, string> = {
  [TypeAnomalie.MANQUE_PREUVE_FACTURE]: 'Facture de paiement manquante',
  [TypeAnomalie.QR_CODE_INCONNU]: 'QR code inconnu',
  [TypeAnomalie.DOUBLON_QR_CODE]: 'Doublon de QR code',
  [TypeAnomalie.DOUBLON_QR]: 'Doublon de QR code',
  [TypeAnomalie.LOT_INSUFFISANT]: 'Lot insuffisant',
  [TypeAnomalie.STOCK_NEGATIF]: 'Stock négatif',
  [TypeAnomalie.COLLISION_PRODUIT]: 'Collision de produit',
  [TypeAnomalie.CORRUPTED_PAYLOAD]: 'QR code corrompu',
  [TypeAnomalie.UNAUTHORIZED_ACTIVATION]: 'Activation non autorisée',
};

const TYPES_ANOMALIE_QR = new Set<string>([
  TypeAnomalie.QR_CODE_INCONNU,
  TypeAnomalie.DOUBLON_QR_CODE,
  TypeAnomalie.DOUBLON_QR,
]);

const TYPES_BLOQUANTS = new Set<string>([
  TypeAnomalie.QR_CODE_INCONNU,
  TypeAnomalie.DOUBLON_QR_CODE,
  TypeAnomalie.DOUBLON_QR,
  TypeAnomalie.STOCK_NEGATIF,
  TypeAnomalie.LOT_INSUFFISANT,
  TypeAnomalie.COLLISION_PRODUIT,
  TypeAnomalie.CORRUPTED_PAYLOAD,
  TypeAnomalie.UNAUTHORIZED_ACTIVATION,
]);

const STATUTS_ANOMALIE_ACTIVE = [
  StatutAlerte.OUVERTE,
  StatutAlerte.EN_COURS,
];

const CACHE_MOUVEMENTS_CLE = 'verification:mouvements:all';
const CACHE_MOUVEMENTS_TTL_SEC = 120;

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @InjectRepository(VenteProduit)
    private readonly venteProduitRepository: Repository<VenteProduit>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(Retour)
    private readonly retourRepository: Repository<Retour>,
    @InjectRepository(Rebut)
    private readonly rebutRepository: Repository<Rebut>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  async invaliderCache(): Promise<void> {
    if (!this.redisService) return;
    try {
      await this.redisService.del(CACHE_MOUVEMENTS_CLE);
    } catch (error) {
      this.logger.warn(
        `Impossible d'invalider le cache Redis vérification: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      );
    }
  }

  private nomUtilisateur(user?: User | null): string {
    if (!user) return 'Non renseigné';
    const nom = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return nom || user.username || 'Non renseigné';
  }

  private acteur(
    user?: User | null,
    nomLibre?: string | null,
    role?: string | null,
  ) {
    if (user) {
      return {
        id: user.id,
        nom: this.nomUtilisateur(user),
        role: role ?? null,
      };
    }
    if (nomLibre?.trim()) {
      return { id: null, nom: nomLibre.trim(), role: role ?? null };
    }
    return null;
  }

  private mapperProduit(
    produit?: Produit | null,
    qr?: CodeQR | null,
    numeroSerie?: string | null,
    codeQrId?: string | null,
  ): ProduitMouvement {
    const codeQr = qr ?? produit?.codeQr ?? null;
    return {
      id: produit?.id ?? null,
      numero_serie: numeroSerie ?? produit?.numero_serie ?? null,
      modele: produit?.modele ?? null,
      categorie: produit?.categorie ?? null,
      code_qr: codeQr?.code ?? null,
      code_qr_id: codeQr?.id ?? codeQrId ?? produit?.code_qr_id ?? null,
      statut_qr: codeQr?.statut ?? null,
      lot: produit?.reference_lot ?? produit?.lotProduit?.code_lot ?? null,
      entrepot: produit?.entrepot?.nom ?? null,
    };
  }

  private libelleAnomalie(type: string): string {
    return LIBELLES_ANOMALIE[type] ?? type;
  }

  private mapperAnomalie(alerte: AlerteAnomalie): AnomalieMouvement {
    const active = STATUTS_ANOMALIE_ACTIVE.includes(alerte.statut);
    return {
      id: alerte.id,
      type_anomalie: alerte.type_anomalie,
      type_libelle: this.libelleAnomalie(alerte.type_anomalie),
      description: alerte.description,
      gravite: alerte.gravite,
      niveau_gravite: alerte.niveau_gravite,
      couleur: alerte.couleur,
      statut: alerte.statut,
      active,
      bloquante: TYPES_BLOQUANTS.has(alerte.type_anomalie),
      date_detection: alerte.date_detection.toISOString(),
      date_resolution: alerte.date_resolution?.toISOString() ?? null,
      metadata: alerte.metadata ?? null,
    };
  }

  private correspondAnomalie(
    alerte: AlerteAnomalie,
    mouvement: MouvementVerification,
  ): boolean {
    const ids = new Set([mouvement.id, mouvement.source_id]);
    if (alerte.mouvement_id && ids.has(alerte.mouvement_id)) return true;

    const metadataMouvementId = alerte.metadata?.['mouvement_id'];
    if (
      typeof metadataMouvementId === 'string' &&
      ids.has(metadataMouvementId)
    ) {
      return true;
    }

    if (TYPES_ANOMALIE_QR.has(alerte.type_anomalie)) {
      if (
        alerte.code_qr_id &&
        alerte.code_qr_id === mouvement.produit.code_qr_id
      ) {
        return true;
      }
      if (
        alerte.numero_serie &&
        alerte.numero_serie === mouvement.produit.numero_serie
      ) {
        return true;
      }
      if (alerte.produit_id && alerte.produit_id === mouvement.produit.id) {
        return true;
      }
    }

    return false;
  }

  private appliquerStatut(
    mouvement: Omit<
      MouvementVerification,
      | 'statut'
      | 'statut_libelle'
      | 'bloque'
      | 'anomalies'
      | 'qr_inconnu'
      | 'qr_doublon'
      | 'facture_manquante'
    >,
    anomalies: AlerteAnomalie[],
    controle?: {
      qrInconnu?: boolean;
      qrDoublon?: boolean;
    },
  ): MouvementVerification {
    const anomaliesMappees = anomalies.map((alerte) =>
      this.mapperAnomalie(alerte),
    );
    const actives = anomaliesMappees.filter((anomalie) => anomalie.active);

    const qrInconnu =
      Boolean(controle?.qrInconnu) ||
      actives.some((a) => a.type_anomalie === TypeAnomalie.QR_CODE_INCONNU);
    const qrDoublon =
      Boolean(controle?.qrDoublon) ||
      actives.some(
        (a) =>
          a.type_anomalie === TypeAnomalie.DOUBLON_QR_CODE ||
          a.type_anomalie === TypeAnomalie.DOUBLON_QR,
      );

    const factureRequise =
      mouvement.type === 'VENTE' ||
      mouvement.canal === 'DISTRIBUTION_SUBVENTIONNEE';
    const factureResolue = anomaliesMappees.some(
      (a) =>
        a.type_anomalie === TypeAnomalie.MANQUE_PREUVE_FACTURE && !a.active,
    );
    const factureManquante =
      actives.some(
        (a) => a.type_anomalie === TypeAnomalie.MANQUE_PREUVE_FACTURE,
      ) ||
      (factureRequise && !mouvement.facture_paiement_url && !factureResolue);

    let statut: StatutVerification = mouvement.statut_metier;
    let statutLibelle =
      mouvement.type === 'VENTE'
        ? mouvement.canal_libelle ||
          mouvement.canal ||
          this.libelleStatutMetier(mouvement.statut_metier)
        : this.libelleStatutMetier(mouvement.statut_metier);

    const motifsAnomalie = new Set<string>(
      actives.map((anomalie) => anomalie.type_libelle),
    );
    if (qrInconnu) motifsAnomalie.add('QR code inconnu');
    if (qrDoublon) motifsAnomalie.add('Doublon de QR code');
    if (factureManquante) motifsAnomalie.add('Facture de paiement manquante');

    if (motifsAnomalie.size > 0) {
      statut = 'anomalie';
      statutLibelle = `Anomalie — ${Array.from(motifsAnomalie).join(', ')}`;
    }

    return {
      ...mouvement,
      qr_inconnu: qrInconnu,
      qr_doublon: qrDoublon,
      facture_manquante: factureManquante,
      statut,
      statut_libelle: statutLibelle,
      bloque:
        qrInconnu ||
        qrDoublon ||
        actives.some((anomalie) => anomalie.bloquante),
      anomalies: anomaliesMappees,
    };
  }

  private libelleStatutMetier(statut: StatutMetierMouvement): string {
    switch (statut) {
      case 'vendu':
        return 'Vendu';
      case 'distribue':
        return 'Distribué';
      case 'retourne':
        return 'Retourné';
      case 'rebut':
        return 'Rebuté';
      default:
        return statut;
    }
  }

  private mapperVente(ligne: VenteProduit): MouvementVerification {
    const vente = ligne.vente as Vente;
    const typeVente = vente.type_vente;
    const base = {
      id: ligne.id,
      source_id: vente.id,
      type: 'VENTE' as const,
      type_libelle: LIBELLES_TYPE.VENTE,
      canal: typeVente,
      canal_libelle: LIBELLES_CANAL[typeVente] ?? typeVente,
      date: vente.date_vente.toISOString(),
      region: vente.region ?? null,
      adresse: vente.adresse_village_fokontany ?? null,
      agent: this.acteur(vente.vendeurAgent, null, 'AGENT_TERRAIN'),
      revendeur: this.acteur(vente.revendeurCree, null, 'REVENDEUR'),
      menage: vente.menage
        ? {
            id: vente.menage.id,
            nom:
              vente.menage.nom_chef_menage ||
              vente.menage.anarana_sy_fanampiny_loham_pianakaviana ||
              'Ménage',
            role: 'MENAGE',
          }
        : null,
      entrepot: null,
      motif: null,
      facture_paiement_url: vente.facture_paiement_url ?? null,
      preuve_disponible:
        Boolean(vente.facture_paiement_url) ||
        (vente.piecesPreuve?.length ?? 0) > 0,
      produit: this.mapperProduit(
        ligne.produit,
        ligne.codeQr,
        ligne.numero_serie,
        ligne.code_qr_id,
      ),
      statut_metier: 'vendu' as const,
    };
    return this.appliquerStatut(base, []);
  }

  private mapperDistribution(
    distribution: Distribution,
  ): MouvementVerification {
    const canal =
      distribution.canal === 'subventionne'
        ? 'DISTRIBUTION_SUBVENTIONNEE'
        : 'DISTRIBUTION_GRATUITE';
    const base = {
      id: distribution.id,
      source_id: distribution.id,
      type: 'DISTRIBUTION' as const,
      type_libelle: LIBELLES_TYPE.DISTRIBUTION,
      canal,
      canal_libelle: LIBELLES_CANAL[canal] ?? canal,
      date: distribution.date_distribution.toISOString(),
      region: distribution.region ?? null,
      adresse: [
        distribution.localite,
        distribution.commune,
        distribution.district,
      ]
        .filter(Boolean)
        .join(', '),
      agent: this.acteur(
        null,
        distribution.responsable_distributeur,
        'DISTRIBUTEUR',
      ),
      revendeur: null,
      menage: distribution.menage
        ? {
            id: distribution.menage.id,
            nom:
              distribution.menage.nom_chef_menage ||
              distribution.menage.anarana_sy_fanampiny_loham_pianakaviana ||
              distribution.beneficiaire,
            role: 'MENAGE',
          }
        : null,
      entrepot: null,
      motif: null,
      facture_paiement_url: distribution.facture_paiement_url ?? null,
      preuve_disponible:
        Boolean(distribution.facture_paiement_url) ||
        (distribution.piecesPreuve?.length ?? 0) > 0,
      produit: this.mapperProduit(
        distribution.produit,
        distribution.produit?.codeQr,
      ),
      statut_metier: 'distribue' as const,
    };
    return this.appliquerStatut(base, []);
  }

  private mapperRetour(retour: Retour): MouvementVerification {
    const base = {
      id: retour.id,
      source_id: retour.id,
      type: 'RETOUR' as const,
      type_libelle: LIBELLES_TYPE.RETOUR,
      canal: 'RETOUR',
      canal_libelle: 'Retour SAV',
      date: retour.date_retour.toISOString(),
      region: retour.region ?? null,
      adresse: retour.entrepot?.nom ?? null,
      agent: this.acteur(retour.agent, null, 'AGENT_TERRAIN'),
      revendeur: null,
      menage: null,
      entrepot: retour.entrepot
        ? { id: retour.entrepot.id, nom: retour.entrepot.nom, role: 'ENTREPOT' }
        : null,
      motif: retour.motif ?? null,
      facture_paiement_url: null,
      preuve_disponible: (retour.piecesPreuve?.length ?? 0) > 0,
      produit: this.mapperProduit(retour.produit, retour.produit?.codeQr),
      statut_metier: 'retourne' as const,
    };
    return this.appliquerStatut(base, []);
  }

  private mapperRebut(rebut: Rebut): MouvementVerification {
    const base = {
      id: rebut.id,
      source_id: rebut.id,
      type: 'REBUT' as const,
      type_libelle: LIBELLES_TYPE.REBUT,
      canal: 'REBUT',
      canal_libelle: 'Rebut SAV',
      date: rebut.date_rebut.toISOString(),
      region: rebut.region ?? null,
      adresse: rebut.entrepot?.nom ?? null,
      agent: this.acteur(rebut.agent, null, 'AGENT_TERRAIN'),
      revendeur: null,
      menage: null,
      entrepot: rebut.entrepot
        ? { id: rebut.entrepot.id, nom: rebut.entrepot.nom, role: 'ENTREPOT' }
        : null,
      motif: rebut.motif ?? null,
      facture_paiement_url: null,
      preuve_disponible: (rebut.piecesPreuve?.length ?? 0) > 0,
      produit: this.mapperProduit(rebut.produit, rebut.produit?.codeQr),
      statut_metier: 'rebut' as const,
    };
    return this.appliquerStatut(base, []);
  }

  private async chargerMouvements(): Promise<MouvementVerification[]> {
    const [ventes, distributions, retours, rebuts] = await Promise.all([
      this.venteProduitRepository.find({
        relations: {
          vente: {
            vendeurAgent: true,
            revendeurCree: true,
            menage: true,
            piecesPreuve: true,
          },
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          codeQr: true,
        },
        order: { date_creation: 'DESC' },
        take: 5000,
      }),
      this.distributionRepository.find({
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          menage: true,
          piecesPreuve: true,
        },
        order: { date_distribution: 'DESC' },
        take: 5000,
      }),
      this.retourRepository.find({
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          agent: true,
          entrepot: true,
          piecesPreuve: true,
        },
        order: { date_retour: 'DESC' },
        take: 5000,
      }),
      this.rebutRepository.find({
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          agent: true,
          entrepot: true,
          piecesPreuve: true,
        },
        order: { date_rebut: 'DESC' },
        take: 5000,
      }),
    ]);

    return [
      ...ventes.map((ligne) => this.mapperVente(ligne)),
      ...distributions.map((distribution) =>
        this.mapperDistribution(distribution),
      ),
      ...retours.map((retour) => this.mapperRetour(retour)),
      ...rebuts.map((rebut) => this.mapperRebut(rebut)),
    ];
  }

  private appliquerFiltres(
    mouvements: MouvementVerification[],
    filtres: FiltresMouvements,
  ): MouvementVerification[] {
    const recherche = filtres.search?.trim().toLowerCase();
    const canal = filtres.canal?.trim().toLowerCase();
    const region = filtres.region?.trim().toLowerCase();
    const codeQr = filtres.code_qr?.trim().toLowerCase();

    return mouvements.filter((mouvement) => {
      if (filtres.type && mouvement.type !== filtres.type) return false;

      if (canal) {
        const valeurs = [
          mouvement.canal,
          mouvement.canal_libelle,
          mouvement.type_libelle,
        ]
          .filter(Boolean)
          .map((valeur) => String(valeur).toLowerCase());
        if (!valeurs.some((valeur) => valeur.includes(canal))) return false;
      }

      if (region && !mouvement.region?.toLowerCase().includes(region)) {
        return false;
      }

      if (filtres.produit_id && mouvement.produit.id !== filtres.produit_id) {
        return false;
      }

      if (
        codeQr &&
        !mouvement.produit.code_qr?.toLowerCase().includes(codeQr) &&
        !mouvement.produit.numero_serie?.toLowerCase().includes(codeQr)
      ) {
        return false;
      }

      if (filtres.statut && mouvement.statut !== filtres.statut) {
        return false;
      }

      if (filtres.anomalies) {
        const actives = mouvement.anomalies.some((anomalie) => anomalie.active);
        if (!actives) return false;
      }

      if (recherche) {
        const valeurs = [
          mouvement.id,
          mouvement.source_id,
          mouvement.region,
          mouvement.agent?.nom,
          mouvement.revendeur?.nom,
          mouvement.menage?.nom,
          mouvement.produit.numero_serie,
          mouvement.produit.code_qr,
          mouvement.produit.modele,
          mouvement.produit.lot,
        ]
          .filter(Boolean)
          .map((valeur) => String(valeur).toLowerCase());
        if (!valeurs.some((valeur) => valeur.includes(recherche))) {
          return false;
        }
      }

      return true;
    });
  }

  private async chargerTousMouvementsEnrichis(): Promise<
    MouvementVerification[]
  > {
    if (this.redisService) {
      try {
        const cached = await this.redisService.get(CACHE_MOUVEMENTS_CLE);
        if (cached) {
          return JSON.parse(cached) as MouvementVerification[];
        }
      } catch (error) {
        this.logger.warn(
          `Lecture cache Redis vérification ignorée: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
        );
      }
    }

    const [mouvements, anomalies] = await Promise.all([
      this.chargerMouvements(),
      this.alerteRepository.find({
        where: { statut: In(STATUTS_ANOMALIE_ACTIVE) },
        order: { date_detection: 'DESC' },
        take: 5000,
      }),
    ]);

    const qrIds = Array.from(
      new Set(
        mouvements
          .map((m) => m.produit.code_qr_id)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const qrCodes = Array.from(
      new Set(
        mouvements
          .map((m) => m.produit.code_qr)
          .filter((v): v is string => Boolean(v)),
      ),
    );

    const qrExistants =
      qrIds.length > 0 || qrCodes.length > 0
        ? await this.codeQrRepository.find({
            where: [
              ...(qrIds.length > 0 ? [{ id: In(qrIds) }] : []),
              ...(qrCodes.length > 0 ? [{ code: In(qrCodes) }] : []),
            ],
            select: { id: true, code: true },
          })
        : [];

    const qrIdsValides = new Set(qrExistants.map((q) => q.id));
    const qrCodesValides = new Set(qrExistants.map((q) => q.code));

    const compteurParQrId = new Map<string, number>();
    const compteurParQrCode = new Map<string, number>();
    for (const m of mouvements) {
      if (m.produit.code_qr_id) {
        compteurParQrId.set(
          m.produit.code_qr_id,
          (compteurParQrId.get(m.produit.code_qr_id) ?? 0) + 1,
        );
      }
      if (m.produit.code_qr) {
        compteurParQrCode.set(
          m.produit.code_qr,
          (compteurParQrCode.get(m.produit.code_qr) ?? 0) + 1,
        );
      }
    }

    const enrichis = mouvements.map((mouvement) => {
      const liees = anomalies.filter((alerte) =>
        this.correspondAnomalie(alerte, mouvement),
      );
      const idQr = mouvement.produit.code_qr_id;
      const codeQr = mouvement.produit.code_qr;

      const qrInconnu =
        (!idQr && !codeQr) ||
        (Boolean(idQr) && !qrIdsValides.has(idQr!)) ||
        (Boolean(codeQr) && !qrCodesValides.has(codeQr!));

      const qrDoublon =
        (Boolean(idQr) && (compteurParQrId.get(idQr!) ?? 0) > 1) ||
        (Boolean(codeQr) && (compteurParQrCode.get(codeQr!) ?? 0) > 1);

      return this.appliquerStatut(mouvement, liees, {
        qrInconnu,
        qrDoublon,
      });
    });

    if (this.redisService) {
      try {
        await this.redisService.set(
          CACHE_MOUVEMENTS_CLE,
          JSON.stringify(enrichis),
          CACHE_MOUVEMENTS_TTL_SEC,
        );
      } catch (error) {
        this.logger.warn(
          `Écriture cache Redis vérification ignorée: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
        );
      }
    }

    return enrichis;
  }

  /**
   * Mouvements visibles par le compte, sous forme de clés
   * `source_id|produit_id` extraites de l'historique. `null` = accès global
   * (Superadmin, Responsable produit de la plateforme).
   */
  async mouvementsAutorises(user?: User | null): Promise<Set<string> | null> {
    const role = (
      typeof user?.role === 'string' ? user.role : user?.role?.name ?? ''
    ).toUpperCase();
    const perimetre =
      role === RoleName.RESPONSABLE_ENTREPRISE
        ? 'ENTREPRISE'
        : role === RoleName.MINISTERE
          ? 'INSTITUTION'
          : null;
    if (!perimetre) return null;
    if (!user?.organizationId) return new Set();
    const lignes: Array<{ cle: string }> =
      await this.venteProduitRepository.query(
        `SELECT DISTINCT j.source_id || '|' || COALESCE(j.produit_id::text, '') AS cle
           FROM (${SQL_JOURNAL_MOUVEMENTS}) j
          WHERE j.type IN ('VENTE', 'DISTRIBUTION', 'RETOUR', 'REBUT')
            AND ${conditionPerimetreJournal(perimetre, '$1')}`,
        [user.organizationId],
      );
    return new Set(lignes.map((l) => l.cle));
  }

  private estAutorise(
    mouvement: MouvementVerification,
    autorises: Set<string> | null,
  ): boolean {
    if (!autorises) return true;
    return autorises.has(`${mouvement.source_id}|${mouvement.produit?.id ?? ''}`);
  }

  async listerMouvements(
    filtres: FiltresMouvements = {},
    autorises: Set<string> | null = null,
  ): Promise<ReponseMouvements> {
    const enrichis = (await this.chargerTousMouvementsEnrichis()).filter(
      (mouvement) => this.estAutorise(mouvement, autorises),
    );

    const filtresAppliques = this.appliquerFiltres(enrichis, filtres);
    const triees = filtresAppliques.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

    const page = Math.max(1, filtres.page ?? 1);
    const limit = Math.min(500, Math.max(1, filtres.limit ?? 50));
    const debut = (page - 1) * limit;

    return {
      items: triees.slice(debut, debut + limit),
      total: triees.length,
      page,
      limit,
      compteurs: {
        total: triees.length,
        ventes: triees.filter((mouvement) => mouvement.type === 'VENTE').length,
        distributions: triees.filter(
          (mouvement) => mouvement.type === 'DISTRIBUTION',
        ).length,
        retours: triees.filter((mouvement) => mouvement.type === 'RETOUR')
          .length,
        rebuts: triees.filter((mouvement) => mouvement.type === 'REBUT')
          .length,
        anomalies: triees.filter((mouvement) => mouvement.statut === 'anomalie')
          .length,
        bloques: triees.filter((mouvement) => mouvement.bloque).length,
      },
    };
  }

  private async chargerAnomaliesLiees(
    mouvement: MouvementVerification,
  ): Promise<AlerteAnomalie[]> {
    const ids = [mouvement.id, mouvement.source_id];
    const alertes = await this.alerteRepository.find({
      where: [{ mouvement_id: In(ids) }],
      order: { date_detection: 'DESC' },
    });

    const toutes = await this.alerteRepository.find({
      order: { date_detection: 'DESC' },
      take: 10000,
    });

    const dejaPresentes = new Set(alertes.map((alerte) => alerte.id));
    for (const alerte of toutes) {
      if (dejaPresentes.has(alerte.id)) continue;
      if (this.correspondAnomalie(alerte, mouvement)) {
        alertes.push(alerte);
        dejaPresentes.add(alerte.id);
      }
    }

    return alertes;
  }

  async obtenirMouvement(
    id: string,
    autorises: Set<string> | null = null,
  ): Promise<MouvementVerification> {
    let mouvement: MouvementVerification | null = null;

    const ligneVente = await this.venteProduitRepository.findOne({
      where: [{ id }, { vente_id: id }],
      relations: {
        vente: {
          vendeurAgent: true,
          revendeurCree: true,
          menage: true,
          piecesPreuve: true,
        },
        produit: { codeQr: true, lotProduit: true, entrepot: true },
        codeQr: true,
      },
      order: { date_creation: 'ASC' },
    });
    if (ligneVente) {
      mouvement = this.mapperVente(ligneVente);
    }

    if (!mouvement) {
      const distribution = await this.distributionRepository.findOne({
        where: { id },
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          menage: true,
          piecesPreuve: true,
        },
      });
      if (distribution) {
        mouvement = this.mapperDistribution(distribution);
      }
    }

    if (!mouvement) {
      const retour = await this.retourRepository.findOne({
        where: { id },
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          agent: true,
          entrepot: true,
          piecesPreuve: true,
        },
      });
      if (retour) {
        mouvement = this.mapperRetour(retour);
      }
    }

    if (!mouvement) {
      const rebut = await this.rebutRepository.findOne({
        where: { id },
        relations: {
          produit: { codeQr: true, lotProduit: true, entrepot: true },
          agent: true,
          entrepot: true,
          piecesPreuve: true,
        },
      });
      if (rebut) {
        mouvement = this.mapperRebut(rebut);
      }
    }

    // Hors périmètre : même réponse qu'un identifiant inexistant.
    if (!mouvement || !this.estAutorise(mouvement, autorises)) {
      throw new NotFoundException(
        `Mouvement de vérification avec l'identifiant "${id}" introuvable.`,
      );
    }

    const anomalies = await this.chargerAnomaliesLiees(mouvement);
    const idQr = mouvement.produit.code_qr_id;
    const codeQr = mouvement.produit.code_qr;
    const qrExistant =
      idQr || codeQr
        ? await this.codeQrRepository.findOne({
            where: [
              ...(idQr ? [{ id: idQr }] : []),
              ...(codeQr ? [{ code: codeQr }] : []),
            ],
            select: { id: true, code: true },
          })
        : null;
    const qrInconnu = !qrExistant;
    return this.appliquerStatut(mouvement, anomalies, { qrInconnu });
  }
}
