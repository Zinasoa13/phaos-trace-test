import { Injectable, Logger } from '@nestjs/common';
import { StatutConformite } from '../products/entities/produit.entity';
import { ProduitParseDto } from './dto/produit-parse.dto';
import { ProduitEnrichi } from './serial-lot-generator.service';

// ---------------------------------------------------------------------------
// Seuils normatifs et règles techniques PHAOS
// ---------------------------------------------------------------------------

export const SEUILS_CONFORMITE = {
  // Rendement thermique (%)
  RENDEMENT: {
    SEUIL_MIN_CONFORME: 25.0, // >= 25% conforme
    SEUIL_MIN_MINEUR: 20.0,   // [20%, 25%[ -> anomalie mineure
    MAX_ABERRANT: 85.0,       // > 85% rendement théorique impossible pour foyer amélioré
  },
  // Économie de combustible (%)
  ECONOMIE_COMBUSTIBLE: {
    SEUIL_MIN_CONFORME: 30.0, // >= 30% conforme
    SEUIL_MIN_MINEUR: 20.0,   // [20%, 30%[ -> anomalie mineure
    MAX_ABERRANT: 90.0,       // > 90% valeur aberrante
  },
  // Masse (kg)
  MASSE: {
    MIN_VALIDE: 0.5,          // < 0.5 kg foyer suspect
    MAX_PLAGE_NORMALE: 80.0,  // > 80 kg très inhabituel
  },
};

// ---------------------------------------------------------------------------
// Interfaces de résultats
// ---------------------------------------------------------------------------

export interface ResultatControleLigne<T = ProduitParseDto | ProduitEnrichi> {
  produit: T;
  statut_conformite: StatutConformite;
  score_risque: number; // 0 à 100
  motifs: string[];
  est_conforme: boolean;
}

export interface MotifFrequent {
  motif: string;
  occurrence: number;
}

export interface RapportConformiteLot<T = ProduitParseDto | ProduitEnrichi> {
  total_produits: number;
  nb_conformes: number;
  nb_non_conformes_mineur: number;
  nb_non_conformes_majeur: number;
  taux_conformite: number;       // % de produits CONFORME
  score_risque_moyen: number;    // moyenne sur le lot (0-100)
  motifs_frequents: MotifFrequent[];
  statut_global: 'conforme' | 'attention' | 'critique';
  date_controle: Date;
  details: ResultatControleLigne<T>[];
}

@Injectable()
export class ControleConformiteService {
  private readonly logger = new Logger(ControleConformiteService.name);

