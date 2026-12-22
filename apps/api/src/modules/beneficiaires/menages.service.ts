import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import * as ExcelJS from 'exceljs';
import { normaliserSymboleSexe } from '../../common/utils/normaliser-sexe';
import { normaliserTelephoneMadagascar } from '../../common/utils/telephone-madagascar';
import { AuditAction } from '../../common/enums';
import { AuditService } from '../audit/audit.service';
import { UpdateMenageDto } from './dto/update-menage.dto';
import { MenagesAnomaliesService } from './menages-anomalies.service';
import { FilterMenagesDto } from './dto/filter-menages.dto';
import {
  CanalMenage,
  Beneficiaire,
  StatutVenteMenage,
} from './entities/beneficiaire.entity';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import {
  SQL_JOURNAL_MOUVEMENTS,
  conditionPerimetreJournal,
} from '../historique/historique.sql';

/** Suivi d'usage SAV d'un ménage, tel qu'affiché à l'entreprise / au ministère. */
export interface SuiviUsageMenage {
  id: string;
  date_suivi: Date;
  categorie_suivi: 'utilisation' | 'incident';
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  sensibilisation_realisee: boolean;
  numero_serie: string | null;
  agent_nom: string | null;
}

type PerimetreSuivi = {
  type: 'ENTREPRISE' | 'INSTITUTION';
  organisationId: string;
};

export interface CompteursSuiviMenages {
  menages_suivis: number;
  jamais_suivis: number;
  incidents: number;
  satisfaction_moyenne: number | null;
}

export interface MenagesFiltrageReponse {
  items: Array<Beneficiaire & { suivis?: SuiviUsageMenage[] }>;
  /** Entreprise / ministère : indicateurs de suivi d'usage sur tout le périmètre filtré. */
  compteurs_suivi?: CompteursSuiviMenages;
  total: number;
  page: number;
  limit: number;
  compteurs: {
    total: number;
    vente: number;
    distribution: number;
    non_defini: number;
  };
}

@Injectable()
export class MenagesService {
  constructor(
    @InjectRepository(Beneficiaire)
    private readonly menageRepository: Repository<Beneficiaire>,
    private readonly anomaliesService: MenagesAnomaliesService,
    private readonly auditService: AuditService,
  ) {}

  private async trouver(id: string): Promise<Beneficiaire> {
    const menage = await this.menageRepository.findOne({ where: { id } });
    if (!menage) throw new NotFoundException('Ménage introuvable.');
    return menage;
  }

