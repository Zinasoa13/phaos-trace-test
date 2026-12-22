import { SQL_JOURNAL_MOUVEMENTS } from '../historique/historique.sql';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  resoudreCoordonneesRegion,
  trouverRegionMadagascar,
} from '../../common/constants/madagascar-regions';
import { RoleName } from '../../common/enums';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import {
  CanalDistribution,
  Distribution,
} from '../distributions/entities/distribution.entity/distribution.entity';
import { User } from '../identity/users/entities/user.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Projet } from '../projets/entities/projet.entity';
import { Produit } from '../products/entities/produit.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { Retour } from '../sav/entities/retour.entity';
import { SuiviUsageSAV } from '../sav/entities/suivi-usage-sav.entity';
import { TypeVente, Vente } from '../ventes/entities/vente.entity';

type TypeMouvement =
  | 'TOUS'
  | 'TOUTES_VENTES'
  | 'DISTRIBUTION'
  | 'VENTE_FINALE'
  | 'VENTE_A_REVENDEUR'
  | 'VENTE_FINALE_PAR_REVENDEUR'
  | 'VENTE'
  | 'REVENDEUR'
  | 'DISTRIBUTION_SUBVENTIONNEE'
  | 'SAV_RETOUR'
  | 'SAV_REBUT'
  | 'SAV_SUIVI';

const TYPES_SAV = ['SAV_RETOUR', 'SAV_REBUT', 'SAV_SUIVI'];

/** Filtres disponibles pour le superadmin et le responsable entreprise. */
const TYPES_MOUVEMENT_COMPLETS: TypeMouvement[] = [
  'TOUS',
  'TOUTES_VENTES',
  'DISTRIBUTION',
  'DISTRIBUTION_SUBVENTIONNEE',
  'VENTE_FINALE',
  'VENTE_A_REVENDEUR',
  'VENTE_FINALE_PAR_REVENDEUR',
  'VENTE',
  'REVENDEUR',
  'SAV_RETOUR',
  'SAV_REBUT',
  'SAV_SUIVI',
];
type StatutMenage = 'TOUS' | 'MENAGE_ENREGISTRE' | 'DISTRIBUTION_EFFECTUEE';

export interface AcheteurCarte {
  id: string | null;
  type: 'REVENDEUR' | 'CLIENT';
  nom_complet: string | null;
  raison_sociale: string | null;
  telephone: string | null;
  contact: string | null;
  adresse: string | null;
  point_vente: string | null;
  identifiant: string | null;
  cin: string | null;
  organisation: string | null;
  region: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface FiltresCartographie {
  region?: string;
  entrepriseId?: string;
  typeMouvement?: string;
  statutMenage?: StatutMenage | string;
  periode?: string;
}

export interface PointPosition {
  latitude: number | null;
  longitude: number | null;
  precision_position: 'GPS_MOBILE' | 'REGION' | 'INCONNUE';
}

export interface MouvementCarte extends PointPosition {
  id: string;
  date_mouvement: Date | string;
  type_mouvement: string;
  produit_id?: string | null;
  numero_serie?: string | null;
  agent?: string | null;
  revendeur?: string | null;
  acheteur?: AcheteurCarte | null;
  revendeur_vendeur?: AcheteurCarte | null;
  menage_id?: string | null;
  menage?: string | null;
  menage_numero_serie?: string | null;
  region: string | null;
  statut_menage?: string | null;
  /** Canal de la distribution (gratuit / subventionne), null pour les autres mouvements. */
  canal_distribution?: string | null;
}

export interface DonneesCartographie {
  role: string;
  menages: Array<Record<string, unknown> & PointPosition>;
  mouvements: MouvementCarte[];
  regions: Array<{
    region: string;
    menages_total: number;
    menages_non_definis: number;
    menages_vente: number;
    menages_distribution: number;
    ventes: number;
    distributions: number;
    revendeurs: number;
    sav: number;
    mouvements_total: number;
    foyers_servis: number;
    taux_couverture: number;
  }>;
  total_menages: number;
  total_mouvements: number;
}

@Injectable()
export class CartographieService {
  constructor(
    @InjectRepository(Vente)
    private readonly venteRepository: Repository<Vente>,
    @InjectRepository(Beneficiaire)
    private readonly beneficiaireRepository: Repository<Beneficiaire>,
    @InjectRepository(Projet)
    private readonly projetRepository: Repository<Projet>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(Rebut)
    private readonly rebutRepository: Repository<Rebut>,
    @InjectRepository(Retour)
    private readonly retourRepository: Repository<Retour>,
    @InjectRepository(SuiviUsageSAV)
    private readonly suiviSavRepository: Repository<SuiviUsageSAV>,
  ) {}