  /**
   * Évalue la conformité technique d'une ligne de produit unique.
   * Calcule les dérives, le score de risque cumulé (0-100) et détermine
   * le statut : CONFORME, NON_CONFORME_MINEUR ou NON_CONFORME_MAJEUR.
   */
  evaluerLigne<T extends ProduitParseDto | ProduitEnrichi>(produit: T): ResultatControleLigne<T> {
     const conformiteNormalisee = produit.conformite
       ?.normalize('NFD')
       .replace(/[\u0300-\u036f]/g, '')
       .toLowerCase()
       .replace(/[\s_-]+/g, '');
     const estNonConforme = conformiteNormalisee?.includes('nonconforme') ?? false;
     const estConformiteDocumentee =
       conformiteNormalisee === 'conforme' ||
       conformiteNormalisee?.startsWith('conformitedocumentee') === true;
     if (estConformiteDocumentee || estNonConforme) {
       const estConforme = estConformiteDocumentee && !estNonConforme;
      return {
        produit,
        statut_conformite: estConforme
          ? StatutConformite.CONFORME
          : StatutConformite.NON_CONFORME,
        score_risque: estConforme ? 0 : 100,
        motifs: estConforme
          ? []
          : ['La colonne « Conformité » du fichier indique NON CONFORME.'],
        est_conforme: estConforme,
      };
    }

    const motifs: string[] = [];
    let scoreRisque = 0;
    let aDeriveMajeure = false;

    // 1. Règle : Champs obligatoires d'identification
    if (!produit.modele || produit.modele.trim() === '') {
      motifs.push("Donnée critique manquante : modèle du produit absent");
      scoreRisque += 50;
      aDeriveMajeure = true;
    }

    if (!produit.combustible || produit.combustible.trim() === '') {
      motifs.push("Donnée critique manquante : type de combustible absent");
      scoreRisque += 50;
      aDeriveMajeure = true;
    }

    if (!produit.categorie || produit.categorie.trim() === '') {
      motifs.push("Donnée critique manquante : catégorie du produit absente");
      scoreRisque += 50;
      aDeriveMajeure = true;
    }

    // 2. Règle : Rendement thermique
    const rendementBrut = produit.rendement;
    if (rendementBrut === undefined || rendementBrut === null || isNaN(rendementBrut)) {
      motifs.push("Donnée critique manquante : rendement thermique non spécifié");
      scoreRisque += 50;
      aDeriveMajeure = true;
    } else {
      // Normalisation si ratio décimal (ex: 0.28 -> 28%)
      const r = rendementBrut <= 1 && rendementBrut > 0 ? rendementBrut * 100 : rendementBrut;

      if (r < SEUILS_CONFORMITE.RENDEMENT.SEUIL_MIN_MINEUR) {
        motifs.push(
          `Rendement thermique critique (< ${SEUILS_CONFORMITE.RENDEMENT.SEUIL_MIN_MINEUR}%) : ${r.toFixed(1)}%`
        );
        scoreRisque += 50;
        aDeriveMajeure = true;
      } else if (r > SEUILS_CONFORMITE.RENDEMENT.MAX_ABERRANT) {
        motifs.push(
          `Rendement thermique aberrant (> ${SEUILS_CONFORMITE.RENDEMENT.MAX_ABERRANT}%) : ${r.toFixed(1)}%`
        );
        scoreRisque += 50;
        aDeriveMajeure = true;
      } else if (r < SEUILS_CONFORMITE.RENDEMENT.SEUIL_MIN_CONFORME) {
        motifs.push(
          `Rendement sous le seuil normatif standard (${SEUILS_CONFORMITE.RENDEMENT.SEUIL_MIN_CONFORME}%) : ${r.toFixed(1)}%`
        );
        scoreRisque += 25;
      }
    }

    // 3. Règle : Économie de combustible
    const ecoBrut = produit.economie_combustible;
    if (ecoBrut === undefined || ecoBrut === null || isNaN(ecoBrut)) {
      motifs.push("Donnée manquante : économie de combustible non spécifiée");
      scoreRisque += 20;
    } else {
      const e = ecoBrut <= 1 && ecoBrut > 0 ? ecoBrut * 100 : ecoBrut;

      if (e < SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.SEUIL_MIN_MINEUR) {
        motifs.push(
          `Économie de combustible critique (< ${SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.SEUIL_MIN_MINEUR}%) : ${e.toFixed(1)}%`
        );
        scoreRisque += 40;
        aDeriveMajeure = true;
      } else if (e > SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.MAX_ABERRANT) {
        motifs.push(
          `Économie de combustible aberrante (> ${SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.MAX_ABERRANT}%) : ${e.toFixed(1)}%`
        );
        scoreRisque += 40;
        aDeriveMajeure = true;
      } else if (e < SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.SEUIL_MIN_CONFORME) {
        motifs.push(
          `Économie de combustible sous l'objectif (${SEUILS_CONFORMITE.ECONOMIE_COMBUSTIBLE.SEUIL_MIN_CONFORME}%) : ${e.toFixed(1)}%`
        );
        scoreRisque += 15;
      }
    }

    // 4. Règle : Masse physique
    const masse = produit.masse;
    if (masse === undefined || masse === null || isNaN(masse)) {
      motifs.push("Masse du foyer non renseignée");
      scoreRisque += 10;
    } else if (masse < SEUILS_CONFORMITE.MASSE.MIN_VALIDE) {
      motifs.push(`Masse anormalement faible (< ${SEUILS_CONFORMITE.MASSE.MIN_VALIDE} kg) : ${masse} kg`);
      scoreRisque += 15;
    } else if (masse > SEUILS_CONFORMITE.MASSE.MAX_PLAGE_NORMALE) {
      motifs.push(`Masse inhabituellement élevée (> ${SEUILS_CONFORMITE.MASSE.MAX_PLAGE_NORMALE} kg) : ${masse} kg`);
      scoreRisque += 10;
    }

    // 5. Règle : Dimensions et cotes
    if (!produit.dimensions || produit.dimensions.trim() === '') {
      motifs.push("Dimensions/cotes techniques non renseignées");
      scoreRisque += 10;
    }

    // Plafonnement du score de risque à 100
    const scoreFinal = Math.min(100, Math.max(0, scoreRisque));

    // Détermination du statut de conformité
    let statut: StatutConformite;
    if (aDeriveMajeure || scoreFinal >= 50) {
      statut = StatutConformite.NON_CONFORME_MAJEUR;
    } else if (scoreFinal > 0) {
      statut = StatutConformite.NON_CONFORME_MINEUR;
    } else {
      statut = StatutConformite.CONFORME;
    }

    return {
      produit,
      statut_conformite: statut,
      score_risque: scoreFinal,
      motifs,
      est_conforme: statut === StatutConformite.CONFORME,
    };
  }