  /**
   * Modification d'un ménage par le superadmin. Chaque colonne du tableau est
   * écrite à la fois dans sa colonne malagasy (fichier Excel) et dans sa
   * colonne française de compatibilité, pour que toutes les vues (web,
   * mobile, rapports) lisent la même valeur. Le téléphone est mis au format
   * malgache ; les anomalies du ménage sont recalculées aussitôt.
   */
  async modifier(id: string, dto: UpdateMenageDto, utilisateurId: string) {
    const menage = await this.trouver(id);
    const avant = { ...menage };
    const a = (champ: keyof UpdateMenageDto) => dto[champ] !== undefined;

    if (a('numero_ordre')) menage.numero_ordre = dto.numero_ordre ?? null;
    if (a('anarana_sy_fanampiny_loham_pianakaviana')) {
      const nom = dto.anarana_sy_fanampiny_loham_pianakaviana ?? null;
      menage.anarana_sy_fanampiny_loham_pianakaviana = nom;
      menage.nom_chef_menage = nom ?? '';
      menage.nom = nom;
    }
    if (a('lahy_vavy')) {
      if (dto.lahy_vavy) {
        const symbole = normaliserSymboleSexe(dto.lahy_vavy);
        if (symbole !== '♀' && symbole !== '♂') {
          throw new BadRequestException(
            'Sexe non reconnu : saisissez L (Lahy / homme) ou V (Vavy / femme).',
          );
        }
        menage.lahy_vavy = symbole;
        menage.sexe = symbole;
      } else {
        menage.lahy_vavy = null;
        menage.sexe = null;
      }
    }
    if (a('faritra')) {
      menage.faritra = dto.faritra ?? null;
      menage.region = dto.faritra ?? null;
    }
    if (a('distrika')) {
      menage.distrika = dto.distrika ?? null;
      menage.district = dto.distrika ?? null;
    }
    if (a('kaominina')) {
      menage.kaominina = dto.kaominina ?? null;
      menage.commune = dto.kaominina ?? null;
    }
    if (a('fokontany')) {
      menage.fokontany = dto.fokontany ?? null;
      menage.village = dto.fokontany ?? null;
    }
    if (a('asa_fanao')) {
      menage.asa_fanao = dto.asa_fanao ?? null;
      menage.situation_professionnelle = dto.asa_fanao ?? null;
    }
    if (a('type_foyer')) menage.type_foyer = dto.type_foyer ?? null;
    if (a('laharan_ny_karapanondro')) {
      menage.laharan_ny_karapanondro = dto.laharan_ny_karapanondro ?? null;
      menage.cin = dto.laharan_ny_karapanondro ?? null;
    }
    if (a('laharana_telefaonina')) {
      const telephone = normaliserTelephoneMadagascar(dto.laharana_telefaonina);
      if (!telephone.vide && !telephone.valide) {
        throw new BadRequestException(
          `Numéro de téléphone « ${telephone.valeur} » invalide : format attendu 03X XX XXX XX (ou fixe 020 XX XXX XX).`,
        );
      }
      menage.laharana_telefaonina = telephone.valeur;
      menage.telephone = telephone.valeur;
    }
    if (a('adiresy_mazava')) {
      menage.adiresy_mazava = dto.adiresy_mazava ?? null;
      menage.adresse = dto.adiresy_mazava ?? null;
    }
    if (a('isan_ny_ao_an_trano')) {
      menage.isan_ny_ao_an_trano = dto.isan_ny_ao_an_trano ?? null;
      menage.nombre_personnes = dto.isan_ny_ao_an_trano ?? null;
    }
    if (a('lehibe')) {
      menage.lehibe = dto.lehibe ?? null;
      menage.nombre_adultes = dto.lehibe ?? null;
    }
    if (a('ankizy')) {
      menage.ankizy = dto.ankizy ?? null;
      menage.nombre_enfants = dto.ankizy ?? null;
    }
    if (a('sonia')) menage.sonia = dto.sonia ?? null;

    const enregistre = await this.menageRepository.save(menage);
    await this.anomaliesService.synchroniser([id]);

    const modifications: Record<string, { avant: unknown; apres: unknown }> = {};
    for (const champ of Object.keys(dto) as Array<keyof UpdateMenageDto>) {
      const ancien = avant[champ as keyof Beneficiaire];
      const nouveau = enregistre[champ as keyof Beneficiaire];
      if (ancien !== nouveau) modifications[champ] = { avant: ancien, apres: nouveau };
    }
    await this.auditService.log({
      userId: utilisateurId,
      action: AuditAction.USER_UPDATE,
      entity: 'Menage',
      entityId: id,
      details: { section: 'MENAGES', operation: 'MODIFICATION', modifications },
    });
    return enregistre;
  }

