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
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { Beneficiaire } from './entities/beneficiaire.entity';

/** Données ménage incomplètes (un ou plusieurs champs du tableau vides). */
export const ANOMALIE_MENAGE_DONNEES_MANQUANTES = 'DONNEES_MENAGE_MANQUANTES';
/** Numéro de téléphone saisi mais ne respectant pas le format malgache. */
export const ANOMALIE_MENAGE_TELEPHONE_INVALIDE = 'TELEPHONE_MENAGE_INVALIDE';
/** Type de « mouvement » porté par ces anomalies (mouvement_id = id du ménage). */
export const MOUVEMENT_MENAGE = 'MENAGE';

const TYPES_ANOMALIE_MENAGE = [
  ANOMALIE_MENAGE_DONNEES_MANQUANTES,
  ANOMALIE_MENAGE_TELEPHONE_INVALIDE,
];

type Valeur = string | number | null | undefined;

/**
 * Colonnes du tableau des ménages dont l'absence est signalée. La valeur
 * malagasy (colonnes du fichier Excel) prime, sinon la colonne française.
 * Exclus : N° d'ordre et N° de série (générés), Sonia (observations libres,
 * facultatives par nature).
 * `applicable` restreint le contrôle à certains ménages (ex. type de foyer :
 * seulement pour les imports faits depuis l'ajout de la colonne).
 */
const CHAMPS_CONTROLES: Array<{
  libelle: string;
  valeur: (m: Beneficiaire) => Valeur;
  applicable?: (m: Beneficiaire) => boolean;
}> = [
  {
    libelle: 'Nom et prénoms du chef de ménage',
    valeur: (m) =>
      m.anarana_sy_fanampiny_loham_pianakaviana ?? m.nom_chef_menage ?? m.nom,
  },
  { libelle: 'Sexe', valeur: (m) => m.lahy_vavy ?? m.sexe },
  { libelle: 'Région', valeur: (m) => m.faritra ?? m.region },
  { libelle: 'District', valeur: (m) => m.distrika ?? m.district },
  { libelle: 'Commune', valeur: (m) => m.kaominina ?? m.commune },
  { libelle: 'Fokontany', valeur: (m) => m.fokontany ?? m.village },
  {
    libelle: 'Profession',
    valeur: (m) => m.asa_fanao ?? m.situation_professionnelle,
  },
  {
    libelle: 'Type de foyer',
    valeur: (m) => m.type_foyer,
    applicable: (m) => m.type_foyer_requis === true,
  },
  { libelle: 'CIN', valeur: (m) => m.laharan_ny_karapanondro ?? m.cin },
  {
    libelle: 'Téléphone',
    valeur: (m) => m.laharana_telefaonina ?? m.telephone,
  },
  {
    libelle: 'Adresse détaillée',
    valeur: (m) => m.adiresy_mazava ?? m.adresse,
  },
  {
    libelle: 'Nombre de personnes',
    valeur: (m) => m.isan_ny_ao_an_trano ?? m.nombre_personnes,
  },
  { libelle: 'Adultes', valeur: (m) => m.lehibe ?? m.nombre_adultes },
  { libelle: 'Enfants', valeur: (m) => m.ankizy ?? m.nombre_enfants },
];

export function champsManquantsMenage(menage: Beneficiaire): string[] {
  return CHAMPS_CONTROLES.filter(
    (champ) =>
      (champ.applicable?.(menage) ?? true) && estVide(champ.valeur(menage)),
  ).map((champ) => champ.libelle);
}

function nomMenage(menage: Beneficiaire): string {
  return (
    [
      menage.anarana_sy_fanampiny_loham_pianakaviana,
      menage.nom_chef_menage,
      menage.nom,
    ]
      .map((v) => v?.trim())
      .find(Boolean) ?? 'Ménage sans nom'
  );
}

/**
 * Détecte les données manquantes et les téléphones mal formés dans les ménages
 * importés, et tient à jour une anomalie par ménage et par type :
 *  - créée dès l'import (ou au démarrage pour les données existantes) ;
 *  - mise à jour si la liste des champs manquants change ;
 *  - résolue automatiquement quand le ménage est corrigé ou supprimé.
 * Une anomalie « traitée » manuellement n'est pas recréée tant que le
 * problème reste identique.
 *
 * Ces anomalies sont enregistrées directement (sans notification une à une)
 * pour ne pas inonder la cloche lors d'un import de plusieurs centaines de
 * lignes : elles apparaissent dans la table des anomalies du superadmin.
 */
