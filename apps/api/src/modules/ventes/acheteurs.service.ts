import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import { TypeVente, Vente } from './entities/vente.entity';
import { SQL_JOURNAL_MOUVEMENTS } from '../historique/historique.sql';

export interface AcheteurVenteItem {
  id: string;
  type_vente: TypeVente.VENTE_MENAGE_REVENDEUR;
  date_vente: Date;
  region: string | null;
  acheteur: {
    id: string | null;
    type: 'REVENDEUR' | 'CLIENT';
    nom_complet: string | null;
    raison_sociale: string | null;
    telephone: string | null;
    contact: string | null;
    adresse: string | null;
    point_vente: string | null;
    identifiant: string | null;
    cin: string | null;
    organisation: string | null;
    region: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  revendeur_vendeur: {
    id: string | null;
    nom_complet: string | null;
    telephone: string | null;
    adresse: string | null;
    identifiant: string | null;
  } | null;
  produits: Array<{
    id: string;
    numero_serie: string | null;
    modele: string | null;
  }>;
  /** Suivis d'usage SAV du foyer de l'acheteur (plus récent en premier). */
  suivis: SuiviUsageAcheteur[];
}

export interface SuiviUsageAcheteur {
  id: string;
  date_suivi: Date;
  categorie_suivi: 'utilisation' | 'incident';
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  sensibilisation_realisee: boolean;
  numero_serie: string | null;
  agent_nom: string | null;
}

@Injectable()
export class AcheteursService {
  constructor(
    @InjectRepository(Vente)
    private readonly venteRepository: Repository<Vente>,
  ) {}

