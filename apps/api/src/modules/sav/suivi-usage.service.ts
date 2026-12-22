import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  CategorieSuiviUsage,
  SuiviUsageSAV,
  TypeBeneficiaireSuivi,
} from './entities/suivi-usage-sav.entity';
import { TypeVente, Vente } from '../ventes/entities/vente.entity';
import { Produit } from '../products/entities/produit.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import {
  calculerPourcentageGarantie,
  Garantie,
} from '../garanties/entities/garantie.entity';
import { motifsSansGarantie, type MotifSansGarantie } from '../garanties/garantie-etat';
import { User } from '../identity/users/entities/user.entity';
import { Alerte, TypeAnomalie } from '../alertes/entities/alerte.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../../common/enums';
import { ENTREPOT_DEFAUT_ID } from '../entrepots/entities/entrepot.entity';
import { RetoursService } from './retours.service';
import { RebutsService } from './rebuts.service';
import { CreateUsageFollowupDto } from './dto/create-usage-followup.dto';

export interface MenageBeneficiaireOption {
  id_menage: string;
  nom_menage: string;
  produit_id?: string | null;
  numero_serie?: string | null;
}

/** Ménage ou acheteur proposé dans le formulaire de suivi d'usage. */
export interface BeneficiaireSuiviOption {
  /** Ménage : id du bénéficiaire. Acheteur : id de la vente finale. */
  id: string;
  type: TypeBeneficiaireSuivi;
  nom: string;
  telephone: string | null;
  localite: string | null;
  produit_id: string | null;
  numero_serie: string | null;
  modele: string | null;
  /** Origine du foyer : distribution, vente agent, vente revendeur. */
  origine: 'DISTRIBUTION' | 'VENTE_AGENT' | 'VENTE_REVENDEUR' | 'REMPLACEMENT' | 'AUTRE';
  /** Acheteur : revendeur qui a vendu le foyer. */
  revendeur: string | null;
  date: Date | null;
  dernier_suivi: Date | null;
}

export interface PageBeneficiairesSuivi {
  items: BeneficiaireSuiviOption[];
  total: number;
  page: number;
  limit: number;
  a_suivre: boolean;
}

export interface FicheSuiviUsageMinistere {
  id: string;
  date_suivi: Date;
  date_creation: Date;
  sensibilisation_realisee: boolean;
  categorie_suivi: string;
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  latitude: number;
  longitude: number;
  produit: { id: string; numero_serie: string | null; modele: string | null; statut_stock: string | null };
  menage: {
    id: string | null;
    identifiant_saisi: string;
    nom: string;
    numero_serie: string | null;
    telephone: string | null;
    region: string | null;
    commune: string | null;
    fokontany: string | null;
    projet: string | null;
  };
  agent: { id: string; nom: string | null; telephone: string | null };
  garantie: GarantieVue | null;
  mouvements_sav: Array<{
    type: 'RETOUR' | 'REBUT';
    produit_id: string;
    date: Date;
    motif: string;
    entrepot: string | null;
    region: string | null;
  }>;
}

/**
 * Garantie telle qu'affichée : « desactivee » (et non « expiree ») quand le
 * produit est retourné ou rebuté — elle est réactivée à la prochaine vente
 * ou distribution.
 */
export interface GarantieVue {
  statut: 'actif' | 'expiree' | 'desactivee';
  pourcentage_restant: number;
  date_activation: Date;
  date_expiration: Date;
  motif_desactivation: MotifSansGarantie | null;
}

function vueGarantie(
  dateActivation: Date,
  dateExpiration: Date,
  motif: MotifSansGarantie | null | undefined,
): GarantieVue {
  if (motif) {
    return {
      statut: 'desactivee',
      pourcentage_restant: 0,
      date_activation: dateActivation,
      date_expiration: dateExpiration,
      motif_desactivation: motif,
    };
  }
  const pourcentage = calculerPourcentageGarantie(dateActivation, dateExpiration);
  return {
    statut: pourcentage > 0 ? 'actif' : 'expiree',
    pourcentage_restant: pourcentage,
    date_activation: dateActivation,
    date_expiration: dateExpiration,
    motif_desactivation: null,
  };
}

