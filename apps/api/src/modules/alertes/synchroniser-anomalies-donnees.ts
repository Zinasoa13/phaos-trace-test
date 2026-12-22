import { In, Repository } from 'typeorm';
import {
  AlerteAnomalie,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
} from '../qr/entities/alerte-anomalie.entity';
import { definirGravite } from './gravite-alerte';

/**
 * Anomalies de qualité des données importées (ménages, clients ministère…) :
 * une anomalie par enregistrement et par type de problème.
 */
export interface ProblemeDonnees {
  type: string;
  /** Empreinte du problème : une anomalie écartée n'est recréée que si elle change. */
  signature: string;
  description: string;
  metadata: Record<string, unknown>;
}

export interface EntiteControlee {
  id: string;
  /** Un problème par type contrôlé ; `null` = aucun problème de ce type. */
  problemes: Map<string, ProblemeDonnees | null>;
}

export interface BilanSynchronisation {
  creees: number;
  resolues: number;
  mises_a_jour: number;
}

const STATUTS_ACTIFS = new Set<string>([
  StatutAlerte.OUVERTE,
  StatutAlerte.EN_COURS,
]);

/** Champ vide : absent, ou texte ne contenant que des espaces. */
export function estVide(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined) return true;
  return typeof valeur === 'string' && valeur.trim() === '';
}

function nouvelleAnomalie(
  repository: Repository<AlerteAnomalie>,
  probleme: ProblemeDonnees,
  mouvementType: string,
  entiteId: string,
): AlerteAnomalie {
  const gravite = definirGravite(probleme.type);
  return repository.create({
    type_anomalie: probleme.type,
    gravite: gravite.gravite as GraviteAlerte,
    niveau_gravite: gravite.niveau_gravite,
    couleur: gravite.couleur as CouleurAlerte,
    statut: StatutAlerte.OUVERTE,
    description: probleme.description,
    mouvement_id: entiteId,
    mouvement_type: mouvementType,
    metadata: {
      ...probleme.metadata,
      signature: probleme.signature,
      niveau_gravite: gravite.niveau_gravite,
      score_risque: gravite.score_risque,
      score_risque_minimum: gravite.score_risque_minimum,
    },
  });
}

/**
 * Aligne les anomalies enregistrées sur les problèmes détectés :
 *  - création d'une anomalie pour tout nouveau problème ;
 *  - mise à jour si le problème change (ex. autre liste de champs manquants) ;
 *  - résolution automatique quand le problème disparaît, ou quand
 *    l'enregistrement n'existe plus (`idsDemandes` absents de `entites`).
 * Une anomalie « traitée » manuellement n'est pas recréée tant que le problème
 * reste identique.
 *
 * Les anomalies sont enregistrées directement, sans notification une à une,
 * pour ne pas inonder la cloche lors d'un import de plusieurs centaines de
 * lignes : elles apparaissent dans la table des anomalies du superadmin.
 *
 * @param idsDemandes identifiants analysés ; absent = tout le périmètre.
 */
export async function synchroniserAnomaliesDonnees(
  repository: Repository<AlerteAnomalie>,
  options: {
    mouvementType: string;
    types: string[];
    entites: EntiteControlee[];
    idsDemandes?: string[];
  },
): Promise<BilanSynchronisation> {
  const { mouvementType, types, entites, idsDemandes } = options;
  const existantes = await repository.find({
    where: {
      mouvement_type: mouvementType,
      type_anomalie: In(types),
      ...(idsDemandes ? { mouvement_id: In(idsDemandes) } : {}),
    },
    order: { date_detection: 'DESC' },
  });

  const parCle = new Map<string, AlerteAnomalie[]>();
  for (const alerte of existantes) {
    const cle = `${alerte.type_anomalie}:${alerte.mouvement_id}`;
    parCle.set(cle, [...(parCle.get(cle) ?? []), alerte]);
  }

  const aEnregistrer: AlerteAnomalie[] = [];
  const bilan: BilanSynchronisation = {
    creees: 0,
    resolues: 0,
    mises_a_jour: 0,
  };
  const maintenant = new Date();
  const resoudre = (alerte: AlerteAnomalie) => {
    alerte.statut = StatutAlerte.RESOLUE;
    alerte.date_resolution = maintenant;
    aEnregistrer.push(alerte);
    bilan.resolues += 1;
  };

  const vus = new Set<string>();
  for (const entite of entites) {
    vus.add(entite.id);
    for (const [type, probleme] of entite.problemes) {
      const historique = parCle.get(`${type}:${entite.id}`) ?? [];
      const actives = historique.filter((a) => STATUTS_ACTIFS.has(a.statut));

      if (!probleme) {
        actives.forEach(resoudre);
        continue;
      }
      if (actives.length > 0) {
        const [active, ...doublons] = actives;
        doublons.forEach(resoudre);
        if (active.metadata?.signature !== probleme.signature) {
          active.description = probleme.description;
          active.metadata = {
            ...active.metadata,
            ...probleme.metadata,
            signature: probleme.signature,
          };
          aEnregistrer.push(active);
          bilan.mises_a_jour += 1;
        }
        continue;
      }
      // Problème déjà écarté (traité) à l'identique : on ne le recrée pas.
      if (
        historique.some(
          (a) =>
            a.statut !== StatutAlerte.RESOLUE &&
            a.metadata?.signature === probleme.signature,
        )
      ) {
        continue;
      }
      aEnregistrer.push(
        nouvelleAnomalie(repository, probleme, mouvementType, entite.id),
      );
      bilan.creees += 1;
    }
  }

  // Enregistrements supprimés : leurs anomalies actives n'ont plus d'objet.
  for (const alerte of existantes) {
    if (
      alerte.mouvement_id &&
      !vus.has(alerte.mouvement_id) &&
      STATUTS_ACTIFS.has(alerte.statut)
    ) {
      resoudre(alerte);
    }
  }

  if (aEnregistrer.length) {
    await repository.save(aEnregistrer, { chunk: 200 });
  }
  return bilan;
}