  async obtenirDonnees(
    user: User,
    filtres: FiltresCartographie = {},
  ): Promise<DonneesCartographie> {
    const role = this.roleDe(user);
    if (![RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE, RoleName.MINISTERE].includes(role as RoleName)) {
      throw new ForbiddenException('Ce rôle ne peut pas consulter la cartographie.');
    }

    const entrepriseId =
      role === RoleName.RESPONSABLE_ENTREPRISE
        ? user.organizationId
        : role === RoleName.SUPERADMIN
          ? filtres.entrepriseId
          : undefined;
    if (role === RoleName.RESPONSABLE_ENTREPRISE && !entrepriseId) {
      throw new ForbiddenException('Aucune entreprise n’est associée à ce compte.');
    }
    if (role === RoleName.MINISTERE && !user.organizationId) {
      throw new ForbiddenException('Aucun ministère n’est associé à ce compte.');
    }

    // Ministère : distributions et suivis d'usage des ménages de ses projets.
    const typeMouvement: TypeMouvement =
      role === RoleName.MINISTERE
        ? filtres.typeMouvement === 'DISTRIBUTION' || filtres.typeMouvement === 'SAV_SUIVI'
          ? filtres.typeMouvement
          : 'TOUS'
        : this.normaliserTypeMouvement(filtres.typeMouvement);
    const statutMenage = this.normaliserStatutMenage(filtres.statutMenage);

    let projetIds: string[] | undefined;
    if (role === RoleName.MINISTERE) {
      const organisation = await this.organizationRepository.findOne({
        where: { id: user.organizationId },
        select: { id: true, name: true },
      });
      if (!organisation) {
        throw new ForbiddenException('Le ministère associé à ce compte est introuvable.');
      }
      const projets = await this.projetRepository
        .createQueryBuilder('projet')
        .where(
          '(projet.ministere_id = :organizationId OR LOWER(TRIM(projet.nom_ministere)) = LOWER(TRIM(:organizationName)))',
          {
            organizationId: user.organizationId,
            organizationName: organisation.name,
          },
        )
        .getMany();
      projetIds = projets.map((projet) => projet.id);
    }

    const ventes =
      role === RoleName.MINISTERE
        ? []
        : await this.chargerVentes(entrepriseId, role);
    const distributions = await this.chargerDistributions(
      entrepriseId,
      projetIds,
      role,
    );
    const ventesMouvements = ventes.filter((vente) =>
      this.venteCorrespondAuFiltre(vente.type_vente, typeMouvement),
    );
    const distributionsMouvements =
      typeMouvement === 'TOUS' || typeMouvement === 'DISTRIBUTION'
        ? distributions
        : typeMouvement === 'DISTRIBUTION_SUBVENTIONNEE'
          ? distributions.filter(
              (distribution) =>
                distribution.canal === CanalDistribution.SUBVENTIONNE,
            )
          : [];
    const menageIdsMouvements = new Set<string>();
    for (const vente of ventesMouvements) {
      if (vente.menage_id) menageIdsMouvements.add(vente.menage_id);
    }
    for (const distribution of distributionsMouvements) {
      if (distribution.menage_id) menageIdsMouvements.add(distribution.menage_id);
    }

    const menagesQuery = this.beneficiaireRepository
      .createQueryBuilder('menage')
      .leftJoinAndSelect('menage.distribution', 'distribution')
      .leftJoinAndSelect('menage.projet', 'projet');
    if (role === RoleName.MINISTERE) {
      if (!projetIds?.length) {
        menagesQuery.andWhere('1 = 0');
      } else {
        menagesQuery
          .andWhere('menage.projet_id IN (:...projetIds)', { projetIds })
          .andWhere(
            '(menage.distribution_id IS NOT NULL OR distribution.id IS NOT NULL)',
          );
      }
    } else if (
      role === RoleName.RESPONSABLE_ENTREPRISE ||
      (role === RoleName.SUPERADMIN && entrepriseId)
    ) {
      if (menageIdsMouvements.size === 0) {
        menagesQuery.andWhere('1 = 0');
      } else {
        menagesQuery.andWhere('menage.id IN (:...menageIds)', {
          menageIds: Array.from(menageIdsMouvements),
        });
      }
    }
    const menages = await menagesQuery
      .orderBy('menage.date_mise_a_jour', 'DESC')
      .getMany();

    const mouvements: MouvementCarte[] = [];
    if (role !== RoleName.MINISTERE && typeMouvement !== 'DISTRIBUTION') {
      for (const vente of ventesMouvements) {
        const estVenteRevendeur =
          vente.type_vente === TypeVente.VENTE_REVENDEUR;
        const region = this.regionVente(vente);
        if (!this.regionCorrespond(region, filtres.region)) continue;
        if (!this.periodeCorrespond(vente.date_vente, filtres.periode)) continue;
        const typeVente = this.typeMouvementVente(vente.type_vente);
        mouvements.push({
          id: vente.id,
          ...this.resoudrePosition(vente.latitude, vente.longitude, region, vente.id),
          date_mouvement: vente.date_vente,
          type_mouvement: typeVente,
          produit_id: vente.produits?.[0]?.produit?.id ?? null,
          numero_serie:
            vente.produits?.[0]?.produit?.numero_serie ??
            vente.qr_code_foyer ??
            null,
          agent: vente.vendeurAgent
            ? `${vente.vendeurAgent.firstName} ${vente.vendeurAgent.lastName}`.trim()
            : vente.vendeur_agent_id,
          revendeur: vente.revendeurCree
            ? `${vente.revendeurCree.firstName} ${vente.revendeurCree.lastName}`.trim()
            : null,
          acheteur:
            estVenteRevendeur
              ? this.acheteurRevendeur(vente, region)
              : vente.type_vente === TypeVente.VENTE_MENAGE_REVENDEUR
                ? this.acheteurClient(vente, region)
                : null,
          revendeur_vendeur:
            vente.type_vente === TypeVente.VENTE_MENAGE_REVENDEUR
              ? this.revendeurVendeur(vente)
              : null,
          menage_id: vente.menage_id ?? null,
          menage: vente.menage?.nom_chef_menage ?? vente.nom_acheteur,
          menage_numero_serie: vente.menage?.numero_serie ?? null,
          region,
          statut_menage: vente.menage?.statut_vente ?? null,
        });
      }
    }

    for (const distribution of distributionsMouvements) {
      if (!this.regionCorrespond(distribution.region, filtres.region)) continue;
      if (!this.periodeCorrespond(distribution.date_distribution, filtres.periode)) continue;
      mouvements.push({
        id: distribution.id,
        ...this.resoudrePosition(
          distribution.latitude,
          distribution.longitude,
          distribution.region,
          distribution.id,
        ),
        date_mouvement: distribution.date_distribution,
        type_mouvement: 'DISTRIBUTION',
        produit_id: distribution.produit_id,
        numero_serie: distribution.produit?.numero_serie ?? null,
        agent: distribution.responsable_distributeur ?? null,
        menage_id: distribution.menage_id ?? null,
        menage: distribution.menage?.nom_chef_menage ?? distribution.beneficiaire,
        menage_numero_serie: distribution.menage?.numero_serie ?? null,
        region: distribution.region || null,
        statut_menage: distribution.menage?.statut_validation ?? null,
        canal_distribution: distribution.canal ?? null,
      });
    }

    if (
      (role === RoleName.SUPERADMIN ||
        role === RoleName.RESPONSABLE_ENTREPRISE) &&
      (typeMouvement === 'TOUS' || TYPES_SAV.includes(typeMouvement))
    ) {
      const mouvementsSav = await this.chargerMouvementsSav(
        entrepriseId,
        role,
        filtres,
      );
      mouvements.push(
        ...(typeMouvement === 'TOUS'
          ? mouvementsSav
          : mouvementsSav.filter(
              (mouvement) => mouvement.type_mouvement === typeMouvement,
            )),
      );
    }

    if (
      role === RoleName.MINISTERE &&
      (typeMouvement === 'TOUS' || typeMouvement === 'SAV_SUIVI')
    ) {
      mouvements.push(
        ...(await this.chargerSuivisMenagesMinistere(projetIds ?? [], filtres)),
      );
    }

    const menagesFiltres = menages.filter((menage) => {
      const statut = this.statutMenage(menage);
      return (
        (statutMenage === 'TOUS' || statut === statutMenage) &&
        this.regionCorrespond(menage.region ?? menage.faritra, filtres.region) &&
        this.periodeCorrespond(menage.date_creation, filtres.periode)
      );
    });
    const menagesCarte = menagesFiltres.map((menage) => ({
      id: menage.id,
      numero_serie: menage.numero_serie ?? null,
      nom:
        menage.anarana_sy_fanampiny_loham_pianakaviana ??
        menage.nom_chef_menage ??
        menage.nom ??
        null,
      canal: role === RoleName.MINISTERE ? 'distribution' : menage.canal,
      region: menage.region ?? menage.faritra ?? null,
      statut: this.statutMenage(menage),
      date_mouvement: menage.distribution?.date_distribution ?? menage.date_creation,
      ...this.resoudrePosition(
        menage.latitude,
        menage.longitude,
        menage.region ?? menage.faritra,
        menage.id,
      ),
    }));

    const regions = this.agregerParRegion(
      menagesFiltres,
      mouvements,
      role === RoleName.MINISTERE,
    );
    const result: DonneesCartographie = {
      role,
      menages: menagesCarte,
      mouvements: mouvements.sort(
        (a, b) => new Date(b.date_mouvement).getTime() - new Date(a.date_mouvement).getTime(),
      ),
      regions,
      total_menages: menagesFiltres.length,
      total_mouvements: mouvements.length,
    };
    return result;
  }

