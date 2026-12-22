import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Projet, StatutDelaiProjet } from '../projets/entities/projet.entity';
import { ProjetRegion } from '../projets/entities/projet-region.entity';
import { ProjetsService } from '../projets/projets.service';

export interface ObjectifDistributionRegionItem {
  projet_id: string;
  projet_titre: string;
  nom_bailleur: string | null;
  nom_ministere: string | null;
  region: string;
  quota_foyers: number;
  foyers_distribues: number;
  ecart_restant: number;
  taux_realisation: number;
  quota_atteint: boolean;
  date_debut_distribution: string | null;
  date_fin_distribution: string | null;
  statut_couleur: 'vert' | 'orange' | 'rouge';
  statut_delai: StatutDelaiProjet;
  libelle_delai: string;
  jours_restants: number | null;
  jours_retard: number | null;
}

export interface ObjectifsDistributionRapport {
  resume: {
    total_lignes: number;
    total_rouge: number;
    total_orange: number;
    total_vert: number;
    total_cible: number;
    total_realise: number;
    total_ecart: number;
  };
  items: ObjectifDistributionRegionItem[];
}

export interface FiltresObjectifsDistribution {
  includeCompleted?: boolean;
  statut?: 'vert' | 'orange' | 'rouge';
  projet_id?: string;
  region?: string;
}

const PRIORITE_COULEUR: Record<'rouge' | 'orange' | 'vert', number> = {
  rouge: 0,
  orange: 1,
  vert: 2,
};

@Injectable()
export class SuperadminReportService {
  constructor(
    @InjectRepository(ProjetRegion)
    private readonly projetRegionsRepository: Repository<ProjetRegion>,
    private readonly projetsService: ProjetsService,
  ) {}

  async obtenirObjectifsDistribution(
    filtres: FiltresObjectifsDistribution = {},
  ): Promise<ObjectifsDistributionRapport> {
    const qb = this.projetRegionsRepository
      .createQueryBuilder('pr')
      .innerJoinAndSelect('pr.projet', 'projet')
      .leftJoinAndSelect('projet.bailleur', 'bailleur')
      .leftJoinAndSelect('projet.ministere', 'ministere');

    if (!filtres.includeCompleted) {
      qb.andWhere('pr.foyers_distribues < pr.quota_foyers');
    }
    if (filtres.projet_id) {
      qb.andWhere('pr.projet_id = :projetId', { projetId: filtres.projet_id });
    }
    if (filtres.region) {
      qb.andWhere('LOWER(pr.region) LIKE LOWER(:region)', {
        region: `%${filtres.region.trim()}%`,
      });
    }

    const lignes = await qb.getMany();
    const maintenant = new Date();

    let items: ObjectifDistributionRegionItem[] = lignes
      .filter((pr): pr is ProjetRegion & { projet: Projet } => Boolean(pr.projet))
      .map((pr) => {
        const projet = pr.projet;
      const evaluation = this.projetsService.evaluerStatutQuotaRegion(
        pr,
        projet,
        maintenant,
      );
      const ecart = Math.max(0, pr.quota_foyers - pr.foyers_distribues);
      const taux =
        pr.quota_foyers > 0
          ? Number(((pr.foyers_distribues / pr.quota_foyers) * 100).toFixed(2))
          : 0;
      const dateFin =
        projet.date_fin_distribution || projet.date_distribution_prevue || null;

      return {
        projet_id: projet.id,
        projet_titre: projet.titre,
        nom_bailleur: projet.bailleur?.name ?? projet.nom_bailleur ?? null,
        nom_ministere: projet.ministere?.name ?? projet.nom_ministere ?? null,
        region: pr.region,
        quota_foyers: pr.quota_foyers,
        foyers_distribues: pr.foyers_distribues,
        ecart_restant: ecart,
        taux_realisation: taux,
        quota_atteint: pr.quota_atteint || pr.foyers_distribues >= pr.quota_foyers,
        date_debut_distribution: projet.date_debut_distribution
          ? new Date(projet.date_debut_distribution).toISOString()
          : null,
        date_fin_distribution: dateFin ? new Date(dateFin).toISOString() : null,
        statut_couleur: evaluation.couleur,
        statut_delai: evaluation.statut_delai,
        libelle_delai: evaluation.libelle,
        jours_restants: evaluation.jours_restants,
        jours_retard: evaluation.jours_retard,
      };
    });

    if (filtres.statut) {
      items = items.filter((item) => item.statut_couleur === filtres.statut);
    }

    items.sort((a, b) => {
      const diffCouleur =
        PRIORITE_COULEUR[a.statut_couleur] - PRIORITE_COULEUR[b.statut_couleur];
      if (diffCouleur !== 0) return diffCouleur;
      return b.ecart_restant - a.ecart_restant;
    });

    const resume = {
      total_lignes: items.length,
      total_rouge: items.filter((i) => i.statut_couleur === 'rouge').length,
      total_orange: items.filter((i) => i.statut_couleur === 'orange').length,
      total_vert: items.filter((i) => i.statut_couleur === 'vert').length,
      total_cible: items.reduce((s, i) => s + i.quota_foyers, 0),
      total_realise: items.reduce((s, i) => s + i.foyers_distribues, 0),
      total_ecart: items.reduce((s, i) => s + i.ecart_restant, 0),
    };

    return { resume, items };
  }

  genererCsvObjectifs(items: ObjectifDistributionRegionItem[]): string {
    const echapper = (valeur: string | number | null | undefined): string => {
      const texte = String(valeur ?? '');
      if (/[;"\n\r,]/.test(texte)) {
        return `"${texte.replace(/"/g, '""')}"`;
      }
      return texte;
    };

    const entete = [
      'Projet',
      'Bailleur / Ministère',
      'Région',
      'Quota cible',
      'Foyers distribués',
      'Écart restant',
      'Taux (%)',
      'Date limite',
      'Statut couleur',
      'Détail délai',
    ].join(';');

    const lignes = items.map((item) =>
      [
        echapper(item.projet_titre),
        echapper(item.nom_bailleur || item.nom_ministere || '—'),
        echapper(item.region),
        echapper(item.quota_foyers),
        echapper(item.foyers_distribues),
        echapper(item.ecart_restant),
        echapper(item.taux_realisation),
        echapper(
          item.date_fin_distribution
            ? item.date_fin_distribution.slice(0, 10)
            : '—',
        ),
        echapper(item.statut_couleur.toUpperCase()),
        echapper(item.libelle_delai),
      ].join(';'),
    );

    return `\uFEFF${[entete, ...lignes].join('\r\n')}`;
  }
}