@Injectable()
export class MenagesAnomaliesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MenagesAnomaliesService.name);

  constructor(
    @InjectRepository(Beneficiaire)
    private readonly menageRepository: Repository<Beneficiaire>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
  ) {}

  onApplicationBootstrap(): void {
    // Analyse des ménages déjà en base, sans retarder le démarrage.
    void this.synchroniser().catch((erreur: unknown) =>
      this.logger.error(
        `Analyse initiale des ménages impossible : ${String(erreur)}`,
      ),
    );
  }

  @OnEvent('menages.importes')
  async surImport(payload: { import_id?: string }): Promise<void> {
    try {
      const menages = await this.menageRepository.find({
        where: payload.import_id ? { lot_import_id: payload.import_id } : {},
        select: { id: true },
      });
      await this.synchroniser(menages.map((m) => m.id));
    } catch (erreur) {
      this.logger.error(
        `Analyse des ménages importés impossible : ${String(erreur)}`,
      );
    }
  }

  /** Import supprimé ou ménages purgés : leurs anomalies sont résolues. */
  @OnEvent('imports.supprimes')
  async surSuppression(payload: {
    menage_ids?: string[];
    categorie?: string;
  }): Promise<void> {
    try {
      if (payload.menage_ids) await this.synchroniser(payload.menage_ids);
      else if (payload.categorie === 'MENAGES') await this.synchroniser();
    } catch (erreur) {
      this.logger.error(
        `Mise à jour des anomalies après suppression impossible : ${String(erreur)}`,
      );
    }
  }

  private problemes(menage: Beneficiaire): Map<string, ProblemeDonnees | null> {
    const resultat = new Map<string, ProblemeDonnees | null>();
    const base = {
      menage_id: menage.id,
      menage_numero_serie: menage.numero_serie ?? null,
      menage_nom: nomMenage(menage),
      lot_import_id: menage.lot_import_id ?? null,
    };
    const reference = `${menage.numero_serie ?? 'sans n° de série'} (${base.menage_nom})`;

    const manquants = champsManquantsMenage(menage);
    resultat.set(
      ANOMALIE_MENAGE_DONNEES_MANQUANTES,
      manquants.length
        ? {
            type: ANOMALIE_MENAGE_DONNEES_MANQUANTES,
            signature: manquants.join('|'),
            description: `Ménage ${reference} : donnée(s) manquante(s) — ${manquants.join(', ')}.`,
            metadata: { ...base, champs_manquants: manquants },
          }
        : null,
    );

    const telephone = normaliserTelephoneMadagascar(
      menage.laharana_telefaonina ?? menage.telephone,
    );
    resultat.set(
      ANOMALIE_MENAGE_TELEPHONE_INVALIDE,
      !telephone.vide && !telephone.valide
        ? {
            type: ANOMALIE_MENAGE_TELEPHONE_INVALIDE,
            signature: telephone.valeur ?? '',
            description: `Ménage ${reference} : numéro de téléphone « ${telephone.valeur} » invalide (format attendu 03X XX XXX XX).`,
            metadata: { ...base, telephone_saisi: telephone.valeur },
          }
        : null,
    );
    return resultat;
  }

  /**
   * Met à jour les anomalies des ménages indiqués (tous si `ids` est absent).
   * Les identifiants qui n'existent plus voient leurs anomalies résolues.
   */
  async synchroniser(ids?: string[]): Promise<BilanSynchronisation> {
    if (ids && ids.length === 0)
      return { creees: 0, resolues: 0, mises_a_jour: 0 };

    const menages = await this.menageRepository.find({
      where: ids ? { id: In(ids) } : {},
    });
    const bilan = await synchroniserAnomaliesDonnees(this.alerteRepository, {
      mouvementType: MOUVEMENT_MENAGE,
      types: TYPES_ANOMALIE_MENAGE,
      entites: menages.map((m) => ({ id: m.id, problemes: this.problemes(m) })),
      idsDemandes: ids,
    });
    if (bilan.creees || bilan.resolues || bilan.mises_a_jour) {
      this.logger.log(
        `[ANOMALIES MÉNAGES] créées=${bilan.creees} mises à jour=${bilan.mises_a_jour} résolues=${bilan.resolues}`,
      );
    }
    return bilan;
  }
}