  async obtenirEntreprise(user: User, region?: string) {
    const donnees = await this.obtenirDonnees(user, { region });
    return {
      total_points: donnees.mouvements.length,
      points: donnees.mouvements.map((mouvement) => ({
        ...mouvement,
        type: mouvement.type_mouvement.toLowerCase(),
        date: mouvement.date_mouvement,
      })),
    };
  }

  async obtenirInstitutionnelle(user: User, region?: string, statut?: string) {
    const donnees = await this.obtenirDonnees(user, {
      region,
      typeMouvement: 'DISTRIBUTION',
      statutMenage: statut,
    });
    return {
      total_menages: donnees.total_menages,
      total_points: donnees.menages.length,
      points: donnees.menages.map((menage) => ({
        ...menage,
        date: menage.date_mouvement,
      })),
      mouvements: donnees.mouvements,
      regions: donnees.regions,
    };
  }

  private async chargerVentes(
    entrepriseId: string | undefined,
    role: string,
  ): Promise<Vente[]> {
    const query = this.venteRepository
      .createQueryBuilder('vente')
      .leftJoinAndSelect('vente.menage', 'menage')
      .leftJoinAndSelect('vente.vendeurAgent', 'vendeurAgent')
      .leftJoinAndSelect('vendeurAgent.organization', 'vendeurOrganisation')
      .leftJoinAndSelect('vente.revendeurCree', 'revendeurCree')
      .leftJoinAndSelect('revendeurCree.organization', 'revendeurOrganisation')
      .leftJoinAndSelect('vente.produits', 'venteProduit')
      .leftJoinAndSelect('venteProduit.produit', 'produit');
    // Périmètre entreprise : ventes portant un produit d'un de ses lots
    // (règle commune avec l'historique des mouvements).
    if (
      entrepriseId &&
      (role === RoleName.RESPONSABLE_ENTREPRISE || role === RoleName.SUPERADMIN)
    ) {
      query.andWhere(
        `vente.id::text IN (SELECT j.source_id FROM (${SQL_JOURNAL_MOUVEMENTS}) j WHERE j.type = 'VENTE' AND j.entreprise_id = :entrepriseId)`,
        { entrepriseId },
      );
    }
    return query.orderBy('vente.date_vente', 'DESC').getMany();
  }

