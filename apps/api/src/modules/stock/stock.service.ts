import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationType, RoleName } from '../../common/enums';
import { typeFoyerLot } from '../products/libelle-lot';
import { User } from '../identity/users/entities/user.entity';

export interface StockLotDetail {
  numero_lot: string;
  modele: string;
  type_foyer: string;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  entrepot_id: string | null;
  entrepot_nom: string | null;
  nombre_produits: number;
  total_unites: number;
  stock_dolibarr: number;
  source_stock: 'dolibarr' | 'local';
}

export interface StockRegroupement {
  cle: string;
  modele: string;
  type_foyer: string;
  nombre_lots: number;
  nombre_produits: number;
  total_unites: number;
  stock_total: number;
  lots: Array<{
    numero_lot: string;
    entrepot_id: string | null;
    entrepot_nom: string | null;
    entreprise_id: string | null;
    entreprise_nom: string | null;
    nombre_produits: number;
    total_unites: number;
    stock_dolibarr: number;
  }>;
}

export interface StockEntrepotDetail {
  entrepot_id: string | null;
  entrepot_nom: string | null;
  nombre_lots: number;
  nombre_produits: number;
  total_unites: number;
  stock_total: number;
  lots: StockLotDetail[];
}

export interface StockEntrepriseSummary {
  total_stock: number;
  total_produits: number;
  source: 'dolibarr' | 'mixte' | 'local';
  erreurs_dolibarr: string[];
  lots: StockLotDetail[];
  /** Lots regroupés par type de modèle + type de foyer. */
  regroupements: StockRegroupement[];
  /** Détail du stock par entrepôt. */
  entrepots: StockEntrepotDetail[];
}

@Injectable()
export class StockService {
  constructor(
    @InjectRepository(Produit)
    private readonly produitsRepository: Repository<Produit>,
    @InjectRepository(Organization)
    private readonly organizationsRepository: Repository<Organization>,
  ) {}

  async obtenirStockEntreprise(
    user: User,
    organizationIdParam?: string,
  ): Promise<StockEntrepriseSummary> {
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    const estSuperAdmin = String(role) === RoleName.SUPERADMIN;

    const entrepriseCible = estSuperAdmin
      ? organizationIdParam
      : user.organizationId;

    if (!estSuperAdmin && !entrepriseCible) {
      throw new ForbiddenException(
        'Aucune entreprise n’est associée à votre compte pour consulter le stock.',
      );
    }

    if (estSuperAdmin && organizationIdParam) {
      const organisation = await this.organizationsRepository.findOne({
        where: { id: organizationIdParam, type: OrganizationType.ENTREPRISE },
      });
      if (!organisation) {
        throw new NotFoundException(
          `Entreprise introuvable : ${organizationIdParam}.`,
        );
      }
    }

    const qb = this.produitsRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
      .leftJoinAndSelect('produit.entrepot', 'entrepot')
      .where('produit.statut_stock = :statutEnStock', {
        statutEnStock: StatutStock.EN_STOCK,
      })
      .orderBy('produit.date_creation', 'DESC');

    if (entrepriseCible) {
      qb.andWhere('lotProduit.id_entreprise_ref = :entrepriseId', {
        entrepriseId: entrepriseCible,
      });
    }

    const produits = await qb.getMany();
    const orgs = await this.organizationsRepository.find();
    const orgsMap = new Map(orgs.map((o) => [o.id, o]));

    const lotsMap = new Map<string, StockLotDetail>();

    const erreurs_dolibarr: string[] = [];

    for (const p of produits) {
      const actifEnStock =
        p.statut_stock !== StatutStock.DISTRIBUE &&
        p.statut_stock !== StatutStock.REFORME;
      const unitesProduit = actifEnStock ? (p.unites ?? 1) : 0;

      const numeroLot = p.lotProduit?.code_lot || p.reference_lot || 'SANS-LOT';
      const entId = p.lotProduit?.id_entreprise_ref ?? null;
      const entNom = entId
        ? (orgsMap.get(entId)?.name ?? p.entreprise ?? null)
        : (p.entreprise ?? null);
      const entrepotId = p.entrepot_id ?? null;
      const entrepotNom = p.entrepot?.nom ?? null;
      const cleLot = `${entrepotId ?? 'sans-entrepot'}:${entId ?? 'sans-entreprise'}:${numeroLot}`;

      const courant = lotsMap.get(cleLot) ?? {
        numero_lot: numeroLot,
        modele: p.modele || 'Non renseigné',
        type_foyer: typeFoyerLot(p.modele, p.combustible, p.aspects_techniques?.type_foyer),
        entreprise_id: entId,
        entreprise_nom: entNom,
        entrepot_id: entrepotId,
        entrepot_nom: entrepotNom,
        nombre_produits: 0,
        total_unites: 0,
        stock_dolibarr: 0,
        source_stock: 'local',
      };

      courant.nombre_produits += actifEnStock ? 1 : 0;
      courant.total_unites += unitesProduit;
      courant.stock_dolibarr += unitesProduit;

      lotsMap.set(cleLot, courant);
    }

    const lots = Array.from(lotsMap.values());
    const total_stock = lots.reduce((acc, l) => acc + l.stock_dolibarr, 0);

    return {
      total_stock,
      total_produits: lots.reduce((acc, lot) => acc + lot.nombre_produits, 0),
      source: 'local',
      erreurs_dolibarr,
      lots,
      regroupements: this.regrouperParModeleEtFoyer(lots),
      entrepots: this.regrouperParEntrepot(lots),
    };
  }

