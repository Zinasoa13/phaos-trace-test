import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import {
  BilanSynchronisation,
  estVide,
  ProblemeDonnees,
  synchroniserAnomaliesDonnees,
} from '../alertes/synchroniser-anomalies-donnees';
import { Produit } from '../products/entities/produit.entity';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';

/** Produits importés incomplets (un ou plusieurs champs techniques vides). */
export const ANOMALIE_PRODUIT_DONNEES_MANQUANTES = 'DONNEES_PRODUIT_MANQUANTES';
/**
 * Type de « mouvement » porté par ces anomalies : une anomalie par ligne du
 * fichier importé, c'est-à-dire par lot produit (mouvement_id = id du lot).
 */
export const MOUVEMENT_LOT_PRODUIT = 'LOT_PRODUIT';

/**
 * Colonnes du fichier produits dont l'absence est signalée. La catégorie
 * s'appuie sur le type de foyer conservé dans les aspects techniques : la
 * colonne `categorie` reprend le modèle quand le fichier n'en donne pas.
 */
const CHAMPS_CONTROLES: Array<{
  libelle: string;
  valeur: (p: Produit) => unknown;
}> = [
  {
    libelle: 'Catégorie / type de foyer',
    valeur: (p) => p.aspects_techniques?.type_foyer ?? p.categorie,
  },
  { libelle: 'Modèle', valeur: (p) => p.modele },
  { libelle: 'Combustible', valeur: (p) => p.combustible },
  { libelle: 'Matériau', valeur: (p) => p.materiau },
  { libelle: 'Prix indicatif', valeur: (p) => p.prix_indicatif },
  { libelle: 'Masse', valeur: (p) => p.masse },
  { libelle: 'Rendement', valeur: (p) => p.rendement },
  { libelle: 'Économie de combustible', valeur: (p) => p.economie_combustible },
  { libelle: 'Dimensions', valeur: (p) => p.dimensions },
  { libelle: 'Chambre de combustion', valeur: (p) => p.chambre_combustion },
  { libelle: 'Épaisseur insert', valeur: (p) => p.epaisseur_insert },
  { libelle: 'Épaisseur coque', valeur: (p) => p.epaisseur_coque },
  { libelle: 'Hauteur de pose marmite', valeur: (p) => p.hauteur_pose_marmite },
  { libelle: 'Durée de vie', valeur: (p) => p.duree_vie },
  { libelle: 'Norme de référence', valeur: (p) => p.norme_reference },
];

export function champsManquantsProduit(produit: Produit): string[] {
  return CHAMPS_CONTROLES.filter((c) => estVide(c.valeur(produit))).map(
    (c) => c.libelle,
  );
}

/** Désignation lisible d'un lot : modèle, code lot et numéros de série. */
export function designationLotProduits(produits: Produit[]): string {
  const series = produits.map((p) => p.numero_serie).sort();
  const premier = produits[0];
  const plage =
    series.length === 1
      ? series[0]
      : `${series.length} unités, ${series[0]} → ${series[series.length - 1]}`;
  return `Modèle ${premier?.modele ?? '?'} · lot ${premier?.reference_lot ?? '?'} (${plage})`;
}

/**
 * Détecte les données manquantes des produits importés et tient à jour une
 * anomalie par lot (ligne du fichier) : à l'import, à chaque correction d'une
 * ligne, à la suppression d'un import et au démarrage.
 */
@Injectable()
export class ProduitsAnomaliesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProduitsAnomaliesService.name);

  constructor(
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
  ) {}

  onApplicationBootstrap(): void {
    void this.synchroniserLots().catch((erreur: unknown) =>
      this.logger.error(
        `Analyse initiale des produits importés impossible : ${String(erreur)}`,
      ),
    );
  }

  /** Produits supprimés ou purgés : les anomalies de leurs lots sont résolues. */
  @OnEvent('imports.supprimes')
  async surSuppression(payload: { categorie?: string }): Promise<void> {
    if (payload.categorie !== 'PRODUITS') return;
    try {
      await this.synchroniserLots();
    } catch (erreur) {
      this.logger.error(
        `Mise à jour des anomalies produits après suppression impossible : ${String(erreur)}`,
      );
    }
  }

  private probleme(produits: Produit[]): ProblemeDonnees | null {
    const manquants = CHAMPS_CONTROLES.map((c) => c.libelle).filter((libelle) =>
      produits.some((p) => champsManquantsProduit(p).includes(libelle)),
    );
    if (manquants.length === 0) return null;
    const premier = produits[0];
    const designation = designationLotProduits(produits);
    return {
      type: ANOMALIE_PRODUIT_DONNEES_MANQUANTES,
      signature: manquants.join('|'),
      description: `Produit importé — ${designation} : donnée(s) manquante(s) — ${manquants.join(', ')}.`,
      metadata: {
        lot_produit_id: premier.lot_produit_id,
        lot_import_id: premier.lot_import_id ?? null,
        code_lot: premier.reference_lot ?? null,
        modele: premier.modele,
        produit_designation: designation,
        numeros_serie: produits.map((p) => p.numero_serie).sort(),
        champs_manquants: manquants,
      },
    };
  }

  /**
   * Met à jour les anomalies des lots indiqués (tous les lots importés si
   * `lotIds` est absent). Les lots supprimés voient leurs anomalies résolues.
   */
  async synchroniserLots(lotIds?: string[]): Promise<BilanSynchronisation> {
    if (lotIds && lotIds.length === 0)
      return { creees: 0, resolues: 0, mises_a_jour: 0 };

    const produits = await this.produitRepository.find({
      where: lotIds
        ? { lot_produit_id: In(lotIds) }
        : { lot_produit_id: Not(IsNull()), lot_import_id: Not(IsNull()) },
    });
    const parLot = new Map<string, Produit[]>();
    for (const p of produits) {
      if (!p.lot_produit_id) continue;
      parLot.set(p.lot_produit_id, [
        ...(parLot.get(p.lot_produit_id) ?? []),
        p,
      ]);
    }

    const bilan = await synchroniserAnomaliesDonnees(this.alerteRepository, {
      mouvementType: MOUVEMENT_LOT_PRODUIT,
      types: [ANOMALIE_PRODUIT_DONNEES_MANQUANTES],
      entites: [...parLot].map(([id, lot]) => ({
        id,
        problemes: new Map([
          [ANOMALIE_PRODUIT_DONNEES_MANQUANTES, this.probleme(lot)],
        ]),
      })),
      idsDemandes: lotIds,
    });
    if (bilan.creees || bilan.resolues || bilan.mises_a_jour) {
      this.logger.log(
        `[ANOMALIES PRODUITS] créées=${bilan.creees} mises à jour=${bilan.mises_a_jour} résolues=${bilan.resolues}`,
      );
    }
    return bilan;
  }
}