  private typeMouvementVente(typeVente: TypeVente): string {
    const types: Record<TypeVente, string> = {
      [TypeVente.VENTE_MENAGE_AGENT]: 'VENTE_FINALE',
      [TypeVente.VENTE_REVENDEUR]: 'VENTE_A_REVENDEUR',
      [TypeVente.VENTE_MENAGE_REVENDEUR]: 'VENTE_FINALE_PAR_REVENDEUR',
    };
    return types[typeVente];
  }

  private venteCorrespondAuFiltre(
    typeVente: TypeVente,
    filtre: TypeMouvement,
  ): boolean {
    if (filtre === 'TOUS' || filtre === 'TOUTES_VENTES') return true;
    if (filtre === 'VENTE') {
      return typeVente !== TypeVente.VENTE_REVENDEUR;
    }
    if (filtre === 'REVENDEUR') {
      return typeVente === TypeVente.VENTE_REVENDEUR;
    }
    return this.typeMouvementVente(typeVente) === filtre;
  }

  private acheteurRevendeur(
    vente: Vente,
    region: string | null,
  ): AcheteurCarte {
    const revendeur = vente.revendeurCree;
    const nomComplet =
      vente.nom_acheteur ||
      [revendeur?.firstName, revendeur?.lastName].filter(Boolean).join(' ') ||
      null;
    const adresse =
      vente.adresse_village_fokontany || revendeur?.address || null;

    return {
      id: revendeur?.id ?? vente.revendeur_cree_id ?? null,
      type: 'REVENDEUR',
      nom_complet: nomComplet,
      raison_sociale: revendeur?.organization?.name ?? vente.nom_acheteur ?? null,
      telephone:
        vente.telephone_acheteur ||
        revendeur?.phoneNumber ||
        revendeur?.telephone ||
        null,
      contact:
        revendeur?.phoneNumber ||
        revendeur?.telephone ||
        vente.telephone_acheteur ||
        null,
      adresse,
      point_vente: vente.adresse_village_fokontany || null,
      identifiant:
        revendeur?.username ??
        revendeur?.id ??
        vente.revendeur_cree_id ??
        null,
      cin: null,
      organisation: revendeur?.organization?.name ?? null,
      region,
      latitude: vente.latitude ?? null,
      longitude: vente.longitude ?? null,
    };
  }

