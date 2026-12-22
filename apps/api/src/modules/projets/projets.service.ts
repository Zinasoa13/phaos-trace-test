import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, In, Repository } from 'typeorm';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationType, RoleName } from '../../common/enums';
import type { User } from '../identity/users/entities/user.entity';
import { TiersDolibarrService } from '../dolibarr/application/tiers-dolibarr.service';
import { CreateProjetDto, RegionQuotaDto } from './dto/create-projet.dto';
import { UpdateProjetDto } from './dto/update-projet.dto';
import {
  CompteAReboursProjet,
  Projet,
  StatutDelaiProjet,
} from './entities/projet.entity';
import { ProjetRegion } from './entities/projet-region.entity';
import {
  REGIONS_MADAGASCAR,
  RegionMadagascar,
} from './regions-madagascar';
import { definirGravite, prioriteGravite } from '../alertes/gravite-alerte';

const RELATIONS = {
  distribution: true,
  ministere: true,
  bailleur: true,
  regionsQuotas: true,
} as const;

interface ReferencesProjet {
  distribution: Distribution | null;
  ministere: Organization | null;
  bailleur: Organization | null;
}

@Injectable()
export class ProjetsService {
  private readonly logger = new Logger(ProjetsService.name);

  constructor(
    @InjectRepository(Projet)
    private readonly projetsRepository: Repository<Projet>,
    @InjectRepository(ProjetRegion)
    private readonly projetRegionsRepository: Repository<ProjetRegion>,
    @InjectRepository(Distribution)
    private readonly distributionsRepository: Repository<Distribution>,
    @InjectRepository(Organization)
    private readonly organizationsRepository: Repository<Organization>,
    private readonly tiersDolibarr: TiersDolibarrService,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  /** Référentiel des 24 régions de Madagascar avec leur chef-lieu. */
  listerRegions(): readonly RegionMadagascar[] {
    return REGIONS_MADAGASCAR;
  }

  /** Liste tous les ministères et bailleurs en base (nom + ID) pour les listes déroulantes. */
  async listerInstitutions() {
    const orgs = await this.organizationsRepository.find({
      where: { type: In([OrganizationType.MINISTERE, OrganizationType.BAILLEUR]) },
      order: { name: 'ASC' },
    });
    return orgs.map((org) => ({
      id: org.id,
      name: org.name,
      type: org.type,
      code: org.code,
      dolibarrTiersId: org.dolibarrTiersId ?? null,
    }));
  }

  calculerCompteARebours(
    projet: Projet,
    referenceDate: Date = new Date(),
  ): CompteAReboursProjet {
    if (projet.hors_fenetre_distribution) {
      return {
        statut_delai: StatutDelaiProjet.EN_RETARD,
        couleur: 'rouge',
        libelle: 'Enregistrée hors fenêtre prévue',
        jours_restants: 0,
        heures_restantes: 0,
        jours_retard: null,
        hors_fenetre: true,
      };
    }

    const quotas = projet.regionsQuotas ?? [];
    if (quotas.length > 0) {
      const tousQuotasAtteints = quotas.every(
        (r) => r.quota_atteint || r.foyers_distribues >= r.quota_foyers,
      );
      if (tousQuotasAtteints) {
        return {
          statut_delai: StatutDelaiProjet.A_TEMPS,
          couleur: 'vert',
          libelle: 'Objectifs de distribution atteints (100 %)',
          jours_restants: 0,
          heures_restantes: 0,
          jours_retard: 0,
          hors_fenetre: false,
        };
      }
    } else if (projet.distribution_id) {
      return {
        statut_delai: StatutDelaiProjet.A_TEMPS,
        couleur: 'vert',
        libelle: 'Distribution enregistrée dans les temps',
        jours_restants: 0,
        heures_restantes: 0,
        jours_retard: 0,
        hors_fenetre: false,
      };
    }

    return this.evaluerEcheance(projet, referenceDate);
  }

  evaluerStatutQuotaRegion(
    regionQuota: ProjetRegion,
    projet: Projet,
    referenceDate: Date = new Date(),
  ): CompteAReboursProjet {
    if (
      regionQuota.quota_atteint ||
      regionQuota.foyers_distribues >= regionQuota.quota_foyers
    ) {
      return {
        statut_delai: StatutDelaiProjet.A_TEMPS,
        couleur: 'vert',
        libelle: 'Quota atteint (100 %)',
        jours_restants: 0,
        heures_restantes: 0,
        jours_retard: 0,
        hors_fenetre: false,
      };
    }
    return this.evaluerEcheance(projet, referenceDate);
  }

  private evaluerEcheance(
    projet: Projet,
    referenceDate: Date = new Date(),
  ): CompteAReboursProjet {

    const fin = projet.date_fin_distribution || projet.date_distribution_prevue;
    if (!fin) {
      return {
        statut_delai: StatutDelaiProjet.A_TEMPS,
        couleur: 'vert',
        libelle: 'Aucune échéance définie',
        jours_restants: null,
        heures_restantes: null,
        jours_retard: null,
        hors_fenetre: false,
      };
    }

    const finDate = new Date(fin);
    const debutDate = projet.date_debut_distribution
      ? new Date(projet.date_debut_distribution)
      : null;
    const diffMs = finDate.getTime() - referenceDate.getTime();
    const MS_PAR_JOUR = 86_400_000;
    const MS_PAR_HEURE = 3_600_000;

    if (diffMs < 0) {
      const retardAbsMs = Math.abs(diffMs);
      const joursRetard = Math.max(1, Math.ceil(retardAbsMs / MS_PAR_JOUR));
      return {
        statut_delai: StatutDelaiProjet.EN_RETARD,
        couleur: 'rouge',
        libelle: `En retard de ${joursRetard} j`,
        jours_restants: 0,
        heures_restantes: 0,
        jours_retard: joursRetard,
        hors_fenetre: false,
      };
    }

    const dureeTotaleMs = debutDate
      ? Math.max(1, finDate.getTime() - debutDate.getTime())
      : null;
    const approche =
      diffMs <= 3 * MS_PAR_JOUR ||
      (dureeTotaleMs !== null && diffMs / dureeTotaleMs <= 0.2);

    const joursRestants = Math.floor(diffMs / MS_PAR_JOUR);
    const heuresRestantes = Math.floor((diffMs % MS_PAR_JOUR) / MS_PAR_HEURE);

    return {
      statut_delai: approche
        ? StatutDelaiProjet.APPROCHE_ECHEANCE
        : StatutDelaiProjet.A_TEMPS,
      couleur: approche ? 'orange' : 'vert',
      libelle: `${joursRestants}j ${heuresRestantes}h restants`,
      jours_restants: joursRestants,
      heures_restantes: heuresRestantes,
      jours_retard: 0,
      hors_fenetre: false,
    };
  }

  private enrichirCompteARebours(projet: Projet): Projet {
    const compte = this.calculerCompteARebours(projet);
    projet.statut_delai = compte.statut_delai;
    projet.compte_a_rebours = compte;
    const quotas = projet.regionsQuotas ?? [];
    projet.quota_total_foyers = quotas.reduce(
      (somme, r) => somme + Number(r.quota_foyers ?? 0),
      0,
    );
    projet.total_foyers_distribues = quotas.reduce(
      (somme, r) => somme + Number(r.foyers_distribues ?? 0),
      0,
    );
    return projet;
  }

  /**
   * Périmètre de lecture : un compte Ministère ne voit que les projets dont
   * son organisation est le ministère ou le bailleur. `undefined` = aucun
   * filtre (autres rôles) ; `null` = aucun projet visible.
   */
  private perimetreProjets(user?: User): FindOptionsWhere<Projet>[] | null | undefined {
    const role = typeof user?.role === 'string' ? user.role : user?.role?.name;
    if (String(role) !== RoleName.MINISTERE) return undefined;
    if (!user?.organizationId) return null;
    return [{ ministere_id: user.organizationId }, { bailleur_id: user.organizationId }];
  }

  async lister(user?: User): Promise<Projet[]> {
    const perimetre = this.perimetreProjets(user);
    if (perimetre === null) return [];
    const projets = await this.projetsRepository.find({
      where: perimetre,
      relations: RELATIONS,
      order: { date_creation: 'DESC' },
    });
    return projets.map((p) => this.enrichirCompteARebours(p));
  }

  /** Lecture d'un projet en respectant le périmètre de l'utilisateur (404 hors périmètre). */
  async trouverPourUtilisateur(id: string, user?: User): Promise<Projet> {
    const projet = await this.trouverParId(id);
    const perimetre = this.perimetreProjets(user);
    if (perimetre === undefined) return projet;
    const org = user?.organizationId;
    if (!org || (projet.ministere_id !== org && projet.bailleur_id !== org)) {
      throw new NotFoundException(`Projet ${id} introuvable.`);
    }
    return projet;
  }

  async obtenirAlertesDistribution(user?: User) {
    const perimetre = this.perimetreProjets(user);
    if (perimetre === null) return [];
    const projets = await this.projetsRepository.find({
      where: perimetre,
      relations: RELATIONS,
      order: { date_creation: 'DESC' },
    });
    const alertes = projets.flatMap((projet) =>
      (projet.regionsQuotas ?? []).flatMap((quota) => {
        const cible = Number(quota.quota_foyers ?? 0);
        const realise = Number(quota.foyers_distribues ?? 0);
        const ecart = Math.max(0, cible - realise);
        if (ecart === 0) return [];

        const echeance = this.evaluerStatutQuotaRegion(quota, projet);
        const result: Array<{ type: string; [key: string]: unknown }> = [{
          type: 'ECART_QUOTA_DISTRIBUTION',
          projet_id: projet.id,
          projet: projet.titre,
          region: quota.region,
          quota_cible: cible,
          foyers_distribues: realise,
          ecart_quota: ecart,
          ...definirGravite('ECART_QUOTA_DISTRIBUTION'),
        }];

        if (echeance.statut_delai === StatutDelaiProjet.EN_RETARD) {
          result.push({
            type: 'RETARD_PROJET_DISTRIBUTION',
            projet_id: projet.id,
            projet: projet.titre,
            region: quota.region,
            quota_cible: cible,
            foyers_distribues: realise,
            ecart_quota: ecart,
            jours_retard: echeance.jours_retard,
            ...definirGravite('RETARD_PROJET_DISTRIBUTION'),
          });
        } else if (echeance.statut_delai === StatutDelaiProjet.APPROCHE_ECHEANCE) {
          result.push({
            type: 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION',
            projet_id: projet.id,
            projet: projet.titre,
            region: quota.region,
            quota_cible: cible,
            foyers_distribues: realise,
            ecart_quota: ecart,
            jours_restants: echeance.jours_restants,
            ...definirGravite('APPROCHE_ECHEANCE_PROJET_DISTRIBUTION'),
          });
        }
        return result;
      }),
    ).sort(
      (a, b) =>
        prioriteGravite(String(b.niveau_gravite)) -
        prioriteGravite(String(a.niveau_gravite)),
    );

    return {
      alertes,
      kpis: {
        retard: alertes.filter((alerte) => alerte.type === 'RETARD_PROJET_DISTRIBUTION').length,
        approche_echeance: alertes.filter(
          (alerte) => alerte.type === 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION',
        ).length,
        ecart_quota: alertes.filter((alerte) => alerte.type === 'ECART_QUOTA_DISTRIBUTION').length,
      },
    };
  }

  async trouverParId(id: string): Promise<Projet> {
    const projet = await this.projetsRepository.findOne({
      where: { id },
      relations: RELATIONS,
    });
    if (!projet) {
      throw new NotFoundException(`Projet ${id} introuvable.`);
    }
    return this.enrichirCompteARebours(projet);
  }

  async creer(dto: CreateProjetDto): Promise<Projet> {
    const references = await this.validerReferences(dto);
    const regionsQuotas = this.validerRegionsQuotas(dto.regions_quotas);
    const projet = this.projetsRepository.create();
    this.appliquerDto(projet, dto, references);

    const enregistre = await this.dataSource.transaction(async (manager) => {
      const savedProjet = await manager.getRepository(Projet).save(projet);
      if (regionsQuotas.length > 0) {
        const repoRegions = manager.getRepository(ProjetRegion);
        const lignes = regionsQuotas.map((rq) =>
          repoRegions.create({
            projet_id: savedProjet.id,
            region: rq.region,
            quota_foyers: rq.quota_foyers,
            foyers_distribues: 0,
            quota_atteint: false,
          }),
        );
        await repoRegions.save(lignes);
      }
      return savedProjet;
    });

    await this.synchroniserTiersDolibarr(enregistre);
    this.eventEmitter?.emit('projet.cree', { projet_id: enregistre.id });
    return this.trouverParId(enregistre.id);
  }

  async modifier(id: string, dto: UpdateProjetDto): Promise<Projet> {
    const projet = await this.trouverParId(id);

    // Un projet reste modifiable tant que son quota global n'est pas atteint.
    const regionsActuelles = await this.dataSource
      .getRepository(ProjetRegion)
      .find({ where: { projet_id: id } });
    const quotaTotal = regionsActuelles.reduce((s, r) => s + (r.quota_foyers ?? 0), 0);
    const distribues = regionsActuelles.reduce((s, r) => s + (r.foyers_distribues ?? 0), 0);
    if (quotaTotal > 0 && distribues >= quotaTotal) {
      throw new BadRequestException(
        `Le quota de ce projet est atteint (${distribues}/${quotaTotal} foyers distribués) : il ne peut plus être modifié.`,
      );
    }

    const references = await this.validerReferences(dto);
    const regionsQuotas =
      dto.regions_quotas !== undefined
        ? this.validerRegionsQuotas(dto.regions_quotas)
        : undefined;
    if (regionsQuotas !== undefined) {
      // Un quota ne peut pas descendre sous ce qui a déjà été distribué,
      // et une région déjà servie ne peut pas être retirée.
      const cibles = new Map(regionsQuotas.map((r) => [r.region, r.quota_foyers]));
      for (const region of regionsActuelles) {
        if (!region.foyers_distribues) continue;
        const nouveauQuota = cibles.get(region.region);
        if (nouveauQuota === undefined) {
          throw new BadRequestException(
            `La région "${region.region}" a déjà ${region.foyers_distribues} foyer(s) distribué(s) : elle ne peut pas être retirée du projet.`,
          );
        }
        if (nouveauQuota < region.foyers_distribues) {
          throw new BadRequestException(
            `Le quota de la région "${region.region}" ne peut pas être inférieur aux ${region.foyers_distribues} foyer(s) déjà distribué(s).`,
          );
        }
      }
    }
    this.appliquerDto(projet, dto, references);

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(Projet).save(projet);
      if (regionsQuotas !== undefined) {
        const repoRegions = manager.getRepository(ProjetRegion);
        const existantes = await repoRegions.find({ where: { projet_id: id } });
        const parRegion = new Map(existantes.map((r) => [r.region, r]));
        const cibles = new Set(regionsQuotas.map((r) => r.region));

        const aSupprimer = existantes.filter((r) => !cibles.has(r.region));
        if (aSupprimer.length > 0) {
          await repoRegions.remove(aSupprimer);
        }

        const aSauvegarder = regionsQuotas.map((rq) => {
          const existante = parRegion.get(rq.region);
          if (existante) {
            existante.quota_foyers = rq.quota_foyers;
            existante.quota_atteint =
              existante.foyers_distribues >= rq.quota_foyers;
            return existante;
          }
          return repoRegions.create({
            projet_id: id,
            region: rq.region,
            quota_foyers: rq.quota_foyers,
            foyers_distribues: 0,
            quota_atteint: false,
          });
        });
        if (aSauvegarder.length > 0) {
          await repoRegions.save(aSauvegarder);
        }
      }
    });

