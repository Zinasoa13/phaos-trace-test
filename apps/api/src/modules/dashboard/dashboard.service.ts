import { SQL_JOURNAL_MOUVEMENTS } from '../historique/historique.sql';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoleName } from '../../common/enums';
import { Abonnement } from '../abonnements/entities/abonnement.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { User } from '../identity/users/entities/user.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Projet } from '../projets/entities/projet.entity';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import {
  StatutPaiementVente,
  Vente,
} from '../ventes/entities/vente.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Vente)
    private readonly venteRepository: Repository<Vente>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @InjectRepository(Projet)
    private readonly projetRepository: Repository<Projet>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(Abonnement)
    private readonly abonnementRepository: Repository<Abonnement>,
  ) {}

  async obtenirEntreprise(user: User) {
    const role = this.roleDe(user);
    if (role !== RoleName.SUPERADMIN && !user.organizationId) {
      throw new ForbiddenException(
        'Aucune entreprise n’est associée à ce compte.',
      );
    }
    return this.construireVueEntreprise(
      role === RoleName.SUPERADMIN ? undefined : user.organizationId,
    );
  }

  async obtenirInstitutionnel(user: User) {
    const role = this.roleDe(user);
    if (role !== RoleName.SUPERADMIN && !user.organizationId) {
      throw new ForbiddenException(
        'Aucun ministère n’est associé à ce compte.',
      );
    }
    return this.construireVueInstitutionnelle(
      role === RoleName.SUPERADMIN ? undefined : user.organizationId,
    );
  }

  async obtenirSuperadmin() {
    const [entreprise, institutionnel] = await Promise.all([
      this.construireVueEntreprise(undefined),
      this.construireVueInstitutionnelle(undefined),
    ]);
    return { entreprise, institutionnel };
  }

  private async construireVueEntreprise(organizationId?: string) {
    const dateDebutMois = new Date();
    dateDebutMois.setDate(1);
    dateDebutMois.setHours(0, 0, 0, 0);

    const produitsQuery = this.produitRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
      .leftJoinAndSelect('produit.entrepot', 'entrepot');
    if (organizationId) {
      produitsQuery.where('lotProduit.id_entreprise_ref = :organizationId', {
        organizationId,
      });
    }
    const produits = await produitsQuery
      .orderBy('produit.date_creation', 'DESC')
      .take(100)
      .getMany();
    const tousLesProduits = await this.produitRepository
      .createQueryBuilder('produit')
      .leftJoin('produit.lotProduit', 'lotProduit')
      .select('COALESCE(SUM(COALESCE(produit.unites, 1)), 0)', 'total')
      .addSelect(
        'COALESCE(SUM(CASE WHEN produit.statut_stock = :enStock THEN COALESCE(produit.unites, 1) ELSE 0 END), 0)',
        'en_stock',
      )
      .setParameter('enStock', StatutStock.EN_STOCK)
      .where(
        organizationId
          ? 'lotProduit.id_entreprise_ref = :organizationId'
          : '1 = 1',
        organizationId ? { organizationId } : {},
      )
      .getRawOne<{ total: string; en_stock: string }>();

    const ventesQuery = this.ventesEntrepriseQuery(organizationId);
    const ventesRecentes = await ventesQuery
      .clone()
      .leftJoinAndSelect('vente.produits', 'venteProduit')
      .orderBy('vente.date_vente', 'DESC')
      .take(20)
      .getMany();
    const ventesDuMois = await ventesQuery
      .clone()
      .andWhere('vente.date_vente >= :dateDebutMois', { dateDebutMois })
      .getCount();
    const chiffreAffairesMoisRaw = await ventesQuery
      .clone()
      .select(
        `COALESCE(SUM(CASE
          WHEN vente.montant_total > 0 THEN vente.montant_total
          WHEN vente.prix_unitaire > 0 THEN vente.prix_unitaire * GREATEST((SELECT COALESCE(SUM(vp_q.quantite), 0) FROM vente_produits vp_q WHERE vp_q.vente_id = vente.id), 1)
          ELSE (SELECT COALESCE(SUM(COALESCE(vp_m.prix_unitaire, 0) * COALESCE(vp_m.quantite, 1)), 0) FROM vente_produits vp_m WHERE vp_m.vente_id = vente.id)
        END), 0)`,
        'total',
      )
      .andWhere('vente.statut_paiement = :statutPaye', {
        statutPaye: StatutPaiementVente.PAYE,
      })
      .andWhere('vente.date_vente >= :dateDebutMois', { dateDebutMois })
      .getRawOne<{ total: string }>();

    const distributionsQuery = this.distributionRepository
      .createQueryBuilder('distribution')
      .leftJoinAndSelect('distribution.produit', 'produit')
      .leftJoin('produit.lotProduit', 'lotProduit');
    if (organizationId) {
      distributionsQuery.where(
        'lotProduit.id_entreprise_ref = :organizationId',
        { organizationId },
      );
    }
    const [nombreDistributions, distributionsRecentes] = await Promise.all([
      distributionsQuery.clone().getCount(),
      distributionsQuery
        .clone()
        .orderBy('distribution.date_distribution', 'DESC')
        .take(20)
        .getMany(),
    ]);

    const qrQuery = this.codeQrRepository
      .createQueryBuilder('codeQr')
      .leftJoin('codeQr.produit', 'produit')
      .leftJoin('produit.lotProduit', 'lotProduit')
      .where('codeQr.statut = :statut', { statut: StatutCodeQr.ACTIVE });
    if (organizationId) {
      qrQuery.andWhere('lotProduit.id_entreprise_ref = :organizationId', {
        organizationId,
      });
    }
    const nombreQrActifs = await qrQuery.getCount();

    const abonnementsQuery = this.abonnementRepository
      .createQueryBuilder('abonnement')
      .leftJoin('abonnement.utilisateur', 'utilisateur')
      .orderBy('abonnement.date_mise_a_jour', 'DESC');
    if (organizationId) {
      abonnementsQuery.where('utilisateur.organizationId = :organizationId', {
        organizationId,
      });
    }
    const abonnements = await abonnementsQuery.take(20).getMany();

    const totalUnites = Number(tousLesProduits?.total ?? 0);
    const stockEnEntrepot = Number(tousLesProduits?.en_stock ?? 0);
    const tauxAtteinte =
      totalUnites > 0
        ? Math.round(((totalUnites - stockEnEntrepot) / totalUnites) * 10000) /
          100
        : 0;

    return {
      kpis: {
        stock_total: stockEnEntrepot,
        ventes_mois: ventesDuMois,
        chiffre_affaires_mois: Number(chiffreAffairesMoisRaw?.total ?? 0),
        distributions: nombreDistributions,
        qr_codes_actifs: nombreQrActifs,
        taux_atteinte: tauxAtteinte,
      },
      tableaux: {
        produits_en_stock: produits.filter(
          (produit) => produit.statut_stock === StatutStock.EN_STOCK,
        ),
        ventes_recentes: ventesRecentes,
        distributions_recentes: distributionsRecentes,
        abonnements,
      },
    };
  }

  private async construireVueInstitutionnelle(organizationId?: string) {
    const organisation = organizationId
      ? await this.organizationRepository.findOne({
          where: { id: organizationId },
          select: { id: true, name: true },
        })
      : null;
    const projetsQuery = this.projetRepository
      .createQueryBuilder('projet')
      .leftJoinAndSelect('projet.regionsQuotas', 'regionsQuotas')
      .orderBy('projet.date_creation', 'DESC');
    if (organizationId) {
      if (!organisation) {
        throw new ForbiddenException(
          'Le ministère associé à ce compte est introuvable.',
        );
      }
      projetsQuery.where(
        '(projet.ministere_id = :organizationId OR LOWER(TRIM(projet.nom_ministere)) = LOWER(TRIM(:organizationName)))',
        { organizationId, organizationName: organisation.name },
      );
    }
    const projets = await projetsQuery.getMany();
    const projetIds = projets.map((projet) => projet.id);
    const distributions = projetIds.length
      ? await this.distributionRepository
          .createQueryBuilder('distribution')
          .leftJoinAndSelect('distribution.menage', 'menage')
          .where('menage.projet_id IN (:...projetIds)', { projetIds })
          .orderBy('distribution.date_distribution', 'DESC')
          .getMany()
      : [];
    const quotaTotal = projets.reduce(
      (total, projet) =>
        total +
        (projet.regionsQuotas ?? []).reduce(
          (quota, region) => quota + region.quota_foyers,
          0,
        ),
      0,
    );
    const distribuees = distributions.length;
    const tauxAvancement =
      quotaTotal > 0 ? Math.round((distribuees / quotaTotal) * 10000) / 100 : 0;
    const series = new Map<string, number>();
    for (const distribution of distributions) {
      const date = distribution.date_distribution;
      const mois = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      series.set(mois, (series.get(mois) ?? 0) + 1);
    }
    let cumul = 0;
    const linechart = [...series.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, nombre]) => {
        cumul += nombre;
        return { date, distributions: nombre, cumul_distributions: cumul };
      });

    const abonnementsQuery = this.abonnementRepository
      .createQueryBuilder('abonnement')
      .leftJoin('abonnement.utilisateur', 'utilisateur')
      .orderBy('abonnement.date_mise_a_jour', 'DESC');
    if (organizationId) {
      abonnementsQuery.where('utilisateur.organizationId = :organizationId', {
        organizationId,
      });
    } else {
      abonnementsQuery.leftJoin(
        Organization,
        'organization',
        'organization.id = utilisateur.organizationId',
      );
      abonnementsQuery.andWhere('organization.type = :typeMinistere', {
        typeMinistere: 'MINISTERE',
      });
    }
    const abonnements = await abonnementsQuery.take(20).getMany();

    return {
      kpis: {
        projets_actifs: projets.filter(
          (projet) =>
            !projet.date_fin_distribution ||
            new Date(projet.date_fin_distribution).getTime() >= Date.now(),
        ).length,
        quota_total: quotaTotal,
        distributions_realisees: distribuees,
        reste_a_distribuer: Math.max(0, quotaTotal - distribuees),
        taux_avancement: tauxAvancement,
      },
      tableaux: {
        projets,
        distributions_recentes: distributions.slice(0, 20),
        abonnement: abonnements[0] ?? null,
      },
      linechart,
    };
  }

  private ventesEntrepriseQuery(organizationId?: string) {
    const qb = this.venteRepository.createQueryBuilder('vente');
    if (organizationId) {
      // Même règle que l'historique : la vente porte un produit d'un lot de
      // l'entreprise (l'organisation du vendeur ne suffit pas).
      qb.where(
        `vente.id::text IN (SELECT j.source_id FROM (${SQL_JOURNAL_MOUVEMENTS}) j WHERE j.type = 'VENTE' AND j.entreprise_id = :organizationId)`,
        { organizationId },
      );
    }
    return qb;
  }

  private roleDe(user: User): string | undefined {
    return typeof user.role === 'string' ? user.role : user.role?.name;
  }
}