@Injectable()
export class SuiviUsageService {
  private readonly logger = new Logger(SuiviUsageService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(SuiviUsageSAV)
    private readonly suiviRepository: Repository<SuiviUsageSAV>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(Beneficiaire)
    private readonly beneficiaireRepository: Repository<Beneficiaire>,
    @InjectRepository(Garantie)
    private readonly garantieRepository: Repository<Garantie>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly retoursService: RetoursService,
    private readonly rebutsService: RebutsService,
  ) {}

  async listerMenagesBeneficiaires(): Promise<MenageBeneficiaireOption[]> {
    const beneficiaires = await this.beneficiaireRepository.find({
      relations: { produit: true },
      order: { date_creation: 'DESC' },
      take: 200,
    });

    return beneficiaires
      .filter((b) => b.produit_id || b.achat_validee)
      .map((b) => ({
        id_menage: b.numero_serie || b.id,
        nom_menage:
          b.nom_chef_menage ||
          b.anarana_sy_fanampiny_loham_pianakaviana ||
          b.nom ||
          'Ménage',
        produit_id: b.produit_id ?? null,
        numero_serie: b.produit?.numero_serie ?? null,
      }));
  }

  /**
   * Ménages (foyer reçu par distribution ou vente agent) ou acheteurs simples
   * (vente finale par revendeur) dont le foyer peut être suivi, par tranches,
   * avec recherche (nom, téléphone, n° de série, localité).
   */
  async listerBeneficiairesSuivi(options: {
    type: TypeBeneficiaireSuivi;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PageBeneficiairesSuivi> {
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
    const recherche = options.search?.trim() ? `%${options.search.trim()}%` : null;
    const params: unknown[] = [recherche, limit, (page - 1) * limit];

    const sql =
      options.type === TypeBeneficiaireSuivi.ACHETEUR
        ? `SELECT v.id::text AS id,
                  COALESCE(NULLIF(TRIM(v.nom_acheteur), ''), 'Acheteur') AS nom,
                  NULLIF(TRIM(v.telephone_acheteur), '') AS telephone,
                  COALESCE(NULLIF(TRIM(v.adresse_village_fokontany), ''), v.region) AS localite,
                  prod.id AS produit_id, prod.numero_serie, prod.modele,
                  'VENTE_REVENDEUR' AS origine,
                  NULLIF(TRIM(CONCAT_WS(' ', r."firstName", r."lastName")), '') AS revendeur,
                  v.date_vente AS date,
                  (SELECT MAX(s.date_suivi) FROM suivi_usage_sav s WHERE s.vente_id = v.id) AS dernier_suivi,
                  COUNT(*) OVER () AS total
             FROM ventes v
             LEFT JOIN users r ON r.id = v.vendeur_agent_id
             JOIN LATERAL (
               SELECT p.id, p.numero_serie, p.modele
                 FROM produits p
                WHERE p.id IN (SELECT vp.produit_id FROM vente_produits vp WHERE vp.vente_id = v.id)
                   OR (v.qr_code_foyer IS NOT NULL
                       AND NOT EXISTS (SELECT 1 FROM vente_produits vpx WHERE vpx.vente_id = v.id)
                       AND (p.numero_serie = TRIM(v.qr_code_foyer)
                            OR p.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = TRIM(v.qr_code_foyer))))
                   -- Produit remis lors d'un remplacement SAV.
                   OR p.id IN (SELECT rp.nouveau_produit_id FROM remplacements rp WHERE rp.vente_id = v.id)
                -- Le dernier produit remplaçant prime sur le produit vendu.
                ORDER BY (SELECT MAX(rp.date_remplacement) FROM remplacements rp
                           WHERE rp.vente_id = v.id AND rp.nouveau_produit_id = p.id) DESC NULLS LAST
                LIMIT 1
             ) prod ON TRUE
            WHERE v.type_vente = '${TypeVente.VENTE_MENAGE_REVENDEUR}'
              AND ($1::text IS NULL OR CONCAT_WS(' ', v.nom_acheteur, v.telephone_acheteur, v.adresse_village_fokontany, v.region, prod.numero_serie, r."firstName", r."lastName") ILIKE $1)
            ORDER BY v.date_vente DESC NULLS LAST, v.id
            LIMIT $2 OFFSET $3`
        : `SELECT b.id::text AS id,
                  COALESCE(NULLIF(TRIM(COALESCE(b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom)), ''), 'Ménage') AS nom,
                  COALESCE(b.laharana_telefaonina, b.telephone) AS telephone,
                  NULLIF(CONCAT_WS(', ', COALESCE(b.fokontany, b.village), COALESCE(b.kaominina, b.commune), COALESCE(b.faritra, b.region)), '') AS localite,
                  prod.produit_id, p.numero_serie, p.modele,
                  prod.origine,
                  NULL::text AS revendeur,
                  prod.date,
                  (SELECT MAX(s.date_suivi) FROM suivi_usage_sav s WHERE s.menage_id = b.id) AS dernier_suivi,
                  COUNT(*) OVER () AS total
             FROM beneficiaires b
             JOIN LATERAL (
               SELECT x.produit_id, x.origine, x.date FROM (
                 SELECT d.produit_id, 'DISTRIBUTION' AS origine, d.date_distribution AS date
                   FROM distributions d
                  WHERE (d.menage_id = b.id OR d.id = b.distribution_id) AND d.produit_id IS NOT NULL
                 UNION ALL
                 SELECT vp.produit_id, 'VENTE_AGENT', v.date_vente
                   FROM ventes v JOIN vente_produits vp ON vp.vente_id = v.id
                  WHERE v.menage_id = b.id
                 UNION ALL
                 -- Produit remis lors d'un remplacement SAV (le plus récent prime).
                 SELECT rp.nouveau_produit_id, 'REMPLACEMENT', rp.date_remplacement
                   FROM remplacements rp
                  WHERE rp.menage_id = b.id
                 UNION ALL
                 SELECT b.produit_id, 'AUTRE', b.date_mise_a_jour
                  WHERE b.produit_id IS NOT NULL
               ) x
               -- Une distribution / vente réelle prime sur le simple lien produit.
               ORDER BY (x.origine = 'AUTRE'), x.date DESC NULLS LAST
               LIMIT 1
             ) prod ON TRUE
             LEFT JOIN produits p ON p.id = prod.produit_id
            WHERE ($1::text IS NULL OR CONCAT_WS(' ', b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom, b.telephone, b.laharana_telefaonina, b.fokontany, b.village, b.kaominina, b.commune, b.faritra, b.region, b.numero_serie, p.numero_serie) ILIKE $1)
            ORDER BY prod.date DESC NULLS LAST, b.id
            LIMIT $2 OFFSET $3`;

    const lignes: Array<Record<string, any>> = await this.dataSource.query(sql, params);
    const total = Number(lignes[0]?.total ?? 0);
    return {
      items: lignes.map((l) => ({
        id: l.id,
        type: options.type,
        nom: l.nom,
        telephone: l.telephone ?? null,
        localite: l.localite ?? null,
        produit_id: l.produit_id ?? null,
        numero_serie: l.numero_serie ?? null,
        modele: l.modele ?? null,
        origine: l.origine,
        revendeur: l.revendeur ?? null,
        date: l.date ?? null,
        dernier_suivi: l.dernier_suivi ?? null,
      })),
      total,
      page,
      limit,
      a_suivre: page * limit < total,
    };
  }

  /**
   * Résout le ménage ou l'acheteur suivi : identifiant et nom enregistrés
   * sur le suivi, à partir de la base (et non d'une saisie libre).
   */
  private async resoudreBeneficiaireSuivi(dto: CreateUsageFollowupDto): Promise<{
    type_beneficiaire: TypeBeneficiaireSuivi;
    menage_id: string | null;
    vente_id: string | null;
    id_menage: string;
    nom_menage: string;
  }> {
    if (dto.type_beneficiaire === TypeBeneficiaireSuivi.ACHETEUR) {
      const vente = await this.dataSource.getRepository(Vente).findOne({
        where: { id: dto.vente_id },
      });
      if (!vente || vente.type_vente !== TypeVente.VENTE_MENAGE_REVENDEUR) {
        throw new NotFoundException(
          'Acheteur introuvable : sélectionnez un acheteur issu d’une vente finale par revendeur.',
        );
      }
      return {
        type_beneficiaire: TypeBeneficiaireSuivi.ACHETEUR,
        menage_id: null,
        vente_id: vente.id,
        id_menage: vente.id,
        nom_menage: vente.nom_acheteur?.trim() || 'Acheteur',
      };
    }

    if (dto.menage_id) {
      const menage = await this.beneficiaireRepository.findOne({
        where: { id: dto.menage_id },
      });
      if (!menage) {
        throw new NotFoundException('Ménage introuvable.');
      }
      return {
        type_beneficiaire: TypeBeneficiaireSuivi.MENAGE,
        menage_id: menage.id,
        vente_id: null,
        id_menage: menage.numero_serie || menage.id,
        nom_menage:
          menage.anarana_sy_fanampiny_loham_pianakaviana ||
          menage.nom_chef_menage ||
          menage.nom ||
          dto.nom_menage?.trim() ||
          'Ménage',
      };
    }

    // Ancien format : code ménage libre, rattaché au ménage s'il existe.
    const code = dto.id_menage?.trim();
    if (!code || !dto.nom_menage?.trim()) {
      throw new BadRequestException('Sélectionnez le ménage ou l’acheteur suivi.');
    }
    const menage = await this.beneficiaireRepository
      .createQueryBuilder('b')
      .where('b.id::text = :code OR b.numero_serie = :code OR b.menage = :code', { code })
      .getOne();
    return {
      type_beneficiaire: TypeBeneficiaireSuivi.MENAGE,
      menage_id: menage?.id ?? null,
      vente_id: null,
      id_menage: code,
      nom_menage: dto.nom_menage.trim(),
    };
  }

  async listerSuivis(entrepriseId?: string): Promise<
    Array<SuiviUsageSAV & { garantie: GarantieVue | null }>
  > {
    const requete = this.suiviRepository
      .createQueryBuilder('suivi')
      .leftJoinAndSelect('suivi.produit', 'produit')
      .leftJoinAndSelect('suivi.agent', 'agent')
      .orderBy('suivi.date_suivi', 'DESC');
    if (entrepriseId) {
      requete.innerJoin(
        'lots_produit',
        'lot',
        'lot.id = produit.lot_produit_id AND lot.id_entreprise_ref = :entrepriseId',
        { entrepriseId },
      );
    }
    const suivis = await requete.getMany();
    const garanties = await this.garantieRepository.find();
    const garParProduit = new Map<string, Garantie>();
    for (const g of garanties) {
      garParProduit.set(g.produit_id, g);
    }
    // Retour / rebut : garantie désactivée (et non expirée).
    const motifs = await motifsSansGarantie(
      this.dataSource,
      Array.from(new Set(suivis.map((s) => s.produit_id))),
    );
    return suivis.map((s) => {
      const g = garParProduit.get(s.produit_id);
      return Object.assign(s, {
        garantie: g
          ? vueGarantie(g.date_activation, g.date_expiration, motifs.get(s.produit_id))
          : null,
      });
    });
  }

  /**
   * Suivis d'usage des ménages rattachés aux projets du ministère (ménage
   * identifié par son id / numéro de série, ou ménage ayant reçu le produit
   * en distribution), avec toutes les informations de la fiche : produit,
   * garantie, ménage, projet, agent et mouvements Retour / Rebut du produit.
   */
  async listerSuivisMinistere(user: User): Promise<FicheSuiviUsageMinistere[]> {
    if (!user.organizationId) {
      throw new ForbiddenException('Aucun ministère n’est associé à ce compte.');
    }
    const projets: Array<{ id: string }> = await this.dataSource.query(
      `SELECT p.id FROM projets p
         LEFT JOIN organizations o ON o.id = $1
        WHERE p.ministere_id = $1
           OR p.bailleur_id = $1
           OR (o.name IS NOT NULL AND LOWER(TRIM(p.nom_ministere)) = LOWER(TRIM(o.name)))`,
      [user.organizationId],
    );
    const projetIds = projets.map((projet) => projet.id);
    if (projetIds.length === 0) return [];

    const lignes: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT s.*,
              p.numero_serie AS produit_numero_serie,
              p.modele AS produit_modele,
              p.statut_stock::text AS produit_statut_stock,
              TRIM(CONCAT(a."firstName", ' ', a."lastName")) AS agent_nom,
              COALESCE(a."phoneNumber", a.telephone) AS agent_telephone,
              m.id AS menage_uuid,
              m.numero_serie AS menage_numero_serie,
              COALESCE(m.anarana_sy_fanampiny_loham_pianakaviana, m.nom_chef_menage) AS menage_nom,
              COALESCE(m.laharana_telefaonina, m.telephone) AS menage_telephone,
              COALESCE(m.faritra, m.region) AS menage_region,
              COALESCE(m.kaominina, m.commune) AS menage_commune,
              COALESCE(m.fokontany, m.village) AS menage_fokontany,
              pr.titre AS projet_titre,
              g.statut::text AS garantie_statut,
              g.date_activation AS garantie_date_activation,
              g.date_expiration AS garantie_date_expiration
         FROM suivi_usage_sav s
         LEFT JOIN produits p ON p.id = s.produit_id
         LEFT JOIN users a ON a.id = s.agent_id
         LEFT JOIN garanties g ON g.produit_id = s.produit_id
         LEFT JOIN LATERAL (
           SELECT b.* FROM beneficiaires b
            WHERE b.projet_id = ANY($1::uuid[])
              AND (b.id = s.menage_id
                   OR b.id::text = s.id_menage
                   OR b.numero_serie = s.id_menage
                   OR EXISTS (SELECT 1 FROM distributions d
                               WHERE d.produit_id = s.produit_id
                                 AND (d.menage_id = b.id OR d.id = b.distribution_id)))
            LIMIT 1
         ) m ON TRUE
         LEFT JOIN projets pr ON pr.id = m.projet_id
        WHERE m.id IS NOT NULL
          -- Le ministère suit uniquement les ménages, pas les acheteurs de revendeurs.
          AND COALESCE(s.type_beneficiaire, 'MENAGE') = 'MENAGE'
        ORDER BY s.date_suivi DESC`,
      [projetIds],
    );
    if (lignes.length === 0) return [];

    // Mouvements Retour / Rebut des produits suivis.
    const produitIds = Array.from(new Set(lignes.map((l) => String(l.produit_id))));
    const mouvements: Array<{
      type: 'RETOUR' | 'REBUT';
      produit_id: string;
      date: Date;
      motif: string;
      entrepot: string | null;
      region: string | null;
    }> = await this.dataSource.query(
      `SELECT 'RETOUR' AS type, r.produit_id, r.date_retour AS date, r.motif, e.nom AS entrepot, r.region
         FROM retours r LEFT JOIN entrepots e ON e.id = r.entrepot_id
        WHERE r.produit_id = ANY($1::uuid[])
       UNION ALL
       SELECT 'REBUT' AS type, rb.produit_id, rb.date_rebut AS date, rb.motif, e.nom AS entrepot, rb.region
         FROM rebuts rb LEFT JOIN entrepots e ON e.id = rb.entrepot_id
        WHERE rb.produit_id = ANY($1::uuid[])
       ORDER BY date DESC`,
      [produitIds],
    );
    const mouvementsParProduit = new Map<string, typeof mouvements>();
    for (const mouvement of mouvements) {
      const liste = mouvementsParProduit.get(mouvement.produit_id) ?? [];
      liste.push(mouvement);
      mouvementsParProduit.set(mouvement.produit_id, liste);
    }

    const motifs = await motifsSansGarantie(this.dataSource, produitIds);
    const texte = (valeur: unknown) =>
      valeur === null || valeur === undefined || valeur === '' ? null : String(valeur);
    return lignes.map((l) => {
      const dateActivation = l.garantie_date_activation as Date | null;
      const dateExpiration = l.garantie_date_expiration as Date | null;
      return {
        id: String(l.id),
        date_suivi: l.date_suivi as Date,
        date_creation: l.date_creation as Date,
        sensibilisation_realisee: Boolean(l.sensibilisation_realisee),
        categorie_suivi: String(l.categorie_suivi),
        detail_utilisation: texte(l.detail_utilisation),
        detail_incident: texte(l.detail_incident),
        satisfaction_etoiles: Number(l.satisfaction_etoiles),
        latitude: Number(l.latitude),
        longitude: Number(l.longitude),
        produit: {
          id: String(l.produit_id),
          numero_serie: texte(l.produit_numero_serie),
          modele: texte(l.produit_modele),
          statut_stock: texte(l.produit_statut_stock),
        },
        menage: {
          id: texte(l.menage_uuid),
          identifiant_saisi: String(l.id_menage),
          nom: texte(l.menage_nom) ?? String(l.nom_menage),
          numero_serie: texte(l.menage_numero_serie),
          telephone: texte(l.menage_telephone),
          region: texte(l.menage_region),
          commune: texte(l.menage_commune),
          fokontany: texte(l.menage_fokontany),
          projet: texte(l.projet_titre),
        },
        agent: {
          id: String(l.agent_id),
          nom: texte(l.agent_nom),
          telephone: texte(l.agent_telephone),
        },
        garantie:
          dateActivation && dateExpiration
            ? vueGarantie(dateActivation, dateExpiration, motifs.get(String(l.produit_id)))
            : null,
        mouvements_sav: mouvementsParProduit.get(String(l.produit_id)) ?? [],
      };
    });
  }

  async obtenirStatistiques() {
    const suivis = await this.suiviRepository.find();
    const total = suivis.length;
    const sensibilisations = suivis.filter(
      (s) => s.sensibilisation_realisee,
    ).length;
    const incidents = suivis.filter(
      (s) => s.categorie_suivi === CategorieSuiviUsage.INCIDENT,
    ).length;
    const moyenneSatisfaction =
      total > 0
        ? Math.round(
            (suivis.reduce((acc, s) => acc + s.satisfaction_etoiles, 0) /
              total) *
              100,
          ) / 100
        : 0;

    return {
      total,
      sensibilisations_realisees: sensibilisations,
      incidents_declares: incidents,
      moyenne_satisfaction: moyenneSatisfaction,
    };
  }

  async creerSuiviUsage(
    dto: CreateUsageFollowupDto,
    agentId: string,
  ): Promise<SuiviUsageSAV & { garantie?: Garantie | null }> {
    const produit = dto.produit_id
      ? await this.produitRepository.findOne({ where: { id: dto.produit_id } })
      : await this.produitRepository.findOne({
          where: { numero_serie: dto.numero_serie?.trim() },
        });

    if (!produit) {
      throw new NotFoundException(
        'Produit introuvable avec cet identifiant ou numéro de série.',
      );
    }

    const beneficiaire = await this.resoudreBeneficiaireSuivi(dto);
    const garantie = await this.garantieRepository.findOne({
      where: { produit_id: produit.id },
    });
    const horodatageServeur = new Date();

    const suivi = await this.dataSource.transaction(async (manager) => {
      const suiviRepo = manager.getRepository(SuiviUsageSAV);
      const alerteRepo = manager.getRepository(Alerte);

      const saved = await suiviRepo.save(
        suiviRepo.create({
          produit_id: produit.id,
          agent_id: agentId,
          type_beneficiaire: beneficiaire.type_beneficiaire,
          menage_id: beneficiaire.menage_id,
          vente_id: beneficiaire.vente_id,
          id_menage: beneficiaire.id_menage,
          nom_menage: beneficiaire.nom_menage,
          sensibilisation_realisee: dto.sensibilisation_realisee,
          categorie_suivi: dto.categorie_suivi,
          detail_utilisation:
            dto.categorie_suivi === CategorieSuiviUsage.UTILISATION
              ? dto.detail_utilisation ?? null
              : null,
          detail_incident:
            dto.categorie_suivi === CategorieSuiviUsage.INCIDENT
              ? dto.detail_incident ?? null
              : null,
          satisfaction_etoiles: dto.satisfaction_etoiles,
          latitude: dto.latitude,
          longitude: dto.longitude,
          date_suivi: horodatageServeur,
        }),
      );

      if (dto.categorie_suivi === CategorieSuiviUsage.INCIDENT) {
        await alerteRepo.save(
          alerteRepo.create({
            produit_id: produit.id,
            type_anomalie: TypeAnomalie.INCIDENT_SUIVI_USAGE,
            gravite: 'moyenne',
            couleur: 'orange',
            statut: 'ouverte',
            description: `Incident SAV signalé lors du suivi d'usage (${dto.detail_incident ?? 'incident'}) pour le produit ${produit.numero_serie} (${saved.type_beneficiaire === TypeBeneficiaireSuivi.ACHETEUR ? 'acheteur' : 'ménage'} ${saved.nom_menage}).`,
            notification_superadmin_envoyee: true,
            date_notification_superadmin: horodatageServeur,
            date_detection: horodatageServeur,
            metadata: {
              section: 'SUIVI_USAGE',
              suivi_id: saved.id,
              garantie_id: garantie?.id ?? null,
              detail_incident: dto.detail_incident ?? null,
              satisfaction_etoiles: saved.satisfaction_etoiles,
              latitude: saved.latitude,
              longitude: saved.longitude,
            },
          }),
        );
      }

      return saved;
    });

    await this.auditService.log({
      userId: agentId,
      action: AuditAction.USER_UPDATE,
      entity: 'SuiviUsageSAV',
      entityId: suivi.id,
      details: {
        section: 'SUIVI_USAGE',
        produit_id: produit.id,
        numero_serie: produit.numero_serie,
        garantie_id: garantie?.id ?? null,
        type_beneficiaire: suivi.type_beneficiaire,
        menage_id: suivi.menage_id,
        vente_id: suivi.vente_id,
        id_menage: suivi.id_menage,
        nom_menage: suivi.nom_menage,
        sensibilisation_realisee: suivi.sensibilisation_realisee,
        categorie_suivi: suivi.categorie_suivi,
        detail_utilisation: suivi.detail_utilisation,
        detail_incident: suivi.detail_incident,
        satisfaction_etoiles: suivi.satisfaction_etoiles,
        latitude: suivi.latitude,
        longitude: suivi.longitude,
        date_suivi: suivi.date_suivi,
      },
    });

    this.eventEmitter.emit('sav.suivi_usage.enregistre', {
      suiviId: suivi.id,
      produitId: produit.id,
      garantieId: garantie?.id ?? null,
      typeBeneficiaire: suivi.type_beneficiaire,
      menageId: suivi.menage_id,
      venteId: suivi.vente_id,
      idMenage: suivi.id_menage,
      nomMenage: suivi.nom_menage,
      sensibilisationRealisee: suivi.sensibilisation_realisee,
      categorieSuivi: suivi.categorie_suivi,
      detailUtilisation: suivi.detail_utilisation,
      detailIncident: suivi.detail_incident,
      satisfactionEtoiles: suivi.satisfaction_etoiles,
      latitude: suivi.latitude,
      longitude: suivi.longitude,
      dateSuivi: suivi.date_suivi,
      agentId,
    });

    this.logger.log(
      `[SAV SUIVI USAGE] ${suivi.type_beneficiaire} ${suivi.id_menage} (${suivi.nom_menage}) — ${suivi.categorie_suivi} — ${suivi.satisfaction_etoiles}/5`,
    );

    return Object.assign(suivi, { garantie: garantie ?? null });
  }

  async arbitrerSuiviUsage(
    suiviId: string,
    payload: {
      decision: 'retour' | 'rebut';
      motif_decision: string;
      entrepot_id?: string;
    },
    superadminId: string,
  ) {
    const suivi = await this.suiviRepository.findOne({
      where: { id: suiviId },
      relations: { produit: true },
    });
    if (!suivi) {
      throw new NotFoundException(`Suivi d'usage "${suiviId}" introuvable.`);
    }

    const entrepotId =
      payload.entrepot_id ||
      suivi.produit?.entrepot_id ||
      ENTREPOT_DEFAUT_ID;
    const motif =
      payload.motif_decision?.trim() ||
      `Arbitrage Superadmin (${payload.decision})`;
    const dateArbitrage = new Date();

    const resultat =
      payload.decision === 'retour'
        ? await this.retoursService.creerRetour(
            {
              produit_id: suivi.produit_id,
              motif: `Arbitrage SAV (*Retour) : ${motif}`,
              entrepot_id: entrepotId,
              latitude: suivi.latitude,
              longitude: suivi.longitude,
              photos_urls: ['/uploads/sav/arbitrage-retour.jpg'],
            },
            [],
            superadminId,
          )
        : await this.rebutsService.creerRebut(
            {
              produit_id: suivi.produit_id,
              motif: `Arbitrage SAV (*Rebut) : ${motif}`,
              entrepot_id: entrepotId,
              latitude: suivi.latitude,
              longitude: suivi.longitude,
              photos_urls: ['/uploads/sav/arbitrage-rebut.jpg'],
            },
            [],
            superadminId,
          );

    await this.auditService.log({
      userId: superadminId,
      action: AuditAction.USER_UPDATE,
      entity: 'SuiviUsageSAV',
      entityId: suivi.id,
      details: {
        section: 'SAV_ARBITRAGE',
        decision: payload.decision,
        motif_decision: motif,
        administrateur_id: superadminId,
        date_arbitrage: dateArbitrage,
        produit_id: suivi.produit_id,
      },
    });

    this.eventEmitter.emit('sav.arbitrage.effectue', {
      suiviId: suivi.id,
      decision: payload.decision,
      motifDecision: motif,
      administrateurId: superadminId,
      dateArbitrage,
    });

    return {
      suiviId: suivi.id,
      decision: payload.decision,
      motif_decision: motif,
      administrateur_id: superadminId,
      date_arbitrage: dateArbitrage,
      resultat,
    };
  }
}
