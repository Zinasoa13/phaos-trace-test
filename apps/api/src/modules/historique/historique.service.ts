import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import {
  ProduitStockRevendeur,
  UsersService,
} from '../identity/users/users.service';
import { FiltreHistoriqueDto } from './dto/filtre-historique.dto';
import {
  SQL_JOURNAL_MOUVEMENTS,
  TYPES_MOUVEMENT,
  conditionPerimetreJournal,
} from './historique.sql';

export type PerimetreHistorique =
  | { type: 'GLOBAL' }
  | { type: 'ENTREPRISE'; organisationId: string }
  | { type: 'INSTITUTION'; organisationId: string };

export interface MouvementHistorique {
  type: string;
  sous_type: string | null;
  source_id: string;
  date_mouvement: Date | null;
  produit_id: string | null;
  numero_serie: string | null;
  modele: string | null;
  code_lot: string | null;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  menage_id: string | null;
  menage_nom: string | null;
  revendeur_id: string | null;
  revendeur_nom: string | null;
  revendeur_telephone: string | null;
  acheteur_nom: string | null;
  acheteur_telephone: string | null;
  acheteur_adresse: string | null;
  agent_id: string | null;
  agent_nom: string | null;
  entrepot_id: string | null;
  entrepot_nom: string | null;
  distribution_id: string | null;
  projet_id: string | null;
  projet_titre: string | null;
  region: string | null;
  motif: string | null;
  details: string | null;
  montant: number | null;
}

export interface RevendeurHistorique {
  id: string;
  nom: string | null;
  telephone: string | null;
  approvisionnements: number;
  ventes_finales: number;
  produits: number;
  acheteurs: number;
  regions: string[];
  premier_mouvement: Date | null;
  dernier_mouvement: Date | null;
  /** Nombre de produits du périmètre encore en stock chez le revendeur. */
  stock: number;
  /** Détail par produit : cession au revendeur puis vente finale éventuelle. */
  produits_stock: ProduitStockRevendeur[];
}

function nomRole(user: User): string {
  const role = typeof user.role === 'string' ? user.role : user.role?.name;
  return (role ?? '').toUpperCase();
}