  private acheteurClient(
    vente: Vente,
    region: string | null,
  ): AcheteurCarte {
    return {
      id: null,
      type: 'CLIENT',
      nom_complet: vente.nom_acheteur || null,
      raison_sociale: null,
      telephone: vente.telephone_acheteur || null,
      contact: vente.telephone_acheteur || null,
      adresse: vente.adresse_village_fokontany || null,
      point_vente: null,
      identifiant: null,
      cin: null,
      organisation: null,
      region,
      latitude: vente.latitude ?? null,
      longitude: vente.longitude ?? null,
    };
  }

  private revendeurVendeur(vente: Vente): AcheteurCarte {
    const revendeur = vente.vendeurAgent;
    return {
      id: revendeur?.id ?? vente.vendeur_agent_id ?? null,
      type: 'REVENDEUR',
      nom_complet: revendeur
        ? `${revendeur.firstName} ${revendeur.lastName}`.trim()
        : null,
      raison_sociale: revendeur?.organization?.name ?? null,
      telephone: revendeur?.phoneNumber ?? revendeur?.telephone ?? null,
      contact: revendeur?.phoneNumber ?? revendeur?.telephone ?? null,
      adresse: revendeur?.address ?? null,
      point_vente: null,
      identifiant:
        revendeur?.username ?? revendeur?.id ?? vente.vendeur_agent_id ?? null,
      cin: null,
      organisation: revendeur?.organization?.name ?? null,
      region: null,
      latitude: null,
      longitude: null,
    };
  }

  private async chargerDistributions(
    entrepriseId: string | undefined,
    projetIds: string[] | undefined,
    role: string,
  ): Promise<Distribution[]> {
    const query = this.distributionRepository
      .createQueryBuilder('distribution')
      .leftJoinAndSelect('distribution.produit', 'produit')
      .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
      .leftJoinAndSelect('distribution.menage', 'menage');
    if (role === RoleName.MINISTERE) {
      if (!projetIds?.length) query.andWhere('1 = 0');
      else {
        query
          .andWhere('distribution.menage_id IS NOT NULL')
          .andWhere('menage.projet_id IN (:...projetIds)', { projetIds });
      }
    } else if (entrepriseId) {
      query.andWhere('lotProduit.id_entreprise_ref = :entrepriseId', {
        entrepriseId,
      });
    }
    return query.orderBy('distribution.date_distribution', 'DESC').getMany();
  }

