import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RoleName } from '../../common/enums';
import { Produit } from '../products/entities/produit.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { NotificationsService } from './notifications.service';

const JOUR_MS = 24 * 60 * 60 * 1000;
/** Fenêtre d'anticipation des garanties qui arrivent à échéance. */
const JOURS_AVANT_EXPIRATION_GARANTIE = 5;
/** Regroupe les mouvements de stock rapprochés en une seule vérification. */
const DELAI_REGROUPEMENT_MS = 2_000;
const SEUIL_STOCK_BAS_DEFAUT = 10;

const debutJour = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const cleJour = (date: Date) => {
  const j = debutJour(date);
  return `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
};
const formaterDate = (date: Date) =>
  date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

interface LigneStock {
  entreprise: string;
  en_stock: number;
}

interface LigneGarantie {
  cle: string | null;
  total: number;
}

/**
 * Surveille deux signaux à seuil :
 *  - stock bas / rupture par entreprise (produits `en_stock`). L'alerte part
 *    uniquement quand le stock BAISSE sous le seuil après un mouvement de
 *    sortie (vente, distribution, rebut, transfert) : une entrée (activation
 *    d'un QR code, retour SAV) ne déclenche jamais « Stock bas ». Le passage
 *    horaire ne fait que rappeler, une fois par jour, une rupture totale ;
 *  - garanties arrivant à échéance (J-5) ou expirées la veille, en résumé
 *    quotidien par entreprise, par institution et pour le Superadmin.
 *
 * Les clés de déduplication sont datées du jour : un même signal est rappelé
 * au plus une fois par jour tant qu'il persiste.
 */
@Injectable()
export class NotificationsStockGarantiesWatcher implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsStockGarantiesWatcher.name);
  private readonly entreprisesAVerifier = new Set<string>();
  /** Dernier niveau de stock connu par entreprise, pour détecter une baisse. */
  private readonly derniersNiveaux = new Map<string, number>();
  private minuterie: ReturnType<typeof setTimeout> | null = null;
  private garantiesEnCours = false;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly configService: ConfigService,
    @InjectRepository(Produit)
    private readonly produitsRepository: Repository<Produit>,
    @InjectRepository(Organization)
    private readonly organizationsRepository: Repository<Organization>,
  ) {}

  onModuleDestroy(): void {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  private get seuilStockBas(): number {
    const valeur = Number(this.configService.get<string>('NOTIF_SEUIL_STOCK_BAS'));
    return Number.isFinite(valeur) && valeur > 0 ? Math.floor(valeur) : SEUIL_STOCK_BAS_DEFAUT;
  }

  // ─── Stock bas ────────────────────────────────────────────────────────────

  @OnEvent('stock.mouvement')
  async onMouvementStock(payload: { produit_ids?: string[]; type?: string }): Promise<void> {
    try {
      // Une entrée en stock (activation, retour SAV) ne peut pas faire baisser le stock.
      if (payload?.type?.startsWith('entree_')) return;
      const ids = (payload?.produit_ids ?? []).filter(Boolean);
      if (ids.length === 0) return;
      // Entreprise propriétaire = organisation du lot du produit.
      const proprietaires: Array<{ id: string }> = await this.produitsRepository.query(
        `SELECT DISTINCT lp.id_entreprise_ref AS id
           FROM produits p
           JOIN lots_produit lp ON lp.id = p.lot_produit_id
          WHERE p.id = ANY($1::uuid[]) AND lp.id_entreprise_ref IS NOT NULL`,
        [ids],
      );
      for (const p of proprietaires) this.entreprisesAVerifier.add(p.id);
      if (this.entreprisesAVerifier.size > 0 && !this.minuterie) {
        this.minuterie = setTimeout(() => {
          this.minuterie = null;
          const organisationIds = [...this.entreprisesAVerifier];
          this.entreprisesAVerifier.clear();
          void this.verifierStock(organisationIds, new Date(), 'mouvement');
        }, DELAI_REGROUPEMENT_MS);
      }
    } catch (erreur) {
      this.logger.error(`Analyse du mouvement de stock impossible : ${String(erreur)}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async verifierStockGlobal(): Promise<void> {
    await this.verifierStock(undefined, new Date(), 'rappel');
  }

  /**
   * Vérifie le stock des entreprises données (ids d'organisation ; toutes si omis).
   *
   * - `mouvement` : après une sortie ; alerte si le stock a baissé (ou si le
   *   niveau précédent est inconnu) et se trouve sous le seuil ;
   * - `rappel` : passage horaire ; met à jour les niveaux connus et ne
   *   rappelle que les ruptures totales (une fois par jour).
   */
  async verifierStock(
    organisationIds?: string[],
    maintenant: Date = new Date(),
    motif: 'mouvement' | 'rappel' = 'mouvement',
  ): Promise<void> {
    try {
      const requete = this.produitsRepository
        .createQueryBuilder('p')
        .innerJoin('lots_produit', 'lp', 'lp.id = p.lot_produit_id')
        .select('lp.id_entreprise_ref', 'entreprise')
        .addSelect(`COUNT(*) FILTER (WHERE p.statut_stock = 'en_stock')::int`, 'en_stock')
        .where('lp.id_entreprise_ref IS NOT NULL')
        .groupBy('lp.id_entreprise_ref');
      if (organisationIds?.length) {
        requete.andWhere('lp.id_entreprise_ref IN (:...organisationIds)', { organisationIds });
      }
      const lignes = await requete.getRawMany<LigneStock>();
      if (lignes.length === 0) return;

      const seuil = this.seuilStockBas;
      const enAlerte = lignes.filter((l) => {
        const niveau = Number(l.en_stock);
        const precedent = this.derniersNiveaux.get(l.entreprise);
        this.derniersNiveaux.set(l.entreprise, niveau);
        if (niveau >= seuil) return false;
        if (motif === 'rappel') return niveau === 0;
        return precedent === undefined || niveau < precedent;
      });
      if (enAlerte.length === 0) return;

      const organisations = await this.organizationsRepository.find({
        select: { id: true, name: true },
        where: { id: In(enAlerte.map((l) => l.entreprise)) },
      });
      const noms = new Map(organisations.map((o) => [o.id, o.name]));
      const jour = cleJour(maintenant);

      for (const ligne of enAlerte) {
        const enStock = Number(ligne.en_stock);
        const rupture = enStock === 0;
        const nom = noms.get(ligne.entreprise) ?? ligne.entreprise;
        await this.notifications.emettre(
          { organisationIds: [ligne.entreprise], roles: [RoleName.SUPERADMIN] },
          {
            type: rupture ? 'RUPTURE_STOCK' : 'STOCK_BAS',
            niveau: rupture ? 'critique' : 'importante',
            titre: rupture ? 'Rupture de stock' : 'Stock bas',
            message: rupture
              ? `${nom} n'a plus aucun produit disponible en entrepôt.`
              : `${nom} : plus que ${pluriel(enStock, 'produit')} disponible${enStock > 1 ? 's' : ''} en entrepôt (seuil d'alerte : ${seuil}).`,
            liens: {
              [RoleName.SUPERADMIN]: '/admin/stock',
              [RoleName.RESPONSABLE_ENTREPRISE]: '/company/stock',
              defaut: '/company',
            },
            metadata: { entreprise: ligne.entreprise, en_stock: enStock, seuil },
            cleDedup: `stock:${ligne.entreprise}:${rupture ? 'rupture' : 'bas'}:${jour}`,
          },
        );
      }
    } catch (erreur) {
      this.logger.error(`Vérification du stock impossible : ${String(erreur)}`);
    }
  }

  // ─── Garanties ────────────────────────────────────────────────────────────

  @Cron(CronExpression.EVERY_HOUR)
  async verifierGaranties(maintenant: Date = new Date()): Promise<void> {
    if (this.garantiesEnCours) return;
    this.garantiesEnCours = true;
    try {
      const aujourdHui = debutJour(maintenant);
      const hier = new Date(aujourdHui.getTime() - JOUR_MS);
      const finFenetre = new Date(aujourdHui.getTime() + (JOURS_AVANT_EXPIRATION_GARANTIE + 1) * JOUR_MS);

      // Garanties qui expirent dans les prochains jours (à partir de maintenant).
      const aVenir = { debut: maintenant, fin: finFenetre, jour: cleJour(maintenant) };
      // Garanties expirées pendant la journée d'hier (journée complète, résumé unique).
      const expirees = { debut: hier, fin: aujourdHui, jour: cleJour(hier) };

      await this.notifierGarantiesEntreprises(aVenir, expirees);
      await this.notifierGarantiesInstitutions(aVenir, expirees);
      await this.notifierGarantiesSuperadmin(aVenir, expirees);
    } catch (erreur) {
      this.logger.error(`Vérification des garanties impossible : ${String(erreur)}`);
    } finally {
      this.garantiesEnCours = false;
    }
  }

  private compter(regroupement: 'entreprise' | 'institution' | 'global', debut: Date, fin: Date) {
    const select =
      regroupement === 'entreprise'
        ? `SELECT lp.id_entreprise_ref::text AS cle, COUNT(*)::int AS total
           FROM garanties g
           JOIN produits p ON p.id = g.produit_id
           JOIN lots_produit lp ON lp.id = p.lot_produit_id
           WHERE g.date_expiration > $1 AND g.date_expiration <= $2 AND lp.id_entreprise_ref IS NOT NULL
           GROUP BY lp.id_entreprise_ref`
        : regroupement === 'institution'
          ? `SELECT inst.id::text AS cle, COUNT(DISTINCT g.id)::int AS total
             FROM garanties g
             JOIN beneficiaires b ON b.id = g.beneficiaire_id
             JOIN projets pr ON pr.id = b.projet_id
             CROSS JOIN LATERAL (VALUES (pr.ministere_id), (pr.bailleur_id)) AS inst(id)
             WHERE g.date_expiration > $1 AND g.date_expiration <= $2 AND inst.id IS NOT NULL
             GROUP BY inst.id`
          : `SELECT NULL AS cle, COUNT(*)::int AS total
             FROM garanties g
             WHERE g.date_expiration > $1 AND g.date_expiration <= $2`;
    return this.produitsRepository.query(select, [debut, fin]) as Promise<LigneGarantie[]>;
  }

  private async notifierGarantiesEntreprises(
    aVenir: { debut: Date; fin: Date; jour: string },
    expirees: { debut: Date; fin: Date; jour: string },
  ): Promise<void> {
    const liens = {
      [RoleName.RESPONSABLE_ENTREPRISE]: '/company/traceabilite',
      defaut: '/company',
    };
    for (const ligne of await this.compter('entreprise', aVenir.debut, aVenir.fin)) {
      if (!ligne.cle || !ligne.total) continue;
      await this.notifications.emettre(
        { organisationIds: [ligne.cle] },
        {
          type: 'GARANTIES_EXPIRATION_PROCHE',
          niveau: 'info',
          titre: 'Garanties bientôt expirées',
          message: `${pluriel(ligne.total, 'garantie')} de vos produits expire${ligne.total > 1 ? 'nt' : ''} dans les ${JOURS_AVANT_EXPIRATION_GARANTIE} prochains jours.`,
          liens,
          metadata: { total: ligne.total },
          cleDedup: `garanties:a-venir:${ligne.cle}:${aVenir.jour}`,
        },
      );
    }
    for (const ligne of await this.compter('entreprise', expirees.debut, expirees.fin)) {
      if (!ligne.cle || !ligne.total) continue;
      await this.notifications.emettre(
        { organisationIds: [ligne.cle] },
        {
          type: 'GARANTIES_EXPIREES',
          niveau: 'importante',
          titre: 'Garanties expirées',
          message: `${pluriel(ligne.total, 'garantie')} de vos produits ${ligne.total > 1 ? 'ont' : 'a'} expiré le ${formaterDate(expirees.debut)}. Les retours sur ces produits ne sont plus couverts.`,
          liens,
          metadata: { total: ligne.total },
          cleDedup: `garanties:expirees:${ligne.cle}:${expirees.jour}`,
        },
      );
    }
  }

  private async notifierGarantiesInstitutions(
    aVenir: { debut: Date; fin: Date; jour: string },
    expirees: { debut: Date; fin: Date; jour: string },
  ): Promise<void> {
    const liens = { defaut: '/institution/suivi-usage' };
    for (const ligne of await this.compter('institution', aVenir.debut, aVenir.fin)) {
      if (!ligne.cle || !ligne.total) continue;
      await this.notifications.emettre(
        { organisationIds: [ligne.cle] },
        {
          type: 'GARANTIES_EXPIRATION_PROCHE',
          niveau: 'info',
          titre: 'Garanties des ménages bientôt expirées',
          message: `${pluriel(ligne.total, 'foyer')} distribué${ligne.total > 1 ? 's' : ''} dans vos projets ${ligne.total > 1 ? 'arrivent' : 'arrive'} en fin de garantie d'ici ${JOURS_AVANT_EXPIRATION_GARANTIE} jours. Un dernier suivi d'usage est conseillé.`,
          liens,
          metadata: { total: ligne.total },
          cleDedup: `garanties:a-venir:inst:${ligne.cle}:${aVenir.jour}`,
        },
      );
    }
    for (const ligne of await this.compter('institution', expirees.debut, expirees.fin)) {
      if (!ligne.cle || !ligne.total) continue;
      await this.notifications.emettre(
        { organisationIds: [ligne.cle] },
        {
          type: 'GARANTIES_EXPIREES',
          niveau: 'info',
          titre: 'Garanties des ménages expirées',
          message: `${pluriel(ligne.total, 'garantie')} de foyers distribués dans vos projets ${ligne.total > 1 ? 'ont' : 'a'} expiré le ${formaterDate(expirees.debut)}.`,
          liens,
          metadata: { total: ligne.total },
          cleDedup: `garanties:expirees:inst:${ligne.cle}:${expirees.jour}`,
        },
      );
    }
  }

  private async notifierGarantiesSuperadmin(
    aVenir: { debut: Date; fin: Date; jour: string },
    expirees: { debut: Date; fin: Date; jour: string },
  ): Promise<void> {
    const [prochaines] = await this.compter('global', aVenir.debut, aVenir.fin);
    const [echues] = await this.compter('global', expirees.debut, expirees.fin);
    const totalProchaines = Number(prochaines?.total ?? 0);
    const totalEchues = Number(echues?.total ?? 0);
    if (totalProchaines === 0 && totalEchues === 0) return;

    const parties: string[] = [];
    if (totalEchues) {
      parties.push(`${pluriel(totalEchues, 'garantie')} expirée${totalEchues > 1 ? 's' : ''} le ${formaterDate(expirees.debut)}`);
    }
    if (totalProchaines) {
      parties.push(`${totalProchaines} à échéance sous ${JOURS_AVANT_EXPIRATION_GARANTIE} jours`);
    }
    await this.notifications.emettre(
      { roles: [RoleName.SUPERADMIN] },
      {
        type: 'GARANTIES_RESUME',
        niveau: totalEchues ? 'importante' : 'info',
        titre: 'Suivi des garanties',
        message: `${parties.join(' · ')}.`,
        liens: { defaut: '/admin/garantie' },
        metadata: { expirees: totalEchues, a_venir: totalProchaines },
        cleDedup: `garanties:resume:${aVenir.jour}`,
      },
    );
  }
}