  /** Regroupe les lots par clé combinée type de modèle + type de foyer. */
  private regrouperParModeleEtFoyer(
    lots: StockLotDetail[],
  ): StockRegroupement[] {
    const regroupements = new Map<string, StockRegroupement>();

    for (const lot of lots) {
      const modele = lot.modele || 'Non renseigné';
      const typeFoyer = lot.type_foyer || 'Non renseigné';
      const cle = `${modele}::${typeFoyer}`;
      const courant = regroupements.get(cle) ?? {
        cle,
        modele,
        type_foyer: typeFoyer,
        nombre_lots: 0,
        nombre_produits: 0,
        total_unites: 0,
        stock_total: 0,
        lots: [],
      };

      courant.nombre_lots += 1;
      courant.nombre_produits += lot.nombre_produits;
      courant.total_unites += lot.total_unites;
      courant.stock_total += lot.stock_dolibarr;
      courant.lots.push({
        numero_lot: lot.numero_lot,
        entrepot_id: lot.entrepot_id,
        entrepot_nom: lot.entrepot_nom,
        entreprise_id: lot.entreprise_id,
        entreprise_nom: lot.entreprise_nom,
        nombre_produits: lot.nombre_produits,
        total_unites: lot.total_unites,
        stock_dolibarr: lot.stock_dolibarr,
      });

      regroupements.set(cle, courant);
    }

    return Array.from(regroupements.values()).sort((a, b) =>
      a.cle.localeCompare(b.cle),
    );
  }

  /** Agrège le stock par entrepôt avec le détail de ses lots. */
  private regrouperParEntrepot(lots: StockLotDetail[]): StockEntrepotDetail[] {
    const entrepots = new Map<string, StockEntrepotDetail>();

    for (const lot of lots) {
      const cleEntrepot = lot.entrepot_id ?? 'sans-entrepot';
      const courant = entrepots.get(cleEntrepot) ?? {
        entrepot_id: lot.entrepot_id,
        entrepot_nom: lot.entrepot_nom,
        nombre_lots: 0,
        nombre_produits: 0,
        total_unites: 0,
        stock_total: 0,
        lots: [],
      };

      courant.nombre_lots += 1;
      courant.nombre_produits += lot.nombre_produits;
      courant.total_unites += lot.total_unites;
      courant.stock_total += lot.stock_dolibarr;
      courant.lots.push(lot);

      entrepots.set(cleEntrepot, courant);
    }

    return Array.from(entrepots.values()).sort(
      (a, b) => b.stock_total - a.stock_total,
    );
  }
}