  private async chargerMouvementsSav(
    entrepriseId: string | undefined,
    role: string,
    filtres: FiltresCartographie,
  ): Promise<MouvementCarte[]> {
    const [retours, rebuts, suivis] = await Promise.all([
      this.retourRepository
        .createQueryBuilder('mouvement')
        .leftJoinAndSelect('mouvement.produit', 'produit')
        .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
        .leftJoinAndSelect('mouvement.agent', 'agent')
        .leftJoinAndSelect('mouvement.entrepot', 'entrepot')
        .getMany(),
      this.rebutRepository
        .createQueryBuilder('mouvement')
        .leftJoinAndSelect('mouvement.produit', 'produit')
        .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
        .leftJoinAndSelect('mouvement.agent', 'agent')
        .leftJoinAndSelect('mouvement.entrepot', 'entrepot')
        .getMany(),
      this.suiviSavRepository
        .createQueryBuilder('mouvement')
        .leftJoinAndSelect('mouvement.produit', 'produit')
        .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
        .leftJoinAndSelect('mouvement.agent', 'agent')
        .getMany(),
    ]);

    const mapped: MouvementCarte[] = [];
    const menageIdsSav = suivis.map((record) => record.id_menage).filter(Boolean);
    const menagesSav = menageIdsSav.length
      ? await this.beneficiaireRepository
          .createQueryBuilder('menage')
          .where('menage.numero_serie IN (:...menageIds)', { menageIds: menageIdsSav })
          .orWhere('menage.id::text IN (:...menageIds)', { menageIds: menageIdsSav })
          .getMany()
      : [];
    const regionParMenage = new Map<string, string | null>();
    for (const menage of menagesSav) {
      const region = menage.region ?? menage.faritra ?? null;
      regionParMenage.set(menage.id, region);
      if (menage.numero_serie) regionParMenage.set(menage.numero_serie, region);
    }
    const records: Array<{
      type: string;
      record: Retour | Rebut | SuiviUsageSAV;
      date: Date;
    }> = [
      ...retours.map((record) => ({ type: 'SAV_RETOUR', record, date: record.date_retour })),
      ...rebuts.map((record) => ({ type: 'SAV_REBUT', record, date: record.date_rebut })),
      ...suivis.map((record) => ({ type: 'SAV_SUIVI', record, date: record.date_suivi })),
    ];
    for (const { type, record, date } of records) {
        const product = record.produit as Produit | undefined;
        const agent = record.agent;
        const region =
          ('region' in record ? record.region : null) ??
          ('entrepot' in record ? record.entrepot?.region : null) ??
          ('id_menage' in record
            ? regionParMenage.get(record.id_menage)
            : null) ??
          null;
        if (
          (role === RoleName.RESPONSABLE_ENTREPRISE ||
            (role === RoleName.SUPERADMIN && entrepriseId)) &&
          product?.lotProduit?.id_entreprise_ref !== entrepriseId
        ) continue;
        if (!this.regionCorrespond(region, filtres.region)) continue;
        if (!this.periodeCorrespond(date, filtres.periode)) continue;
        mapped.push({
          id: record.id,
          ...this.resoudrePosition(record.latitude, record.longitude, region, record.id),
          date_mouvement: date,
          type_mouvement: type,
          produit_id: record.produit_id,
          numero_serie: product?.numero_serie ?? null,
          agent: agent ? `${agent.firstName} ${agent.lastName}`.trim() : record.agent_id,
          region,
          menage_id: 'id_menage' in record ? record.id_menage : null,
          menage: 'nom_menage' in record ? record.nom_menage : null,
        });
    }
    return mapped;
  }