    await this.synchroniserTiersDolibarr(projet);
    return this.trouverParId(id);
  }

  private validerRegionsQuotas(
    regionsQuotas?: RegionQuotaDto[],
  ): RegionQuotaDto[] {
    if (!regionsQuotas) {
      return [];
    }
    if (regionsQuotas.length === 0) {
      throw new BadRequestException(
        'Le projet doit cibler au moins une région avec un quota.',
      );
    }
    const vus = new Set<string>();
    const resultat: RegionQuotaDto[] = [];
    for (const item of regionsQuotas) {
      const region = item.region?.trim();
      if (!region) {
        throw new BadRequestException('Le nom de la région est obligatoire.');
      }
      const cle = region.toLowerCase();
      if (vus.has(cle)) {
        throw new BadRequestException(
          `La région "${region}" est présente plusieurs fois dans les quotas.`,
        );
      }
      if (!Number.isInteger(item.quota_foyers) || item.quota_foyers <= 0) {
        throw new BadRequestException(
          `Le quota de foyers pour la région "${region}" doit être un entier strictement positif.`,
        );
      }
      vus.add(cle);
      resultat.push({ region, quota_foyers: item.quota_foyers });
    }
    return resultat;
  }

  async supprimer(id: string): Promise<void> {
    const projet = await this.trouverParId(id);
    await this.projetsRepository.remove(projet);
  }

  /** Colonne de rattachement d'un projet selon le type d'institution. */
  private champInstitution(
    type: OrganizationType,
  ): 'ministere_id' | 'bailleur_id' {
    return type === OrganizationType.MINISTERE ? 'ministere_id' : 'bailleur_id';
  }

  /** Colonne du nom d'institution dénormalisé selon le type. */
  private champNomInstitution(
    type: OrganizationType,
  ): 'nom_ministere' | 'nom_bailleur' {
    return type === OrganizationType.MINISTERE ? 'nom_ministere' : 'nom_bailleur';
  }

  /**
   * Liste les projets portés par un ministère ou un bailleur.
   * La relation est portée par `projets.ministere_id` / `projets.bailleur_id` :
   * un même compte institutionnel peut donc porter plusieurs projets.
   */
  async listerParOrganisation(
    organisationId: string,
    type: OrganizationType,
  ): Promise<Projet[]> {
    if (
      type !== OrganizationType.MINISTERE &&
      type !== OrganizationType.BAILLEUR
    ) {
      return [];
    }

    const where: FindOptionsWhere<Projet> = {};
    where[this.champInstitution(type)] = organisationId;

    return this.projetsRepository.find({
      where,
      order: { date_creation: 'DESC' },
    });
  }

  /** Union des régions couvertes par les projets d'un compte institutionnel. */
  async regionsParOrganisation(
    organisationId: string,
    type: OrganizationType,
  ): Promise<string[]> {
    const projets = await this.listerParOrganisation(organisationId, type);
    return [...new Set(projets.flatMap((projet) => projet.regions ?? []))].sort(
      (a, b) => a.localeCompare(b, 'fr'),
    );
  }

  /**
   * Vérifie que chaque identifiant de projet existe avant toute écriture.
   *
   * Utilisé par les flux Ministère/Bailleur pour éviter de créer un compte
   * (ou de modifier une organisation) avec un projet inexistant.
   */
  async verifierProjetsExistants(projetIds?: string[] | null): Promise<string[]> {
    const uniques = [
      ...new Set((projetIds ?? []).map((id) => id?.trim()).filter(Boolean)),
    ];
    if (uniques.length === 0) return uniques;

    const existants = await this.projetsRepository.find({
      where: { id: In(uniques) },
    });
    const trouves = new Set(existants.map((projet) => projet.id));
    const manquants = uniques.filter((id) => !trouves.has(id));
    if (manquants.length > 0) {
      throw new BadRequestException(
        `Projet(s) introuvable(s) : ${manquants.join(', ')}.`,
      );
    }
    return uniques;
  }

  /**
   * Remplace les projets rattachés à un ministère ou un bailleur.
   *
   * - `projetIds` devient la liste exacte des projets portés par l'institution ;
   * - les projets retirés sont détachés (ministère/bailleur remis à null) ;
   * - les projets sélectionnés sont rattachés à l'organisation et leur nom
   *   dénormalisé est mis à jour.
   */
  async lierProjetsAOrganisation(
    organisationId: string,
    type: OrganizationType,
    projetIds: string[],
    nomOrganisation: string,
  ): Promise<Projet[]> {
    if (
      type !== OrganizationType.MINISTERE &&
      type !== OrganizationType.BAILLEUR
    ) {
      throw new BadRequestException(
        'Seuls les comptes Ministère et Bailleur peuvent porter des projets.',
      );
    }

    const uniques = await this.verifierProjetsExistants(projetIds);

    const champ = this.champInstitution(type);
    const champNom = this.champNomInstitution(type);

    const critereDetachement: FindOptionsWhere<Projet> = {};
    critereDetachement[champ] = organisationId;
    await this.projetsRepository.update(critereDetachement, {
      [champ]: null,
      [champNom]: null,
    } as never);

    if (uniques.length > 0) {
      const miseAJour: Partial<Projet> = {};
      miseAJour[champ] = organisationId;
      miseAJour[champNom] = nomOrganisation?.trim() || null;
      await this.projetsRepository.update({ id: In(uniques) }, miseAJour as never);
    }

    return this.listerParOrganisation(organisationId, type);
  }

  private appliquerDto(
    projet: Projet,
    dto: CreateProjetDto | UpdateProjetDto,
    references: ReferencesProjet,
  ): void {
    if (dto.titre !== undefined) {
      projet.titre = dto.titre.trim();
    }
    if (dto.description !== undefined) {
      projet.description = dto.description?.trim() || null;
    }
    if (dto.regions_quotas !== undefined) {
      projet.regions = dto.regions_quotas.map((r) => r.region.trim());
    } else if (dto.regions !== undefined) {
      projet.regions = [...new Set(dto.regions)];
    }
    if (dto.ministere_id !== undefined) {
      projet.ministere_id = dto.ministere_id || null;
      if (dto.nom_ministere === undefined) {
        projet.nom_ministere = null;
      }
    }
    if (dto.nom_ministere !== undefined) {
      projet.nom_ministere = dto.nom_ministere?.trim() || null;
    }
    if (dto.bailleur_id !== undefined) {
      projet.bailleur_id = dto.bailleur_id || null;
      if (dto.nom_bailleur === undefined) {
        projet.nom_bailleur = null;
      }
    }
    if (dto.nom_bailleur !== undefined) {
      projet.nom_bailleur = dto.nom_bailleur?.trim() || null;
    }
    if ((dto as CreateProjetDto).bailleurMinistereId || (dto as CreateProjetDto).bailleur_ministere_id) {
      if (references.ministere) {
        projet.ministere_id = references.ministere.id;
        projet.nom_ministere = references.ministere.name;
        projet.bailleur_id = null;
        projet.nom_bailleur = null;
      } else if (references.bailleur) {
        projet.bailleur_id = references.bailleur.id;
        projet.nom_bailleur = references.bailleur.name;
        projet.ministere_id = null;
        projet.nom_ministere = null;
      }
    }
    // Le champ distribution_id est ignoré lors de la création simplifiée (conservé uniquement si fourni explicitement).
    if (dto.distribution_id !== undefined && dto.distribution_id) {
      projet.distribution_id = dto.distribution_id;
    }
    if (dto.date_distribution_prevue !== undefined) {
      projet.date_distribution_prevue = dto.date_distribution_prevue
        ? new Date(dto.date_distribution_prevue)
        : null;
    }
    if (dto.date_debut_distribution !== undefined) {
      projet.date_debut_distribution = dto.date_debut_distribution
        ? new Date(dto.date_debut_distribution)
        : null;
    }
    if (dto.date_fin_distribution !== undefined) {
      projet.date_fin_distribution = dto.date_fin_distribution
        ? new Date(dto.date_fin_distribution)
        : null;
    }

    if (
      projet.date_debut_distribution &&
      projet.date_fin_distribution &&
      projet.date_fin_distribution.getTime() <
        projet.date_debut_distribution.getTime()
    ) {
      throw new BadRequestException(
        'La date de fin de distribution doit être postérieure ou égale à la date de début.',
      );
    }

    const compte = this.calculerCompteARebours(projet);
    projet.statut_delai = compte.statut_delai;

    if (!projet.nom_ministere && references.ministere) {
      projet.nom_ministere = references.ministere.name;
    }
    if (!projet.nom_bailleur && references.bailleur) {
      projet.nom_bailleur = references.bailleur.name;
    }
  }

  private async validerReferences(
    dto: CreateProjetDto | UpdateProjetDto,
  ): Promise<ReferencesProjet> {
    const references: ReferencesProjet = {
      distribution: null,
      ministere: null,
      bailleur: null,
    };

    if (dto.distribution_id) {
      references.distribution = await this.distributionsRepository.findOne({
        where: { id: dto.distribution_id },
      });
      if (!references.distribution) {
        throw new BadRequestException(
          `La distribution ${dto.distribution_id} est introuvable.`,
        );
      }
    }

    const idInstitutionUnifie =
      (dto as CreateProjetDto).bailleurMinistereId ||
      (dto as CreateProjetDto).bailleur_ministere_id;

    if (idInstitutionUnifie) {
      const institution = await this.organizationsRepository.findOne({
        where: {
          id: idInstitutionUnifie,
          type: In([OrganizationType.MINISTERE, OrganizationType.BAILLEUR]),
        },
      });
      if (!institution) {
        throw new BadRequestException(
          `Le bailleur ou ministère ${idInstitutionUnifie} est introuvable.`,
        );
      }
      if (institution.type === OrganizationType.MINISTERE) {
        references.ministere = institution;
      } else {
        references.bailleur = institution;
      }
    }

    if (dto.ministere_id && !references.ministere) {
      references.ministere = await this.organizationsRepository.findOne({
        where: { id: dto.ministere_id, type: OrganizationType.MINISTERE },
      });
      if (!references.ministere) {
        throw new BadRequestException(
          `Le ministère ${dto.ministere_id} est introuvable.`,
        );
      }
    }

    if (dto.bailleur_id && !references.bailleur) {
      references.bailleur = await this.organizationsRepository.findOne({
        where: { id: dto.bailleur_id, type: OrganizationType.BAILLEUR },
      });
      if (!references.bailleur) {
        throw new BadRequestException(
          `Le bailleur ${dto.bailleur_id} est introuvable.`,
        );
      }
    }

    return references;
  }

  /**
   * Crée ou met à jour les tiers Dolibarr du ministère et du bailleur, puis
   * conserve la liaison avec le projet et sa distribution. Une indisponibilité
   * Dolibarr ne doit jamais empêcher l'enregistrement du projet.
   */
  private async synchroniserTiersDolibarr(projet: Projet): Promise<void> {
    const taches: Array<Promise<unknown>> = [];

    const synchroniserInstitution = async (
      typeTiers: 'ministere' | 'bailleur',
      orgId: string | null,
      nomFallback: string | null,
    ) => {
      const orgType =
        typeTiers === 'ministere'
          ? OrganizationType.MINISTERE
          : OrganizationType.BAILLEUR;
      const org = orgId
        ? await this.organizationsRepository.findOne({ where: { id: orgId } })
        : null;
      const nom = org?.name || nomFallback;
      if (!nom) return;

      const projetsLies = orgId
        ? await this.listerParOrganisation(orgId, orgType)
        : [projet];
      const projetIds = projetsLies.map((p) => p.id);
      const titres = projetsLies.map((p) => p.titre).filter(Boolean);
      const regions = [
        ...new Set(projetsLies.flatMap((p) => p.regions ?? [])),
      ].sort((a, b) => a.localeCompare(b, 'fr'));

      const tiers = await this.tiersDolibarr.recupererOuLierTiersProjet({
        typeTiers,
        nom,
        identifiantPhaos: orgId ?? undefined,
        identifiantDolibarr: org?.dolibarrTiersId ?? undefined,
        projetId: projet.id,
        projetIds,
        titreProjet: titres.join(', ') || projet.titre,
        regions,
        distributionId: projet.distribution_id ?? undefined,
      });

      if (org && tiers?.id && !org.dolibarrTiersId) {
        await this.organizationsRepository.update(org.id, {
          dolibarrTiersId: String(tiers.id),
        });
      }
    };

    if (projet.ministere_id || projet.nom_ministere) {
      taches.push(
        synchroniserInstitution(
          'ministere',
          projet.ministere_id,
          projet.nom_ministere,
        ),
      );
    }

    if (projet.bailleur_id || projet.nom_bailleur) {
      taches.push(
        synchroniserInstitution(
          'bailleur',
          projet.bailleur_id,
          projet.nom_bailleur,
        ),
      );
    }

    const resultats = await Promise.allSettled(taches);
    for (const resultat of resultats) {
      if (resultat.status === 'rejected') {
        const raison =
          resultat.reason instanceof Error
            ? resultat.reason.message
            : String(resultat.reason);
        this.logger.warn(
          `Liaison Dolibarr du projet ${projet.id} ignorée : ${raison}`,
        );
      }
    }
  }
}