  /**
   * Suppression d'un ménage par le superadmin. Refusée si le ménage a déjà
   * un historique (distribution, vente, suivi d'usage, garantie, remplacement)
   * pour ne pas casser la traçabilité.
   */
  async supprimer(id: string, utilisateurId: string) {
    const menage = await this.trouver(id);
    const liens: Array<{ libelle: string; n: string }> =
      await this.menageRepository.query(
        `SELECT 'distribution(s)' AS libelle, COUNT(*) AS n FROM distributions WHERE menage_id = $1
         UNION ALL SELECT 'vente(s)', COUNT(*) FROM ventes WHERE menage_id = $1
         UNION ALL SELECT 'suivi(s) d''usage', COUNT(*) FROM suivi_usage_sav WHERE menage_id = $1
         UNION ALL SELECT 'garantie(s)', COUNT(*) FROM garanties WHERE beneficiaire_id = $1
         UNION ALL SELECT 'remplacement(s)', COUNT(*) FROM remplacements WHERE menage_id = $1`,
        [id],
      );
    const utilises = liens.filter((l) => Number(l.n) > 0);
    if (utilises.length > 0 || menage.produit_id || menage.distribution_id) {
      const detail = utilises.map((l) => `${l.n} ${l.libelle}`);
      if (menage.produit_id) detail.push('un produit attribué');
      throw new ConflictException(
        `Suppression impossible : ce ménage a déjà un historique (${detail.join(', ') || 'distribution rattachée'}). Corrigez plutôt ses données avec « Modifier ».`,
      );
    }

    await this.menageRepository.delete({ id });
    await this.anomaliesService.synchroniser([id]);
    await this.auditService.log({
      userId: utilisateurId,
      action: AuditAction.USER_UPDATE,
      entity: 'Menage',
      entityId: id,
      details: {
        section: 'MENAGES',
        operation: 'SUPPRESSION',
        numero_serie: menage.numero_serie,
        nom:
          menage.anarana_sy_fanampiny_loham_pianakaviana ??
          menage.nom_chef_menage,
      },
    });
    return { id };
  }