  /**
   * Soumet l'intégralité d'un lot de produits au moteur de contrôle de conformité
   * et génère un rapport synthétique complet.
   */
  controlerLot<T extends ProduitParseDto | ProduitEnrichi>(produits: T[]): RapportConformiteLot<T> {
    const details: ResultatControleLigne<T>[] = [];
    const occurrencesMotifs: Record<string, number> = {};

    let nbConformes = 0;
    let nbMineurs = 0;
    let nbMajeurs = 0;
    let totalScore = 0;

    for (const produit of produits) {
      const evaluation = this.evaluerLigne(produit);
      details.push(evaluation);

      totalScore += evaluation.score_risque;

      if (evaluation.statut_conformite === StatutConformite.CONFORME) {
        nbConformes++;
      } else if (evaluation.statut_conformite === StatutConformite.NON_CONFORME_MINEUR) {
        nbMineurs++;
      } else {
        nbMajeurs++;
      }

      for (const motif of evaluation.motifs) {
        occurrencesMotifs[motif] = (occurrencesMotifs[motif] || 0) + 1;
      }
    }

    const total = produits.length;
    const tauxConformite = total > 0 ? Number(((nbConformes / total) * 100).toFixed(2)) : 100;
    const scoreRisqueMoyen = total > 0 ? Number((totalScore / total).toFixed(2)) : 0;

    // Motifs fréquents triés par occurrence décroissante
    const motifsFrequents: MotifFrequent[] = Object.entries(occurrencesMotifs)
      .map(([motif, occurrence]) => ({ motif, occurrence }))
      .sort((a, b) => b.occurrence - a.occurrence);

    // Détermination de la santé globale du lot
    let statutGlobal: 'conforme' | 'attention' | 'critique';
    if (nbMajeurs > 0 || tauxConformite < 70) {
      statutGlobal = 'critique';
    } else if (nbMineurs > 0 || tauxConformite < 90) {
      statutGlobal = 'attention';
    } else {
      statutGlobal = 'conforme';
    }

    this.logger.log(
      `Contrôle de conformité exécuté sur ${total} produit(s) : ` +
        `${nbConformes} conforme(s), ${nbMineurs} non-conforme(s) mineur(s), ${nbMajeurs} non-conforme(s) majeur(s) ` +
        `— Taux: ${tauxConformite}% — Score risque moyen: ${scoreRisqueMoyen}/100`
    );

    return {
      total_produits: total,
      nb_conformes: nbConformes,
      nb_non_conformes_mineur: nbMineurs,
      nb_non_conformes_majeur: nbMajeurs,
      taux_conformite: tauxConformite,
      score_risque_moyen: scoreRisqueMoyen,
      motifs_frequents: motifsFrequents,
      statut_global: statutGlobal,
      date_controle: new Date(),
      details,
    };
  }
}
