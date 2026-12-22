import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RoleName } from '../../common/enums';
import { Produit } from '../products/entities/produit.entity';
import { Projet } from '../projets/entities/projet.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { SuiviUsageSAV } from '../sav/entities/suivi-usage-sav.entity';
import type { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import type { NiveauNotification } from './entities/notification.entity';
import { NotificationsService } from './notifications.service';
import { libelleLot } from '../products/libelle-lot';
import {
  EVENEMENT_DONNEES_MANQUANTES,
  type RapportDonneesManquantes,
} from '../alertes/donnees-manquantes-import';

/** Libellés des imports pour l'alerte « données manquantes ». */
const LIBELLES_IMPORT: Record<
  RapportDonneesManquantes['categorie'],
  { import: string; element: string }
> = {
  PRODUITS: { import: 'produits', element: 'produit(s)' },
  MENAGES: { import: 'ménages', element: 'ménage(s)' },
  CLIENTS: { import: 'clients Ministère', element: 'client(s)' },
};

const LIBELLES_ANOMALIE: Record<string, string> = {
  STOCK_NEGATIF: 'Stock négatif',
  DOUBLON_QR: 'QR code en doublon',
  DOUBLON_QR_CODE: 'QR code en doublon',
  QR_CODE_INCONNU: 'QR code inconnu',
  COLLISION_PRODUIT: 'Collision de produits',
  CORRUPTED_PAYLOAD: 'Données de scan corrompues',
  UNAUTHORIZED_ACTIVATION: 'Activation non autorisée',
  LOT_INSUFFISANT: 'Lot insuffisant',
  ECART_QUOTA_DISTRIBUTION: 'Écart de quota de distribution',
  MANQUE_PREUVE_FACTURE: 'Preuve ou facture manquante',
  INCIDENT_SUIVI_USAGE: 'Incident de suivi d’usage',
};

const LIBELLES_INCIDENT: Record<string, string> = {
  casse: 'casse',
  defaut_fabrication: 'défaut de fabrication',
  inadaptation_marmites_locales: 'inadaptation aux marmites locales',
  poignee_desserree: 'poignée desserrée',
  allumage_difficile: 'allumage difficile',
};

const NIVEAU_PAR_GRAVITE: Record<string, NiveauNotification> = {
  CRITIQUE: 'critique',
  ELEVEE: 'importante',
  MOYENNE: 'info',
};

const formaterDate = (date: Date | string) =>
  new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

const formaterMontant = (montant: number) =>
  `${new Intl.NumberFormat('fr-FR').format(Math.round(montant))} Ar`;

/**
 * Traduit les événements métier déjà émis par les modules (ventes, SAV,
 * distributions, abonnements, anomalies…) en notifications ciblées par rôle
 * et par organisation.
 */
@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(
    private readonly notifications: NotificationsService,
    @InjectRepository(Produit)
    private readonly produitsRepository: Repository<Produit>,
    @InjectRepository(Projet)
    private readonly projetsRepository: Repository<Projet>,
    @InjectRepository(Beneficiaire)
    private readonly beneficiairesRepository: Repository<Beneficiaire>,
    @InjectRepository(SuiviUsageSAV)
    private readonly suivisRepository: Repository<SuiviUsageSAV>,
  ) {}

  /**
   * Organisations (ids) propriétaires des produits, via le lot du produit
   * (`lots_produit.id_entreprise_ref`). `produits.entreprise` n'est qu'une
   * marque commerciale et ne désigne aucune organisation.
   */
  private async entreprisesDesProduits(produitIds: (string | null | undefined)[]): Promise<string[]> {
    const ids = [...new Set(produitIds.filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return [];
    const lignes: Array<{ id: string }> = await this.produitsRepository.query(
      `SELECT DISTINCT lp.id_entreprise_ref AS id
         FROM produits p
         JOIN lots_produit lp ON lp.id = p.lot_produit_id
        WHERE p.id = ANY($1::uuid[]) AND lp.id_entreprise_ref IS NOT NULL`,
      [ids],
    );
    return lignes.map((l) => l.id);
  }

  private async projet(projetId?: string | null): Promise<Projet | null> {
    if (!projetId) return null;
    return this.projetsRepository.findOne({ where: { id: projetId } });
  }

  private executer(evenement: string, traitement: () => Promise<unknown>): Promise<void> {
    return traitement().then(
      () => undefined,
      (erreur) => {
        this.logger.error(
          `Traitement de l'événement "${evenement}" impossible : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
        );
      },
    );
  }

  // ─── Anomalies (QR, stock, mouvements) ────────────────────────────────────

  @OnEvent('anomalie.detectee')
  onAnomalieDetectee(alerte: AlerteAnomalie) {
    return this.executer('anomalie.detectee', async () => {
      if (!alerte?.id) return;
      const niveau = NIVEAU_PAR_GRAVITE[alerte.niveau_gravite] ?? 'importante';
      const libelle = LIBELLES_ANOMALIE[alerte.type_anomalie] ?? alerte.type_anomalie;
      const entreprises = await this.entreprisesDesProduits([alerte.produit_id]);
      await this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN], organisationIds: entreprises },
        {
          type: 'ANOMALIE',
          niveau,
          titre: `Anomalie : ${libelle}`,
          message: alerte.numero_serie
            ? `${alerte.description} (n° de série ${alerte.numero_serie}).`
            : alerte.description,
          liens: {
            [RoleName.SUPERADMIN]: '/admin/alertes',
            [RoleName.RESPONSABLE_ENTREPRISE]: '/company/traceabilite',
            defaut: '/company',
          },
          metadata: { alerte_id: alerte.id, type_anomalie: alerte.type_anomalie },
          cleDedup: `anomalie:${alerte.id}`,
        },
      );
    });
  }

  // ─── Projets & distributions ──────────────────────────────────────────────

  @OnEvent('projet.cree')
  onProjetCree(payload: { projet_id: string }) {
    return this.executer('projet.cree', async () => {
      const projet = await this.projet(payload?.projet_id);
      if (!projet) return;
      const fin = projet.date_fin_distribution ?? projet.date_distribution_prevue;
      await this.notifications.emettre(
        { organisationIds: [projet.ministere_id, projet.bailleur_id] },
        {
          type: 'PROJET_CREE',
          niveau: 'importante',
          titre: 'Nouveau projet de distribution',
          message: fin
            ? `Le projet « ${projet.titre} » vous a été rattaché. Fin de distribution prévue le ${formaterDate(fin)}.`
            : `Le projet « ${projet.titre} » vous a été rattaché.`,
          liens: { [RoleName.SUPERADMIN]: '/admin/projets', defaut: '/institution/projets' },
          metadata: { projet_id: projet.id },
          cleDedup: `projet:${projet.id}:cree`,
        },
      );
    });
  }

  @OnEvent('distribution.enregistree')
  onDistributionEnregistree(payload: {
    distribution_id: string;
    produit_id: string;
    acteur_id?: string;
    projet_id?: string | null;
    region?: string | null;
  }) {
    return this.executer('distribution.enregistree', async () => {
      const projet = await this.projet(payload?.projet_id);
      const lieu = payload.region ? ` (${payload.region})` : '';

      if (projet) {
        const horsFenetre = projet.hors_fenetre_distribution;
        await this.notifications.emettre(
          {
            organisationIds: [projet.ministere_id, projet.bailleur_id],
            roles: horsFenetre ? [RoleName.SUPERADMIN] : [],
            exclure: [payload.acteur_id],
          },
          {
            type: horsFenetre ? 'DISTRIBUTION_HORS_FENETRE' : 'DISTRIBUTION_ENREGISTREE',
            niveau: horsFenetre ? 'importante' : 'succes',
            titre: horsFenetre ? 'Distribution hors fenêtre' : 'Distribution réalisée',
            message: horsFenetre
              ? `Une distribution du projet « ${projet.titre} » a été enregistrée hors de la fenêtre prévue${lieu}.`
              : `Une distribution du projet « ${projet.titre} » a été enregistrée${lieu}.`,
            liens: {
              [RoleName.SUPERADMIN]: '/admin/distributions',
              defaut: '/institution/projets',
            },
            metadata: { distribution_id: payload.distribution_id, projet_id: projet.id },
            cleDedup: `distribution:${payload.distribution_id}`,
          },
        );
      }
    });
  }

  @OnEvent('distribution.dolibarr.echec')
  onDolibarrEchec(payload: { distribution_id: string; erreur?: string }) {
    return this.executer('distribution.dolibarr.echec', () =>
      this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN] },
        {
          type: 'DOLIBARR_ECHEC',
          niveau: 'importante',
          titre: 'Synchronisation Dolibarr en attente',
          message: `La distribution ${payload.distribution_id.slice(0, 8)} n'a pas pu être envoyée à Dolibarr. Nouvelle tentative automatique.${payload.erreur ? ` Motif : ${payload.erreur.slice(0, 160)}` : ''}`,
          liens: { defaut: '/admin/distributions' },
          metadata: { distribution_id: payload.distribution_id },
          cleDedup: `dolibarr:${payload.distribution_id}`,
        },
      ),
    );
  }

  // ─── Ventes ───────────────────────────────────────────────────────────────

  @OnEvent('vente.validee')
  onVenteValidee(payload: {
    venteId: string;
    produitIds: string[];
    montantTotal: number;
    vendeurAgentId?: string;
  }) {
    return this.executer('vente.validee', async () => {
      const entreprises = await this.entreprisesDesProduits(payload?.produitIds ?? []);
      if (entreprises.length === 0) return;
      const nombre = payload.produitIds.length;
      await this.notifications.emettre(
        { organisationIds: entreprises, exclure: [payload.vendeurAgentId] },
        {
          type: 'VENTE_VALIDEE',
          niveau: 'succes',
          titre: 'Nouvelle vente validée',
          message: `${nombre} produit${nombre > 1 ? 's' : ''} vendu${nombre > 1 ? 's' : ''} pour ${formaterMontant(payload.montantTotal || 0)}.`,
          liens: { [RoleName.RESPONSABLE_ENTREPRISE]: '/company/ventes', defaut: '/company' },
          metadata: { vente_id: payload.venteId },
          cleDedup: `vente:${payload.venteId}`,
        },
      );
    });
  }

  // ─── SAV ──────────────────────────────────────────────────────────────────

  @OnEvent('sav.suivi_usage.enregistre')
  onSuiviUsage(payload: {
    suiviId: string;
    produitId: string;
    nomMenage: string;
    typeBeneficiaire?: 'MENAGE' | 'ACHETEUR';
    menageId?: string | null;
    categorieSuivi: string;
    detailIncident?: string | null;
    detailUtilisation?: string | null;
    agentId?: string;
  }) {
    return this.executer('sav.suivi_usage.enregistre', async () => {
      const estIncident = payload?.categorieSuivi === 'incident';
      const jamaisUtilise = payload?.detailUtilisation === 'jamais_utilise';
      if (!estIncident && !jamaisUtilise) return;

      const [entreprises, beneficiaire] = await Promise.all([
        this.entreprisesDesProduits([payload.produitId]),
        this.beneficiairesRepository.findOne({
          select: { id: true, projet_id: true },
          where: payload.menageId ? { id: payload.menageId } : { produit_id: payload.produitId },
        }),
      ]);
      const projet = await this.projet(beneficiaire?.projet_id);
      const institutions = projet ? [projet.ministere_id, projet.bailleur_id] : [];

      if (estIncident) {
        const detail = LIBELLES_INCIDENT[payload.detailIncident ?? ''] ?? 'incident';
        await this.notifications.emettre(
          {
            roles: [RoleName.SUPERADMIN],
            organisationIds: [...entreprises, ...institutions],
            exclure: [payload.agentId],
          },
          {
            type: 'INCIDENT_SUIVI_USAGE',
            niveau: 'importante',
            titre: `Incident signalé chez ${payload.typeBeneficiaire === 'ACHETEUR' ? 'un acheteur' : 'un ménage'}`,
            message: `${payload.typeBeneficiaire === 'ACHETEUR' ? 'Acheteur' : 'Ménage'} ${payload.nomMenage} : ${detail}. Un arbitrage SAV (retour ou rebut) est attendu.`,
            liens: {
              [RoleName.SUPERADMIN]: '/admin/sav/arbitrage',
              [RoleName.RESPONSABLE_ENTREPRISE]: '/company/traceabilite',
              [RoleName.MINISTERE]: '/institution/suivi-usage',
              defaut: '/company',
            },
            metadata: { suivi_id: payload.suiviId, produit_id: payload.produitId },
            cleDedup: `suivi:${payload.suiviId}`,
          },
        );
        return;
      }

      await this.notifications.emettre(
        { organisationIds: institutions },
        {
          type: 'PRODUIT_NON_UTILISE',
          niveau: 'info',
          titre: 'Foyer amélioré non utilisé',
          message: `Le ménage ${payload.nomMenage} déclare n'avoir jamais utilisé son foyer. Une sensibilisation est recommandée.`,
          liens: { defaut: '/institution/suivi-usage' },
          metadata: { suivi_id: payload.suiviId, produit_id: payload.produitId },
          cleDedup: `suivi:${payload.suiviId}`,
        },
      );
    });
  }

  @OnEvent('sav.remplacement.effectue')
  onRemplacement(payload: {
    remplacementId: string;
    ancienProduitId: string;
    ancienNumeroSerie: string;
    nouveauProduitId: string;
    nouveauNumeroSerie: string;
    menageId?: string | null;
    agentId?: string;
    sousGarantie: boolean;
    prix: number | null;
  }) {
    return this.executer('sav.remplacement.effectue', async () => {
      // Entreprises propriétaires des deux produits (rebuté / sorti du stock).
      const entreprises = await this.entreprisesDesProduits([
        payload.ancienProduitId,
        payload.nouveauProduitId,
      ]);
      const garantie = payload.sousGarantie
        ? 'sous garantie'
        : `hors garantie (${Number(payload.prix ?? 0).toLocaleString('fr-FR')} Ar)`;
      await this.notifications.emettre(
        {
          roles: [RoleName.SUPERADMIN],
          organisationIds: entreprises,
          exclure: [payload.agentId],
        },
        {
          type: 'REMPLACEMENT_SAV',
          niveau: 'info',
          titre: 'Foyer remplacé (SAV)',
          message: `Produit ${payload.ancienNumeroSerie} remplacé par ${payload.nouveauNumeroSerie}, ${garantie}. Le produit remplacé avait été mis au rebut.`,
          liens: {
            [RoleName.SUPERADMIN]: `/products/${payload.nouveauProduitId}`,
            [RoleName.RESPONSABLE_ENTREPRISE]: '/company/traceabilite',
            defaut: `/products/${payload.nouveauProduitId}`,
          },
          metadata: {
            remplacement_id: payload.remplacementId,
            ancien_produit_id: payload.ancienProduitId,
            nouveau_produit_id: payload.nouveauProduitId,
            sous_garantie: payload.sousGarantie,
          },
          cleDedup: `remplacement:${payload.remplacementId}`,
        },
      );
    });
  }

  @OnEvent('sav.arbitrage.effectue')
  onArbitrage(payload: {
    suiviId: string;
    decision: 'retour' | 'rebut';
    motifDecision: string;
    administrateurId?: string;
  }) {
    return this.executer('sav.arbitrage.effectue', async () => {
      const suivi = await this.suivisRepository.findOne({
        where: { id: payload?.suiviId },
        relations: { produit: true },
      });
      if (!suivi) return;
      const entreprises = await this.entreprisesDesProduits([suivi.produit_id]);
      await this.notifications.emettre(
        { organisationIds: entreprises, exclure: [payload.administrateurId] },
        {
          type: 'ARBITRAGE_SAV',
          niveau: payload.decision === 'rebut' ? 'importante' : 'info',
          titre: `Arbitrage SAV : ${payload.decision === 'rebut' ? 'rebut' : 'retour en entrepôt'}`,
          message: `Produit ${suivi.produit?.numero_serie ?? ''} (ménage ${suivi.nom_menage}). Motif : ${payload.motifDecision}`,
          liens: { [RoleName.RESPONSABLE_ENTREPRISE]: '/company/traceabilite', defaut: '/company' },
          metadata: { suivi_id: suivi.id, decision: payload.decision },
          cleDedup: `arbitrage:${suivi.id}`,
        },
      );
    });
  }

  @OnEvent('sav.rebut.confirme')
  onRebut(payload: { rebutId: string; produitId: string; numeroSerie: string; agentId?: string }) {
    return this.executer('sav.rebut.confirme', async () => {
      const entreprises = await this.entreprisesDesProduits([payload?.produitId]);
      await this.notifications.emettre(
        { organisationIds: entreprises, exclure: [payload.agentId] },
        {
          type: 'REBUT',
          niveau: 'importante',
          titre: 'Produit rebuté',
          message: `Le produit ${payload.numeroSerie} a été mis au rebut et son QR code bloqué.`,
          liens: { [RoleName.RESPONSABLE_ENTREPRISE]: '/company/stock', defaut: '/company' },
          metadata: { rebut_id: payload.rebutId, produit_id: payload.produitId },
          cleDedup: `rebut:${payload.rebutId}`,
        },
      );
    });
  }

  @OnEvent('sav.retour.effectue')
  onRetour(payload: { retourId: string; produitId: string; numeroSerie: string; agentId?: string }) {
    return this.executer('sav.retour.effectue', async () => {
      const entreprises = await this.entreprisesDesProduits([payload?.produitId]);
      await this.notifications.emettre(
        { organisationIds: entreprises, exclure: [payload.agentId] },
        {
          type: 'RETOUR',
          niveau: 'info',
          titre: 'Retour produit en entrepôt',
          message: `Le produit ${payload.numeroSerie} est revenu en entrepôt.`,
          liens: { [RoleName.RESPONSABLE_ENTREPRISE]: '/company/stock', defaut: '/company' },
          metadata: { retour_id: payload.retourId, produit_id: payload.produitId },
          cleDedup: `retour:${payload.retourId}`,
        },
      );
    });
  }

  // ─── Imports ──────────────────────────────────────────────────────────────

  @OnEvent('menages.importes')
  onMenagesImportes(payload: { import_id: string; menages_crees: number; menages_mis_a_jour: number }) {
    return this.executer('menages.importes', () =>
      this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN] },
        {
          type: 'IMPORT_MENAGES',
          niveau: 'succes',
          titre: 'Import des ménages terminé',
          message: `${payload.menages_crees} ménage(s) créé(s), ${payload.menages_mis_a_jour} mis à jour.`,
          liens: { defaut: '/admin/menages' },
          metadata: { import_id: payload.import_id },
          cleDedup: `import-menages:${payload.import_id}`,
        },
      ),
    );
  }

  /**
   * Juste après l'analyse d'un import : une alerte au superadmin qui nomme les
   * produits / ménages / clients incomplets et leurs champs manquants (le
   * détail de chacun figure dans la table des anomalies).
   */
  @OnEvent(EVENEMENT_DONNEES_MANQUANTES)
  onDonneesManquantes(rapport: RapportDonneesManquantes) {
    return this.executer(EVENEMENT_DONNEES_MANQUANTES, async () => {
      if (!rapport?.elements?.length) return;
      const libelle = LIBELLES_IMPORT[rapport.categorie];
      const MAX = 5;
      const extraits = rapport.elements
        .slice(0, MAX)
        .map((e) => `${e.reference} : ${e.champs.join(', ')}`);
      const reste = rapport.elements.length - extraits.length;
      await this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN] },
        {
          type: 'IMPORT_DONNEES_MANQUANTES',
          niveau: 'importante',
          titre: `Import ${libelle.import} : ${rapport.elements.length} ${libelle.element} avec données manquantes`,
          message:
            `${rapport.nom_fichier} — ${extraits.join(' ; ')}` +
            (reste > 0 ? ` ; … et ${reste} autre(s).` : '.') +
            ' Détail par élément dans Alertes.',
          liens: { defaut: '/admin/alertes' },
          metadata: {
            import_id: rapport.import_id,
            categorie: rapport.categorie,
            elements: rapport.elements.slice(0, 50),
          },
          cleDedup: `import-manquants:${rapport.categorie}:${rapport.import_id}`,
        },
      );
    });
  }

  // ─── Comptes & abonnements ────────────────────────────────────────────────

  /**
   * Un utilisateur a modifié son propre profil (section Profil) : les
   * Superadmins sont informés de chaque champ changé (ancienne → nouvelle valeur).
   */
  @OnEvent('utilisateur.profil_modifie')
  onProfilModifie(payload: {
    utilisateur_id: string;
    nom_complet: string;
    email: string;
    role: string | null;
    organisation: string | null;
    changements: Array<{ champ: string; avant: string; apres: string }>;
  }) {
    return this.executer('utilisateur.profil_modifie', async () => {
      if (!payload?.utilisateur_id || !payload.changements?.length) return;
      const qui = [payload.role, payload.organisation]
        .filter(Boolean)
        .join(', ');
      const details = payload.changements
        .map(
          (c) => `${c.champ} : « ${c.avant || '—'} » → « ${c.apres || '—'} »`,
        )
        .join(' ; ');
      await this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN] },
        {
          type: 'PROFIL_MODIFIE',
          niveau: 'info',
          titre:
            `Profil modifié : ${payload.nom_complet || payload.email}`.slice(
              0,
              160,
            ),
          message: `${payload.nom_complet || payload.email}${qui ? ` (${qui})` : ''} a modifié son profil. ${details}.`,
          liens: { defaut: '/admin/users' },
          metadata: {
            utilisateur_id: payload.utilisateur_id,
            email: payload.email,
            changements: payload.changements,
          },
          cleDedup: `profil:${payload.utilisateur_id}:${Date.now()}`,
        },
      );
    });
  }

  /**
   * QR code activé (scan + photo du produit étiqueté, ou activation en masse) :
   * le Superadmin est informé de chaque produit qui entre en stock.
   */
  @OnEvent('produit.active')
  async onProduitActive(payload: {
    produit_id?: string;
    produit_ids?: string[];
    code?: string;
    acteur_id?: string;
  }): Promise<void> {
    try {
      const ids = [payload?.produit_id, ...(payload?.produit_ids ?? [])].filter(
        (id): id is string => Boolean(id),
      );
      if (ids.length === 0) return;
      const produits: Array<{
        id: string;
        numero_serie: string | null;
        modele: string | null;
        entreprise: string | null;
        acteur: string | null;
      }> = await this.produitsRepository.query(
        `SELECT p.id, p.numero_serie, p.modele, o.name AS entreprise,
                (SELECT COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u."firstName", u."lastName")), ''), u.username)
                   FROM users u WHERE u.id = $2::uuid) AS acteur
           FROM produits p
           LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
           LEFT JOIN organizations o ON o.id = lp.id_entreprise_ref
          WHERE p.id = ANY($1::uuid[])`,
        [ids, payload.acteur_id ?? null],
      );
      if (produits.length === 0) return;

      const [premier] = produits;
      const par = premier.acteur ? ` par ${premier.acteur}` : '';
      const entreprises = [...new Set(produits.map((p) => p.entreprise).filter(Boolean))];
      const chezEntreprise = entreprises.length ? ` (${entreprises.join(', ')})` : '';

      const unSeul = produits.length === 1;
      const message = unSeul
        ? `Le QR code ${payload.code ? `${payload.code} ` : ''}du produit ${premier.numero_serie ?? premier.id}${premier.modele ? ` — ${premier.modele}` : ''}${chezEntreprise} a été activé${par}. Le produit est en stock.`
        : `${produits.length} QR codes ont été activés${par}${chezEntreprise}. Les produits sont en stock.`;

      await this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN], exclure: [payload.acteur_id] },
        {
          type: 'QR_ACTIVE',
          niveau: 'succes',
          titre: unSeul ? 'QR code activé' : 'QR codes activés',
          message,
          liens: { defaut: unSeul ? `/products/${premier.id}` : '/admin/qrcodes' },
          metadata: {
            produit_ids: produits.map((p) => p.id),
            code: payload.code ?? null,
            acteur_id: payload.acteur_id ?? null,
          },
        },
      );
    } catch (erreur) {
      this.logger.error(`Notification d'activation QR impossible : ${String(erreur)}`);
    }
  }

  /**
   * Lots affectés à un entrepôt d'entreprise (création ou modification de
   * l'entrepôt) : l'entreprise propriétaire de l'entrepôt — et celle des lots
   * si elle diffère — est prévenue de chaque arrivée de lot, ainsi que les
   * autres Superadmins.
   */
  @OnEvent('entrepot.lots_affectes')
  async onLotsAffectes(payload: {
    entrepot_id: string;
    produit_ids?: string[];
    organisation_ids?: string[];
    acteur_id?: string;
    creation?: boolean;
  }): Promise<void> {
    try {
      const ids = (payload?.produit_ids ?? []).filter(Boolean);
      if (!payload?.entrepot_id || ids.length === 0) return;

      const [entrepot]: Array<{ nom: string; code: string | null }> =
        await this.produitsRepository.query(
          `SELECT nom, code FROM entrepots WHERE id = $1`,
          [payload.entrepot_id],
        );
      const lots: Array<{
        numero_lot: string;
        modele: string | null;
        combustible: string | null;
        type_foyer: string | null;
        produits: number;
        unites: number;
        entreprises: string[] | null;
      }> = await this.produitsRepository.query(
        `SELECT COALESCE(lp.code_lot, p.reference_lot, 'SANS-LOT') AS numero_lot,
                (array_agg(p.modele))[1] AS modele,
                (array_agg(p.combustible))[1] AS combustible,
                (array_agg(p.aspects_techniques->>'type_foyer'))[1] AS type_foyer,
                COUNT(*)::int AS produits,
                COALESCE(SUM(p.unites), 0)::int AS unites,
                array_remove(array_agg(DISTINCT lp.id_entreprise_ref::text), NULL) AS entreprises
           FROM produits p
           LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
          WHERE p.id = ANY($1::uuid[])
          GROUP BY 1
          ORDER BY 1`,
        [ids],
      );
      if (lots.length === 0) return;

      const nomEntrepot = entrepot?.nom ?? 'l’entrepôt';
      const totalProduits = lots.reduce((s, l) => s + Number(l.produits), 0);
      const totalUnites = lots.reduce((s, l) => s + Number(l.unites), 0);
      const decrireLot = (l: (typeof lots)[number]) =>
        `${l.numero_lot} (${libelleLot(l.modele, l.combustible, l.type_foyer)})`;
      const quantite = `${totalProduits} produit${totalProduits > 1 ? 's' : ''}, ${totalUnites} unité${totalUnites > 1 ? 's' : ''}`;

      const unSeul = lots.length === 1;
      const message = unSeul
        ? `Le lot ${decrireLot(lots[0])} — ${quantite} — a été ajouté à l’entrepôt ${nomEntrepot}.`
        : `${lots.length} lots ont été ajoutés à l’entrepôt ${nomEntrepot} (${quantite}) : ${lots.map(decrireLot).join(', ')}.`;

      const entreprises = [
        ...(payload.organisation_ids ?? []),
        ...lots.flatMap((l) => l.entreprises ?? []),
      ];
      await this.notifications.emettre(
        {
          organisationIds: entreprises,
          roles: [RoleName.SUPERADMIN],
          exclure: [payload.acteur_id],
        },
        {
          type: 'LOTS_AFFECTES_ENTREPOT',
          niveau: 'info',
          titre: unSeul ? 'Nouveau lot en entrepôt' : 'Nouveaux lots en entrepôt',
          message,
          liens: {
            [RoleName.SUPERADMIN]: '/admin/entrepots',
            [RoleName.RESPONSABLE_ENTREPRISE]: '/company/stock',
            defaut: '/admin/stock',
          },
          metadata: {
            entrepot_id: payload.entrepot_id,
            lots: lots.map((l) => l.numero_lot),
            produits: totalProduits,
            unites: totalUnites,
            creation: Boolean(payload.creation),
          },
        },
      );
    } catch (erreur) {
      this.logger.error(`Notification d'affectation de lots impossible : ${String(erreur)}`);
    }
  }

  @OnEvent('user.client.created')
  onClientCree(payload: { utilisateurId: string; role: string; authorId?: string }) {
    return this.executer('user.client.created', () =>
      this.notifications.emettre(
        { roles: [RoleName.SUPERADMIN], exclure: [payload?.authorId] },
        {
          type: 'CLIENT_CREE',
          niveau: 'info',
          titre: 'Nouveau compte client',
          message: `Un compte ${payload.role === RoleName.MINISTERE ? 'ministère' : 'entreprise'} a été créé avec un abonnement d'un mois.`,
          liens: { defaut: '/admin/users' },
          metadata: { utilisateur_id: payload.utilisateurId },
          cleDedup: `client:${payload.utilisateurId}`,
        },
      ),
    );
  }

  @OnEvent('abonnement.mis_a_jour')
  onAbonnement(payload: {
    abonnement_id: string;
    utilisateur_id: string;
    statut: string;
    date_expiration: Date | string;
  }) {
    return this.executer('abonnement.mis_a_jour', async () => {
      const statut = String(payload?.statut ?? '').toLowerCase();
      const echeance = new Date(payload.date_expiration).toISOString().slice(0, 10);
      const liens = {
        [RoleName.RESPONSABLE_ENTREPRISE]: '/company/abonnement',
        [RoleName.MINISTERE]: '/institution/abonnement',
        [RoleName.SUPERADMIN]: '/admin/abonnements',
      };

      if (statut === 'actif') {
        await this.notifications.emettre(
          { utilisateurIds: [payload.utilisateur_id] },
          {
            type: 'ABONNEMENT_ACTIF',
            niveau: 'succes',
            titre: 'Abonnement actif',
            message: `Votre abonnement est actif jusqu'au ${formaterDate(payload.date_expiration)}.`,
            liens,
            metadata: { abonnement_id: payload.abonnement_id },
            cleDedup: `abonnement:${payload.abonnement_id}:actif:${echeance}`,
          },
        );
        return;
      }

      if (statut === 'expiree' || statut === 'suspendu') {
        const expire = statut === 'expiree';
        await this.notifications.emettre(
          { utilisateurIds: [payload.utilisateur_id] },
          {
            type: expire ? 'ABONNEMENT_EXPIRE' : 'ABONNEMENT_SUSPENDU',
            niveau: 'critique',
            titre: expire ? 'Abonnement expiré' : 'Abonnement suspendu',
            message: expire
              ? 'Votre abonnement a expiré. Contactez PHAOS pour le renouveler et retrouver l’accès complet.'
              : 'Votre abonnement a été suspendu. Contactez PHAOS pour plus d’informations.',
            liens,
            metadata: { abonnement_id: payload.abonnement_id },
            cleDedup: `abonnement:${payload.abonnement_id}:${statut}:${echeance}`,
          },
        );
        await this.notifications.emettre(
          { roles: [RoleName.SUPERADMIN] },
          {
            type: expire ? 'ABONNEMENT_CLIENT_EXPIRE' : 'ABONNEMENT_CLIENT_SUSPENDU',
            niveau: 'info',
            titre: expire ? 'Abonnement client expiré' : 'Abonnement client suspendu',
            message: 'Un client a perdu l’accès à son espace. Un renouvellement peut être proposé.',
            liens,
            metadata: { abonnement_id: payload.abonnement_id, utilisateur_id: payload.utilisateur_id },
            cleDedup: `abonnement:${payload.abonnement_id}:${statut}:${echeance}`,
          },
        );
      }
    });
  }
}