  /**
   * Export Excel des ménages visibles par l'utilisateur (mêmes filtres et
   * même périmètre que la liste), toutes pages confondues.
   */
  async exporterExcel(
    user: User,
    filtres: FilterMenagesDto = {},
  ): Promise<Buffer> {
    const TAILLE_PAGE = 2000;
    const menages: Beneficiaire[] = [];
    for (let page = 1; ; page += 1) {
      const resultat = await this.lister(user, {
        ...filtres,
        page,
        limit: TAILLE_PAGE,
      });
      menages.push(...resultat.items);
      if (
        resultat.items.length < TAILLE_PAGE ||
        menages.length >= resultat.total
      ) {
        break;
      }
    }

    // N° de série du (des) foyer(s) attribué(s) : produit actuel du ménage,
    // sinon produits des distributions qui lui sont rattachées.
    const seriesFoyers = new Map<string, string>();
    const ids = menages.map((m) => m.id);
    if (ids.length > 0) {
      const lignes: Array<{ menage_id: string; series: string }> =
        await this.menageRepository.query(
          `SELECT b.id AS menage_id,
                  COALESCE(
                    pa.numero_serie,
                    (SELECT string_agg(DISTINCT p.numero_serie, ', ')
                       FROM distributions d
                       JOIN produits p ON p.id = d.produit_id
                      WHERE d.menage_id = b.id)
                  ) AS series
             FROM beneficiaires b
             LEFT JOIN produits pa ON pa.id = b.produit_id
            WHERE b.id = ANY($1::uuid[])`,
          [ids],
        );
      for (const ligne of lignes) {
        if (ligne.series) seriesFoyers.set(ligne.menage_id, ligne.series);
      }
    }

    const texte = (...valeurs: Array<string | null | undefined>) =>
      valeurs.map((v) => v?.trim()).find(Boolean) ?? '';
    const nombre = (...valeurs: Array<number | null | undefined>) =>
      valeurs.find((v) => v !== null && v !== undefined) ?? '';
    const sexe = (symbole?: string | null) =>
      symbole === '♀' ? 'Femme (V)' : symbole === '♂' ? 'Homme (L)' : '';
    const canal: Record<string, string> = {
      [CanalMenage.VENTE]: 'Vente',
      [CanalMenage.DISTRIBUTION]: 'Distribution',
      [CanalMenage.NON_DEFINI]: 'Non défini',
    };

    const classeur = new ExcelJS.Workbook();
    const feuille = classeur.addWorksheet('Ménages');
    feuille.columns = [
      { header: 'N°', key: 'numero_ordre', width: 8 },
      { header: 'N° de série du ménage', key: 'numero_serie', width: 16 },
      { header: 'N° de série du foyer', key: 'serie_foyer', width: 18 },
      { header: 'Nom et prénoms du chef de ménage', key: 'nom', width: 32 },
      { header: 'Sexe', key: 'sexe', width: 12 },
      { header: 'Région (Faritra)', key: 'faritra', width: 18 },
      { header: 'District (Distrika)', key: 'distrika', width: 18 },
      { header: 'Commune (Kaominina)', key: 'kaominina', width: 18 },
      { header: 'Fokontany', key: 'fokontany', width: 18 },
      { header: 'Profession (Asa fanao)', key: 'asa_fanao', width: 20 },
      { header: 'Type de foyer', key: 'type_foyer', width: 20 },
      { header: 'CIN', key: 'cin', width: 16 },
      { header: 'Téléphone', key: 'telephone', width: 16 },
      { header: 'Adresse détaillée', key: 'adresse', width: 28 },
      { header: 'Personnes', key: 'personnes', width: 11 },
      { header: 'Adultes (Lehibe)', key: 'adultes', width: 11 },
      { header: 'Enfants (Ankizy)', key: 'enfants', width: 11 },
      { header: 'Sonia', key: 'sonia', width: 24 },
      { header: 'Canal', key: 'canal', width: 14 },
      { header: 'Projet', key: 'projet', width: 26 },
    ];
    feuille.getRow(1).font = { bold: true };
    feuille.views = [{ state: 'frozen', ySplit: 1 }];

    for (const m of menages) {
      feuille.addRow({
        numero_ordre: texte(m.numero_ordre),
        numero_serie: texte(m.numero_serie),
        serie_foyer: seriesFoyers.get(m.id) ?? '',
        nom: texte(
          m.anarana_sy_fanampiny_loham_pianakaviana,
          m.nom_chef_menage,
          m.nom,
        ),
        sexe: sexe(normaliserSymboleSexe(m.lahy_vavy ?? m.sexe)),
        faritra: texte(m.faritra, m.region),
        distrika: texte(m.distrika, m.district),
        kaominina: texte(m.kaominina, m.commune),
        fokontany: texte(m.fokontany, m.village),
        asa_fanao: texte(m.asa_fanao, m.situation_professionnelle),
        type_foyer: texte(m.type_foyer),
        cin: texte(m.laharan_ny_karapanondro, m.cin),
        telephone: texte(m.laharana_telefaonina, m.telephone),
        adresse: texte(m.adiresy_mazava, m.adresse),
        personnes: nombre(m.isan_ny_ao_an_trano, m.nombre_personnes),
        adultes: nombre(m.lehibe, m.nombre_adultes),
        enfants: nombre(m.ankizy, m.nombre_enfants),
        sonia: texte(m.sonia),
        canal: canal[m.canal] ?? texte(m.canal),
        projet: texte(m.projet?.titre),
      });
    }

    return Buffer.from(await classeur.xlsx.writeBuffer());
  }

  async lister(
    user: User,
    filtres: FilterMenagesDto = {},
  ): Promise<MenagesFiltrageReponse> {
    const page = filtres.page ?? 1;
    const limit = filtres.limit ?? 500;

    const qb = this.menageRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.distribution', 'distribution')
      .leftJoinAndSelect('m.projet', 'projet')
      .leftJoinAndSelect('projet.ministere', 'ministere')
      .leftJoinAndSelect('projet.bailleur', 'bailleur')
      .orderBy('m.date_creation', 'DESC');

    this.appliquerFiltres(qb, filtres);
    this.appliquerDisponibilite(qb, filtres);
    this.appliquerPerimetreEntreprise(qb, user);

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    for (const item of items) {
      const sexeNormalise = normaliserSymboleSexe(item.sexe ?? item.lahy_vavy);
      if (sexeNormalise) {
        item.sexe = sexeNormalise;
        item.lahy_vavy = sexeNormalise;
      }
    }

    const compteursBruts = await this.calculerCompteurs(filtres, user);

    // Entreprise / ministère : suivis d'usage SAV de ces ménages.
    const perimetreSuivi = this.perimetreSuivi(user);
    let compteursSuivi: CompteursSuiviMenages | undefined;
    if (perimetreSuivi) {
      await this.attacherSuivis(items, perimetreSuivi);
      compteursSuivi = await this.calculerCompteursSuivi(
        filtres,
        user,
        perimetreSuivi,
      );
    }

    return {
      items,
      ...(compteursSuivi ? { compteurs_suivi: compteursSuivi } : {}),
      total,
      page,
      limit,
      compteurs: compteursBruts,
    };
  }