  /**
   * Suivis d'usage SAV des ménages bénéficiaires des projets du ministère.
   * Les suivis d'acheteurs (ventes revendeur) ne relèvent pas du ministère.
   */
  private async chargerSuivisMenagesMinistere(
    projetIds: string[],
    filtres: FiltresCartographie,
  ): Promise<MouvementCarte[]> {
    if (projetIds.length === 0) return [];
    const lignes: Array<{
      id: string;
      date_suivi: Date;
      latitude: number | null;
      longitude: number | null;
      produit_id: string | null;
      numero_serie: string | null;
      agent: string | null;
      menage_id: string;
      menage_nom: string | null;
      menage_numero_serie: string | null;
      region: string | null;
    }> = await this.suiviSavRepository.query(
      `SELECT s.id, s.date_suivi, s.latitude, s.longitude, s.produit_id,
              p.numero_serie,
              NULLIF(TRIM(CONCAT(a."firstName", ' ', a."lastName")), '') AS agent,
              m.id AS menage_id,
              COALESCE(m.anarana_sy_fanampiny_loham_pianakaviana, m.nom_chef_menage, m.nom) AS menage_nom,
              m.numero_serie AS menage_numero_serie,
              COALESCE(m.region, m.faritra) AS region
         FROM suivi_usage_sav s
         LEFT JOIN produits p ON p.id = s.produit_id
         LEFT JOIN users a ON a.id = s.agent_id
         JOIN LATERAL (
           SELECT b.* FROM beneficiaires b
            WHERE b.projet_id = ANY($1::uuid[])
              AND (b.id = s.menage_id
                   OR b.id::text = s.id_menage
                   OR b.numero_serie = s.id_menage)
            LIMIT 1
         ) m ON TRUE
        WHERE COALESCE(s.type_beneficiaire, 'MENAGE') = 'MENAGE'
        ORDER BY s.date_suivi DESC`,
      [projetIds],
    );
    const mouvements: MouvementCarte[] = [];
    for (const ligne of lignes) {
      if (!this.regionCorrespond(ligne.region, filtres.region)) continue;
      if (!this.periodeCorrespond(ligne.date_suivi, filtres.periode)) continue;
      mouvements.push({
        id: ligne.id,
        ...this.resoudrePosition(
          ligne.latitude === null ? null : Number(ligne.latitude),
          ligne.longitude === null ? null : Number(ligne.longitude),
          ligne.region,
          ligne.id,
        ),
        date_mouvement: ligne.date_suivi,
        type_mouvement: 'SAV_SUIVI',
        produit_id: ligne.produit_id,
        numero_serie: ligne.numero_serie,
        agent: ligne.agent,
        menage_id: ligne.menage_id,
        menage: ligne.menage_nom,
        menage_numero_serie: ligne.menage_numero_serie,
        region: ligne.region,
      });
    }
    return mouvements;
  }

  private agregerParRegion(
    menages: Beneficiaire[],
    mouvements: MouvementCarte[],
    ministereUniquement = false,
  ): DonneesCartographie['regions'] {
    const agregats = new Map<string, DonneesCartographie['regions'][number]>();
    const obtenir = (regionValue: string | null | undefined) => {
      const region = regionValue?.trim() || 'Non renseignée';
      let agregat = agregats.get(region);
      if (!agregat) {
        agregat = {
          region,
          menages_total: 0,
          menages_non_definis: 0,
          menages_vente: 0,
          menages_distribution: 0,
          ventes: 0,
          distributions: 0,
          revendeurs: 0,
          sav: 0,
          mouvements_total: 0,
          foyers_servis: 0,
          taux_couverture: 0,
        };
        agregats.set(region, agregat);
      }
      return agregat;
    };
    for (const menage of menages) {
      const agregat = obtenir(menage.region ?? menage.faritra);
      agregat.menages_total += 1;
      if (ministereUniquement) {
        agregat.menages_distribution += 1;
        agregat.foyers_servis += 1;
      } else {
        if (menage.canal === 'vente') agregat.menages_vente += 1;
        else if (menage.canal === 'distribution') agregat.menages_distribution += 1;
        else agregat.menages_non_definis += 1;
        if (menage.canal === 'vente' || menage.canal === 'distribution') {
          agregat.foyers_servis += 1;
        }
      }
    }
    for (const mouvement of mouvements) {
      if (
        ministereUniquement &&
        mouvement.type_mouvement !== 'DISTRIBUTION' &&
        mouvement.type_mouvement !== 'SAV_SUIVI'
      ) {
        continue;
      }
      const agregat = obtenir(mouvement.region);
      agregat.mouvements_total += 1;
      if (mouvement.type_mouvement === 'DISTRIBUTION') {
        agregat.distributions += 1;
      } else if (!ministereUniquement && mouvement.type_mouvement === 'REVENDEUR') {
        agregat.revendeurs += 1;
      } else if (mouvement.type_mouvement.startsWith('SAV_')) {
        agregat.sav += 1;
      } else if (!ministereUniquement) {
        agregat.ventes += 1;
      }
    }
    return Array.from(agregats.values())
      .map((agregat) => ({
        ...agregat,
        taux_couverture:
          agregat.menages_total > 0
            ? Number(((agregat.foyers_servis / agregat.menages_total) * 100).toFixed(2))
            : 0,
      }))
      .sort((a, b) => a.region.localeCompare(b.region, 'fr-FR'));
  }