@Injectable()
export class HistoriqueService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
  ) {}

  /** Périmètre de lecture de l'historique selon le rôle du compte. */
  perimetre(user: User): PerimetreHistorique {
    const role = nomRole(user);
    if (role === RoleName.SUPERADMIN) return { type: 'GLOBAL' };
    if (role === RoleName.RESPONSABLE_ENTREPRISE || role === RoleName.MINISTERE) {
      if (!user.organizationId) {
        throw new ForbiddenException(
          'Aucune organisation n’est associée à ce compte.',
        );
      }
      return {
        type: role === RoleName.MINISTERE ? 'INSTITUTION' : 'ENTREPRISE',
        organisationId: user.organizationId,
      };
    }
    throw new ForbiddenException('Ce rôle ne peut pas consulter l’historique.');
  }

  private construireWhere(
    perimetre: PerimetreHistorique,
    filtres: FiltreHistoriqueDto,
    params: unknown[],
    sansType = false,
  ): string {
    const conditions: string[] = [];
    const p = (valeur: unknown) => {
      params.push(valeur);
      return `$${params.length}`;
    };

    if (perimetre.type !== 'GLOBAL') {
      conditions.push(
        conditionPerimetreJournal(perimetre.type, p(perimetre.organisationId)),
      );
    } else if (filtres.entreprise_id) {
      conditions.push(`j.entreprise_id = ${p(filtres.entreprise_id)}`);
    }
    if (filtres.type && !sansType) conditions.push(`j.type = ${p(filtres.type)}`);
    if (filtres.produit_id) conditions.push(`j.produit_id = ${p(filtres.produit_id)}`);
    if (filtres.date_debut) {
      conditions.push(`j.date_mouvement >= ${p(filtres.date_debut)}::date`);
    }
    if (filtres.date_fin) {
      conditions.push(
        `j.date_mouvement < (${p(filtres.date_fin)}::date + INTERVAL '1 day')`,
      );
    }
    if (filtres.search?.trim()) {
      const q = p(`%${filtres.search.trim()}%`);
      conditions.push(
        `CONCAT_WS(' ', j.numero_serie, j.modele, j.code_lot, j.menage_nom, j.revendeur_nom, j.revendeur_telephone, j.acheteur_nom, j.acheteur_telephone, j.acheteur_adresse, j.agent_nom, j.projet_titre, j.region, j.entrepot_nom, j.details, j.motif) ILIKE ${q}`,
      );
    }
    return conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  }

  async journal(
    user: User,
    filtres: FiltreHistoriqueDto,
    limiteMax?: number,
  ) {
    const perimetre = this.perimetre(user);
    const page = limiteMax ? 1 : filtres.page ?? 1;
    const limit = limiteMax ?? filtres.limit ?? 50;

    const params: unknown[] = [];
    const where = this.construireWhere(perimetre, filtres, params);
    const lignes: Array<MouvementHistorique & { total: string }> =
      await this.dataSource.query(
        `SELECT j.*, COUNT(*) OVER () AS total
           FROM (${SQL_JOURNAL_MOUVEMENTS}) j
           ${where}
          ORDER BY j.date_mouvement DESC NULLS LAST, j.type, j.source_id
          LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
        params,
      );

    // Compteurs par type : mêmes filtres, sans le filtre de type.
    const paramsCompteurs: unknown[] = [];
    const whereCompteurs = this.construireWhere(
      perimetre,
      filtres,
      paramsCompteurs,
      true,
    );
    const compteursBruts: Array<{ type: string; nb: string }> =
      await this.dataSource.query(
        `SELECT j.type, COUNT(*) AS nb
           FROM (${SQL_JOURNAL_MOUVEMENTS}) j
           ${whereCompteurs}
          GROUP BY j.type`,
        paramsCompteurs,
      );
    const compteurs: Record<string, number> = Object.fromEntries(
      TYPES_MOUVEMENT.map((t) => [t, 0]),
    );
    for (const c of compteursBruts) compteurs[c.type] = Number(c.nb);

    const items = lignes.map(({ total: _total, ...ligne }) => ({
      ...ligne,
      montant: ligne.montant === null ? null : Number(ligne.montant),
    }));

    return {
      items,
      total: Number(lignes[0]?.total ?? 0),
      page,
      limit,
      compteurs,
      perimetre: perimetre.type,
    };
  }

  /** Nombre maximal de lignes d'un export CSV. */
  static readonly LIMITE_EXPORT = 20000;

  /**
   * Export CSV (séparateur « ; », BOM UTF-8 pour Excel) du journal filtré,
   * dans le périmètre du compte.
   */
  async exporterCsv(user: User, filtres: FiltreHistoriqueDto): Promise<string> {
    const { items } = await this.journal(
      user,
      filtres,
      HistoriqueService.LIMITE_EXPORT,
    );
    const colonnes: Array<[string, (m: MouvementHistorique) => unknown]> = [
      ['Date', (m) => (m.date_mouvement ? new Date(m.date_mouvement).toISOString() : '')],
      ['Type', (m) => m.type],
      ['Sous-type', (m) => m.sous_type],
      ['N° de série', (m) => m.numero_serie],
      ['Modèle', (m) => m.modele],
      ['Lot', (m) => m.code_lot],
      ['Entreprise', (m) => m.entreprise_nom],
      ['Ménage', (m) => m.menage_nom],
      ['Revendeur', (m) => m.revendeur_nom],
      ['Téléphone revendeur', (m) => m.revendeur_telephone],
      ['Acheteur', (m) => m.acheteur_nom],
      ['Téléphone acheteur', (m) => m.acheteur_telephone],
      ['Adresse acheteur', (m) => m.acheteur_adresse],
      ['Agent', (m) => m.agent_nom],
      ['Entrepôt', (m) => m.entrepot_nom],
      ['Projet', (m) => m.projet_titre],
      ['Région', (m) => m.region],
      ['Motif', (m) => m.motif],
      ['Détails', (m) => m.details],
      ['Montant', (m) => m.montant],
    ];
    const cellule = (valeur: unknown) => {
      if (valeur === null || valeur === undefined) return '';
      let texte = String(valeur);
      // Neutralise les formules (injection CSV dans un tableur).
      if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`;
      return /[";\n\r]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
    };
    const lignes = [
      colonnes.map(([titre]) => cellule(titre)).join(';'),
      ...items.map((m) => colonnes.map(([, valeur]) => cellule(valeur(m))).join(';')),
    ];
    return `\uFEFF${lignes.join('\r\n')}\r\n`;
  }

  /**
   * Revendeurs qui ont manipulé au moins un produit du périmètre
   * (approvisionnés par un agent, ou ayant revendu à un acheteur final),
   * anciens comme récents.
   */
  async revendeurs(user: User): Promise<RevendeurHistorique[]> {
    const perimetre = this.perimetre(user);
    const params: unknown[] = [];
    const conditions = ['j.revendeur_id IS NOT NULL', `j.type = 'VENTE'`];
    if (perimetre.type !== 'GLOBAL') {
      params.push(perimetre.organisationId);
      conditions.push(conditionPerimetreJournal(perimetre.type, '$1'));
    }

    const lignes: Array<Record<string, any>> = await this.dataSource.query(
      `SELECT j.revendeur_id AS id,
              MAX(j.revendeur_nom) AS nom,
              MAX(j.revendeur_telephone) AS telephone,
              COUNT(DISTINCT j.source_id) FILTER (WHERE j.sous_type = 'VENTE_REVENDEUR') AS approvisionnements,
              COUNT(DISTINCT j.source_id) FILTER (WHERE j.sous_type = 'VENTE_MENAGE_REVENDEUR') AS ventes_finales,
              COUNT(DISTINCT j.produit_id) AS produits,
              COUNT(DISTINCT COALESCE(NULLIF(TRIM(j.acheteur_telephone), ''), NULLIF(TRIM(j.acheteur_nom), ''))) AS acheteurs,
              ARRAY_REMOVE(ARRAY_AGG(DISTINCT j.region), NULL) AS regions,
              MIN(j.date_mouvement) AS premier_mouvement,
              MAX(j.date_mouvement) AS dernier_mouvement
         FROM (${SQL_JOURNAL_MOUVEMENTS}) j
        WHERE ${conditions.join(' AND ')}
        GROUP BY j.revendeur_id
        ORDER BY MAX(j.date_mouvement) DESC NULLS LAST`,
      params,
    );

    // Détail du stock par revendeur, restreint aux produits des lots de
    // l'entreprise connectée (le superadmin voit tout).
    const stocks = await this.usersService.stockParRevendeur(
      lignes.map((l) => l.id as string),
      perimetre.type === 'ENTREPRISE' ? perimetre.organisationId : undefined,
    );

    return lignes.map((l) => {
      const produitsStock = stocks.get(String(l.id)) ?? [];
      return {
        id: l.id,
        nom: l.nom,
        telephone: l.telephone,
        approvisionnements: Number(l.approvisionnements),
        ventes_finales: Number(l.ventes_finales),
        produits: Number(l.produits),
        acheteurs: Number(l.acheteurs),
        regions: l.regions ?? [],
        premier_mouvement: l.premier_mouvement,
        dernier_mouvement: l.dernier_mouvement,
        stock: produitsStock.filter(
          (p) => p.statut === 'EN_STOCK_CHEZ_REVENDEUR',
        ).length,
        produits_stock: produitsStock,
      };
    });
  }
}