  private appliquerFiltres(
    qb: SelectQueryBuilder<Beneficiaire>,
    filtres: FilterMenagesDto,
  ): void {
    if (filtres.lot?.trim()) {
      qb.andWhere('m.lot_import_id = :lot', { lot: filtres.lot.trim() });
    }

    if (filtres.region?.trim()) {
      const region = filtres.region.trim();
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(TRIM(COALESCE(m.faritra, \'\'))) = LOWER(TRIM(:region))', {
              region,
            })
            .orWhere('LOWER(TRIM(COALESCE(m.region, \'\'))) = LOWER(TRIM(:region))', {
              region,
            });
        }),
      );
    }

    if (filtres.canal) {
      qb.andWhere('m.canal = :canal', { canal: filtres.canal });
    }

    if (filtres.search?.trim()) {
      const q = `%${filtres.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('m.nom_chef_menage ILIKE :q', { q })
            .orWhere('m.anarana_sy_fanampiny_loham_pianakaviana ILIKE :q', { q })
            .orWhere('m.numero_serie ILIKE :q', { q })
            .orWhere('m.cin ILIKE :q', { q })
            .orWhere('m.laharan_ny_karapanondro ILIKE :q', { q })
            .orWhere('m.telephone ILIKE :q', { q })
            .orWhere('m.laharana_telefaonina ILIKE :q', { q })
            .orWhere('m.commune ILIKE :q', { q })
            .orWhere('m.kaominina ILIKE :q', { q })
            .orWhere('m.fokontany ILIKE :q', { q })
            .orWhere('m.village ILIKE :q', { q })
            .orWhere('m.region ILIKE :q', { q })
            .orWhere('m.faritra ILIKE :q', { q });
        }),
      );
    }
  }

  private appliquerDisponibilite(
    qb: SelectQueryBuilder<Beneficiaire>,
    filtres: FilterMenagesDto,
  ): void {
    if (!filtres.disponibleUniquement) return;

    qb.andWhere('m.canal = :canalDisponible', {
      canalDisponible: CanalMenage.NON_DEFINI,
    })
      .andWhere('m.distribution_id IS NULL')
      .andWhere('m.statut_vente = :statutVenteDisponible', {
        statutVenteDisponible: StatutVenteMenage.NON_VALIDEE,
      });
  }

  /**
   * Périmètre des ménages selon le compte, dérivé de l'historique des
   * mouvements (anciens comme récents) :
   *  - entreprise : ménage concerné par un mouvement d'un produit de ses lots
   *    (vente, distribution, suivi SAV, garantie…) ou détenteur d'un tel produit ;
   *  - ministère / bailleur : ménage d'un de ses projets, ou concerné par un
   *    mouvement rattaché à un de ses projets.
   */
  private appliquerPerimetreEntreprise(
    qb: SelectQueryBuilder<Beneficiaire>,
    user: User,
  ): void {
    const role = (
      typeof user.role === 'string' ? user.role : user.role?.name ?? ''
    ).toUpperCase();
    const estEntreprise = role === RoleName.RESPONSABLE_ENTREPRISE;
    const estInstitution = role === RoleName.MINISTERE;
    if (!estEntreprise && !estInstitution) return;
    if (!user.organizationId) {
      throw new ForbiddenException(
        'Aucune organisation n’est associée à ce compte.',
      );
    }

    const menagesDuJournal = `m.id IN (SELECT j.menage_id FROM (${SQL_JOURNAL_MOUVEMENTS}) j WHERE j.menage_id IS NOT NULL AND ${conditionPerimetreJournal(
      estEntreprise ? 'ENTREPRISE' : 'INSTITUTION',
      ':organizationId',
    )})`;

    const rattachementDirect = estEntreprise
      ? 'EXISTS (SELECT 1 FROM "produits" prod_m INNER JOIN "lots_produit" lp_m ON lp_m.id = prod_m."lot_produit_id" WHERE prod_m.id = m."produit_id" AND lp_m."id_entreprise_ref" = :organizationId)'
      : 'EXISTS (SELECT 1 FROM "projets" pj_m WHERE pj_m.id = m."projet_id" AND (pj_m."ministere_id" = :organizationId OR pj_m."bailleur_id" = :organizationId))';

    qb.andWhere(`(${menagesDuJournal} OR ${rattachementDirect})`, {
      organizationId: user.organizationId,
    });
  }

  /**
   * Périmètre des suivis affichés avec les ménages :
   *  - entreprise : suivis des foyers de ses lots ;
   *  - ministère : tous les suivis des ménages de son périmètre (ménages de
   *    ses projets ou concernés par leurs mouvements, déjà filtrés).
   */
  private perimetreSuivi(user: User): PerimetreSuivi | null {
    const role = (
      typeof user.role === 'string' ? user.role : user.role?.name ?? ''
    ).toUpperCase();
    if (!user.organizationId) return null;
    if (role === RoleName.RESPONSABLE_ENTREPRISE) {
      return { type: 'ENTREPRISE', organisationId: user.organizationId };
    }
    if (role === RoleName.MINISTERE) {
      return { type: 'INSTITUTION', organisationId: user.organizationId };
    }
    return null;
  }

  /**
   * Source des suivis ($1 = organisation). Pour une entreprise, seuls les
   * foyers de ses lots ; pour un ministère, $1 n'est pas filtrant (ménages
   * déjà limités à son périmètre) mais reste référencé pour garder la même
   * numérotation des paramètres.
   */
  private static sqlSuivis(perimetre: PerimetreSuivi): string {
    const lot =
      perimetre.type === 'ENTREPRISE'
        ? 'JOIN lots_produit lp ON lp.id = p.lot_produit_id AND lp.id_entreprise_ref = $1'
        : 'CROSS JOIN (SELECT $1::uuid AS organisation) org';
    return `
    FROM suivi_usage_sav s
    JOIN produits p ON p.id = s.produit_id
    ${lot}
    LEFT JOIN users a ON a.id = s.agent_id`;
  }

  private async attacherSuivis(
    items: Array<Beneficiaire & { suivis?: SuiviUsageMenage[] }>,
    perimetre: PerimetreSuivi,
  ): Promise<void> {
    for (const item of items) item.suivis = [];
    if (items.length === 0) return;
    const lignes: Array<SuiviUsageMenage & { menage_id: string }> =
      await this.menageRepository.query(
        `SELECT s.id, s.menage_id, s.date_suivi,
                s.categorie_suivi::text AS categorie_suivi,
                s.detail_utilisation::text AS detail_utilisation,
                s.detail_incident::text AS detail_incident,
                s.satisfaction_etoiles, s.sensibilisation_realisee,
                p.numero_serie,
                NULLIF(TRIM(CONCAT_WS(' ', a."firstName", a."lastName")), '') AS agent_nom
           ${MenagesService.sqlSuivis(perimetre)}
          WHERE s.menage_id = ANY($2::uuid[])
          ORDER BY s.date_suivi DESC`,
        [perimetre.organisationId, items.map((item) => item.id)],
      );
    const parMenage = new Map(items.map((item) => [item.id, item]));
    for (const { menage_id, ...suivi } of lignes) {
      parMenage.get(menage_id)?.suivis?.push({
        ...suivi,
        satisfaction_etoiles: Number(suivi.satisfaction_etoiles),
      });
    }
  }

  private async calculerCompteursSuivi(
    filtres: FilterMenagesDto,
    user: User,
    perimetre: PerimetreSuivi,
  ): Promise<CompteursSuiviMenages> {
    // Mêmes ménages que la liste (filtres + périmètre), sans pagination.
    const idsQb = this.menageRepository.createQueryBuilder('m').select('m.id');
    this.appliquerFiltres(idsQb, filtres);
    this.appliquerDisponibilite(idsQb, filtres);
    this.appliquerPerimetreEntreprise(idsQb, user);
    const [sousRequete, parametres] = idsQb.getQueryAndParameters();
    // Décale les paramètres de la sous-requête après $1 (organisation).
    const sousRequeteDecalee = sousRequete.replace(
      /\$(\d+)/g,
      (_: string, n: string) => `$${Number(n) + 1}`,
    );
    const lignes: Array<{
      total?: string;
      suivis?: string;
      incidents?: string;
      satisfaction?: string | null;
    }> = await this.menageRepository.query(
      `WITH perimetre AS (${sousRequeteDecalee}),
            suivis AS (
              SELECT s.menage_id, s.categorie_suivi::text AS categorie, s.satisfaction_etoiles
                ${MenagesService.sqlSuivis(perimetre)}
               WHERE s.menage_id IN (SELECT * FROM perimetre)
            )
       SELECT (SELECT COUNT(*) FROM perimetre) AS total,
              (SELECT COUNT(DISTINCT menage_id) FROM suivis) AS suivis,
              (SELECT COUNT(*) FROM suivis WHERE categorie = 'incident') AS incidents,
              (SELECT AVG(satisfaction_etoiles) FROM suivis) AS satisfaction`,
      [perimetre.organisationId, ...parametres],
    );
    const ligne = lignes[0] ?? {};
    const total = Number(ligne.total ?? 0);
    const suivis = Number(ligne.suivis ?? 0);
    return {
      menages_suivis: suivis,
      jamais_suivis: Math.max(0, total - suivis),
      incidents: Number(ligne.incidents ?? 0),
      satisfaction_moyenne:
        ligne.satisfaction === null || ligne.satisfaction === undefined
          ? null
          : Math.round(Number(ligne.satisfaction) * 10) / 10,
    };
  }

  private async calculerCompteurs(
    filtres: FilterMenagesDto,
    user: User,
  ) {
    const baseQb = this.menageRepository.createQueryBuilder('m');
    if (filtres.lot?.trim()) {
      baseQb.andWhere('m.lot_import_id = :lot', { lot: filtres.lot.trim() });
    }
    if (filtres.region?.trim()) {
      const region = filtres.region.trim();
      baseQb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(TRIM(COALESCE(m.faritra, \'\'))) = LOWER(TRIM(:region))', {
              region,
            })
            .orWhere('LOWER(TRIM(COALESCE(m.region, \'\'))) = LOWER(TRIM(:region))', {
              region,
            });
        }),
      );
    }
    this.appliquerDisponibilite(baseQb, filtres);
    this.appliquerPerimetreEntreprise(baseQb, user);

    const row = await baseQb
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE m.canal = 'vente')`, 'vente')
      .addSelect(`COUNT(*) FILTER (WHERE m.canal = 'distribution')`, 'distribution')
      .addSelect(`COUNT(*) FILTER (WHERE m.canal = 'non-définis')`, 'non_defini')
      .getRawOne<{
        total?: string;
        vente?: string;
        distribution?: string;
        non_defini?: string;
      }>();

    const total = Number(row?.total ?? 0);
    return {
      total,
      vente: Number(row?.vente ?? 0),
      distribution: Number(row?.distribution ?? 0),
      non_defini: Number(row?.non_defini ?? 0),
    };
  }
}