  async lister(user: User): Promise<AcheteurVenteItem[]> {
    const role =
      typeof user.role === 'string' ? user.role : user.role?.name ?? '';
    const roleNormalise = role.toUpperCase();
    const entrepriseId = user.organizationId;

    if (
      roleNormalise !== RoleName.SUPERADMIN &&
      roleNormalise !== RoleName.RESPONSABLE_ENTREPRISE
    ) {
      throw new ForbiddenException(
        'Ce rôle ne peut pas consulter la liste des acheteurs.',
      );
    }
    if (
      roleNormalise === RoleName.RESPONSABLE_ENTREPRISE &&
      !entrepriseId
    ) {
      throw new ForbiddenException(
        'Aucune entreprise n’est associée à ce compte.',
      );
    }

    // Acheteurs = clients finaux enregistrés lors d'une vente finale par
    // revendeur. Les revendeurs eux-mêmes ont leur propre page.
    const query = this.venteRepository
      .createQueryBuilder('vente')
      .leftJoinAndSelect('vente.vendeurAgent', 'vendeurAgent')
      .leftJoinAndSelect('vente.produits', 'venteProduit')
      .leftJoinAndSelect('venteProduit.produit', 'produit')
      .where('vente.type_vente = :venteFinaleRevendeur', {
        venteFinaleRevendeur: TypeVente.VENTE_MENAGE_REVENDEUR,
      });

    if (roleNormalise === RoleName.RESPONSABLE_ENTREPRISE) {
      // Périmètre unique, partagé avec l'historique : la vente porte (ou a
      // porté) au moins un produit d'un lot de l'entreprise. Ni l'entrepôt
      // (partageable) ni l'organisation du vendeur ne suffisent.
      query.andWhere(
        `vente.id::text IN (SELECT j.source_id FROM (${SQL_JOURNAL_MOUVEMENTS}) j WHERE j.type = 'VENTE' AND j.entreprise_id = :entrepriseId)`,
        { entrepriseId },
      );
    }

    const ventes = await query
      .orderBy('vente.date_vente', 'DESC')
      .addOrderBy('vente.date_creation', 'DESC')
      .getMany();

    // Ventes sans ligne produit : produit retrouvé par le QR foyer saisi.
    const qrSansProduit = Array.from(
      new Set(
        ventes
          .filter((vente) => !vente.produits?.length && vente.qr_code_foyer?.trim())
          .map((vente) => vente.qr_code_foyer!.trim()),
      ),
    );
    const produitsParQr = new Map<string, { id: string; numero_serie: string; modele: string | null }>();
    if (qrSansProduit.length > 0) {
      const lignes: Array<{ qr: string; id: string; numero_serie: string; modele: string | null }> =
        await this.venteRepository.manager.query(
          `SELECT DISTINCT ON (q.qr) q.qr, p.id, p.numero_serie, p.modele
             FROM UNNEST($1::text[]) AS q(qr)
             INNER JOIN produits p ON p.numero_serie = q.qr
                OR p.id IN (SELECT cq.produit_id FROM codes_qr cq WHERE cq.code = q.qr)`,
          [qrSansProduit],
        );
      for (const ligne of lignes) produitsParQr.set(ligne.qr, ligne);
    }

    // Suivis d'usage SAV rattachés à ces acheteurs (via leur vente finale).
    const suivisParVente = new Map<string, SuiviUsageAcheteur[]>();
    if (ventes.length > 0) {
      const suivis: Array<SuiviUsageAcheteur & { vente_id: string }> =
        await this.venteRepository.manager.query(
          `SELECT s.id, s.vente_id, s.date_suivi, s.categorie_suivi::text AS categorie_suivi,
                  s.detail_utilisation::text AS detail_utilisation,
                  s.detail_incident::text AS detail_incident,
                  s.satisfaction_etoiles, s.sensibilisation_realisee,
                  p.numero_serie,
                  NULLIF(TRIM(CONCAT_WS(' ', a."firstName", a."lastName")), '') AS agent_nom
             FROM suivi_usage_sav s
             LEFT JOIN produits p ON p.id = s.produit_id
             LEFT JOIN users a ON a.id = s.agent_id
            WHERE s.vente_id = ANY($1::uuid[])
            ORDER BY s.date_suivi DESC`,
          [ventes.map((vente) => vente.id)],
        );
      for (const { vente_id, ...suivi } of suivis) {
        const liste = suivisParVente.get(vente_id) ?? [];
        liste.push({ ...suivi, satisfaction_etoiles: Number(suivi.satisfaction_etoiles) });
        suivisParVente.set(vente_id, liste);
      }
    }

    return ventes.map((vente) => {
      const revendeur = vente.vendeurAgent;
      const produitQr = vente.qr_code_foyer
        ? produitsParQr.get(vente.qr_code_foyer.trim())
        : undefined;

      return {
        id: vente.id,
        type_vente: TypeVente.VENTE_MENAGE_REVENDEUR,
        date_vente: vente.date_vente,
        region: vente.region ?? null,
        acheteur: {
          id: null,
          type: 'CLIENT' as const,
          nom_complet: vente.nom_acheteur || null,
          raison_sociale: null,
          telephone: vente.telephone_acheteur || null,
          contact: vente.telephone_acheteur || null,
          adresse: vente.adresse_village_fokontany || null,
          point_vente: null,
          identifiant: null,
          cin: null,
          organisation: null,
          region: vente.region ?? null,
          latitude: vente.latitude ?? null,
          longitude: vente.longitude ?? null,
        },
        revendeur_vendeur: {
          id: revendeur?.id ?? vente.vendeur_agent_id ?? null,
          nom_complet: revendeur
            ? `${revendeur.firstName} ${revendeur.lastName}`.trim()
            : null,
          telephone: revendeur?.phoneNumber ?? revendeur?.telephone ?? null,
          adresse: revendeur?.address ?? null,
          identifiant:
            revendeur?.username ?? revendeur?.id ?? vente.vendeur_agent_id,
        },
        produits: vente.produits?.length
          ? vente.produits.map((ligne) => ({
              id: ligne.produit_id,
              numero_serie:
                ligne.numero_serie ?? ligne.produit?.numero_serie ?? null,
              modele: ligne.produit?.modele ?? null,
            }))
          : produitQr
            ? [produitQr]
            : [],
        suivis: suivisParVente.get(vente.id) ?? [],
      };
    });
  }
}