  private resoudrePosition(
    latitude: number | null | undefined,
    longitude: number | null | undefined,
    region: string | null | undefined,
    id: string,
  ): PointPosition {
    if (
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude)
    ) {
      return {
        latitude,
        longitude,
        precision_position: 'GPS_MOBILE',
      };
    }
    const positionRegion = resoudreCoordonneesRegion(region, id);
    return positionRegion
      ? { ...positionRegion, precision_position: 'REGION' }
      : { latitude: null, longitude: null, precision_position: 'INCONNUE' };
  }

  private regionVente(vente: Vente): string | null {
    return vente.region?.trim() || vente.menage?.faritra?.trim() || vente.menage?.region?.trim() || null;
  }

  private regionCorrespond(
    region: string | null | undefined,
    filtre: string | undefined,
  ): boolean {
    if (!filtre?.trim()) return true;
    const regionNormalisee = trouverRegionMadagascar(region)?.nom;
    const filtreNormalise = trouverRegionMadagascar(filtre)?.nom;
    if (regionNormalisee && filtreNormalise) {
      return regionNormalisee === filtreNormalise;
    }
    return (region ?? '').trim().localeCompare(filtre.trim(), 'fr-FR', {
      sensitivity: 'base',
    }) === 0;
  }

  private periodeCorrespond(
    dateValue: Date | string | null | undefined,
    periode: string | undefined,
  ): boolean {
    if (!periode?.trim() || periode.trim().toUpperCase() === 'ALL') return true;
    if (!dateValue) return false;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return false;
    const filtre = periode.trim();
    if (/^\d{4}-\d{2}$/.test(filtre)) {
      return date.toISOString().startsWith(filtre);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(filtre)) {
      return date.toISOString().startsWith(filtre);
    }
    const dateFiltre = new Date(filtre);
    if (Number.isNaN(dateFiltre.getTime())) {
      throw new BadRequestException('La période doit être au format AAAA-MM ou une date ISO.');
    }
    return date >= dateFiltre;
  }

  private normaliserTypeMouvement(value: string | undefined): TypeMouvement {
    // Le superadmin et le responsable entreprise disposent des mêmes types de
    // mouvements ; seul le périmètre (entreprise) des données diffère.
    const type = ((value ?? '').trim().toUpperCase() || 'TOUS') as TypeMouvement;
    if (TYPES_MOUVEMENT_COMPLETS.includes(type)) {
      return type;
    }
    throw new BadRequestException(
      'Le filtre cartographique est invalide.',
    );
  }

  private normaliserStatutMenage(value?: string): StatutMenage {
    const statut = (value ?? 'TOUS')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-\s]/g, '_')
      .toUpperCase();
    if (['TOUS', 'TOUT', ''].includes(statut)) return 'TOUS';
    if ([
      'MENAGE_ENREGISTRE',
      'ENREGISTREE_APRES_DISTRIBUTION',
      'ENREGISTRE_APRES_DISTRIBUTION',
      'ENREGISTREE',
    ].includes(statut)) {
      return 'MENAGE_ENREGISTRE';
    }
    if (['DISTRIBUTION_EFFECTUEE', 'DISTRIBUE'].includes(statut)) {
      return 'DISTRIBUTION_EFFECTUEE';
    }
    throw new BadRequestException(
      'Le statutMenage doit être TOUS, MENAGE_ENREGISTRE ou DISTRIBUTION_EFFECTUEE.',
    );
  }

  private statutMenage(menage: Beneficiaire): StatutMenage {
    return menage.distribution_id || menage.distribution
      ? 'DISTRIBUTION_EFFECTUEE'
      : 'MENAGE_ENREGISTRE';
  }

  private roleDe(user: User): string {
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    return role?.toUpperCase() ?? '';
  }
}
