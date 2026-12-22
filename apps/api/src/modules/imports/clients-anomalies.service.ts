import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { normaliserTelephoneMadagascar } from '../../common/utils/telephone-madagascar';
import {
  BilanSynchronisation,
  estVide,
  ProblemeDonnees,
  synchroniserAnomaliesDonnees,
} from '../alertes/synchroniser-anomalies-donnees';
import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationType } from '../../common/enums';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';

/** Client ministère incomplet (un ou plusieurs champs du tableau vides). */
export const ANOMALIE_CLIENT_DONNEES_MANQUANTES = 'DONNEES_CLIENT_MANQUANTES';
/** Contact saisi mais ne respectant pas le format malgache. */
export const ANOMALIE_CLIENT_TELEPHONE_INVALIDE = 'TELEPHONE_CLIENT_INVALIDE';
/** Type de « mouvement » porté par ces anomalies (mouvement_id = id de l'organisation). */
export const MOUVEMENT_CLIENT = 'CLIENT';

const TYPES_ANOMALIE_CLIENT = [
  ANOMALIE_CLIENT_DONNEES_MANQUANTES,
  ANOMALIE_CLIENT_TELEPHONE_INVALIDE,
];

/** Types d'organisation concernés : les clients importés sont des ministères. */
export const TYPES_CLIENTS_IMPORTES = [OrganizationType.MINISTERE];

/**
 * Valeurs affichées dans le tableau des clients : celles de l'organisation,
 * à défaut celles de ses comptes utilisateurs (même logique que la liste).
 */
export function valeursClient(org: Organization) {
  const utilisateurs = org.users ?? [];
  const premier = (valeurs: Array<string | null | undefined>) =>
    valeurs.map((v) => v?.trim()).find(Boolean) ?? null;
  return {
    nom: premier([org.name]),
    nom_responsable: premier([org.responsableNom]),
    contact: premier([
      org.contactResponsable,
      org.phone,
      ...utilisateurs.map((u) => u.phoneNumber),
    ]),
    adresse: premier([org.address, ...utilisateurs.map((u) => u.address)]),
    email: premier([org.email, ...utilisateurs.map((u) => u.email)]),
  };
}

const CHAMPS_CONTROLES: Array<{
  libelle: string;
  cle: keyof ReturnType<typeof valeursClient>;
}> = [
  { libelle: "Nom de l'organisation", cle: 'nom' },
  { libelle: 'Nom du responsable', cle: 'nom_responsable' },
  { libelle: 'Contact', cle: 'contact' },
  { libelle: 'Adresse', cle: 'adresse' },
  { libelle: 'Email', cle: 'email' },
];

export function champsManquantsClient(org: Organization): string[] {
  const valeurs = valeursClient(org);
  return CHAMPS_CONTROLES.filter((c) => estVide(valeurs[c.cle])).map(
    (c) => c.libelle,
  );
}

/**
 * Détecte les données manquantes et les contacts mal formés des clients
 * ministère, à l'import, à chaque modification et au démarrage (données déjà
 * en base). Voir `synchroniserAnomaliesDonnees` pour le cycle de vie.
 */
@Injectable()
export class ClientsAnomaliesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ClientsAnomaliesService.name);

  constructor(
    @InjectRepository(Organization)
    private readonly organisationRepository: Repository<Organization>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
  ) {}

  onApplicationBootstrap(): void {
    void this.synchroniser().catch((erreur: unknown) =>
      this.logger.error(
        `Analyse initiale des clients ministère impossible : ${String(erreur)}`,
      ),
    );
  }

  @OnEvent('clients.importes')
  async surImport(payload: { organisation_ids?: string[] }): Promise<void> {
    try {
      await this.synchroniser(payload.organisation_ids ?? []);
    } catch (erreur) {
      this.logger.error(
        `Analyse des clients importés impossible : ${String(erreur)}`,
      );
    }
  }

  /** Clients purgés : leurs anomalies sont résolues. */
  @OnEvent('imports.supprimes')
  async surSuppression(payload: { categorie?: string }): Promise<void> {
    if (payload.categorie !== 'INSTITUTIONS') return;
    try {
      await this.synchroniser();
    } catch (erreur) {
      this.logger.error(
        `Mise à jour des anomalies après purge impossible : ${String(erreur)}`,
      );
    }
  }

  private problemes(org: Organization): Map<string, ProblemeDonnees | null> {
    const resultat = new Map<string, ProblemeDonnees | null>();
    const valeurs = valeursClient(org);
    const base = {
      client_id: org.id,
      client_nom: org.name,
      client_code: org.code,
    };

    const manquants = champsManquantsClient(org);
    resultat.set(
      ANOMALIE_CLIENT_DONNEES_MANQUANTES,
      manquants.length
        ? {
            type: ANOMALIE_CLIENT_DONNEES_MANQUANTES,
            signature: manquants.join('|'),
            description: `Client ministère « ${org.name} » : donnée(s) manquante(s) — ${manquants.join(', ')}.`,
            metadata: { ...base, champs_manquants: manquants },
          }
        : null,
    );

    const telephone = normaliserTelephoneMadagascar(valeurs.contact);
    resultat.set(
      ANOMALIE_CLIENT_TELEPHONE_INVALIDE,
      !telephone.vide && !telephone.valide
        ? {
            type: ANOMALIE_CLIENT_TELEPHONE_INVALIDE,
            signature: telephone.valeur ?? '',
            description: `Client ministère « ${org.name} » : contact « ${telephone.valeur} » invalide (format attendu 03X XX XXX XX ou 020 XX XXX XX).`,
            metadata: { ...base, telephone_saisi: telephone.valeur },
          }
        : null,
    );
    return resultat;
  }

  /**
   * Met à jour les anomalies des clients indiqués (tous si `ids` est absent).
   * Les clients supprimés voient leurs anomalies résolues.
   */
  async synchroniser(ids?: string[]): Promise<BilanSynchronisation> {
    if (ids && ids.length === 0)
      return { creees: 0, resolues: 0, mises_a_jour: 0 };

    const organisations = await this.organisationRepository.find({
      where: {
        type: In(TYPES_CLIENTS_IMPORTES),
        ...(ids ? { id: In(ids) } : {}),
      },
      relations: { users: true },
    });
    const bilan = await synchroniserAnomaliesDonnees(this.alerteRepository, {
      mouvementType: MOUVEMENT_CLIENT,
      types: TYPES_ANOMALIE_CLIENT,
      entites: organisations.map((o) => ({
        id: o.id,
        problemes: this.problemes(o),
      })),
      idsDemandes: ids,
    });
    if (bilan.creees || bilan.resolues || bilan.mises_a_jour) {
      this.logger.log(
        `[ANOMALIES CLIENTS] créées=${bilan.creees} mises à jour=${bilan.mises_a_jour} résolues=${bilan.resolues}`,
      );
    }
    return bilan;
  }
}
