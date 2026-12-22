import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Produit } from './entities/produit.entity';
import { LotImport } from '../imports/entities/lot-import.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { User } from '../identity/users/entities/user.entity';
import { verifierAccesProduit } from './product-access';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { TypeVente } from '../ventes/entities/vente.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';

export type NatureEvenementProduit =
  | 'creation_produit'
  | 'importation'
  | 'generation_qr'
  | 'activation_qr'
  | 'vente'
  | 'distribution'
  | 'sav_retour'
  | 'sav_rebut'
  | 'sav_remplacement';

export interface ProductHistoryProof {
  id: string;
  url_fichier: string;
  type_mime: string;
  date_capture: Date;
  type_source: string;
}

export interface ProductHistoryEvent {
  id: string;
  horodatage: Date;
  nature_evenement: NatureEvenementProduit;
  libelle: string;
  acteur_responsable: string | null;
  localisation: string | null;
  statut_resultant: string | null;
  description?: string;
  preuves: ProductHistoryProof[];
}

@Injectable()
export class ProductHistoryService {
  constructor(
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(LotImport)
    private readonly lotImportRepository: Repository<LotImport>,
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @InjectRepository(VenteProduit)
    private readonly venteProduitRepository: Repository<VenteProduit>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(Retour)
    private readonly retourRepository: Repository<Retour>,
    @InjectRepository(Rebut)
    private readonly rebutRepository: Repository<Rebut>,
  ) {}

  private libelleStatutVente(typeVente: TypeVente): string {
    const libelles: Record<TypeVente, string> = {
      [TypeVente.VENTE_MENAGE_AGENT]: 'vente finale',
      [TypeVente.VENTE_REVENDEUR]: 'vente à revendeur',
      [TypeVente.VENTE_MENAGE_REVENDEUR]: 'vente finale par revendeur',
    };
    return libelles[typeVente];
  }

  async obtenirHistoriqueParNumeroSerie(
    numeroSerie: string,
    user: User,
  ): Promise<ProductHistoryEvent[]> {
    const produit = await this.produitRepository.findOne({
      where: { numero_serie: numeroSerie.trim() },
      select: { id: true },
    });
    if (!produit) throw new NotFoundException('Produit non trouvé');
    return this.obtenirHistorique(produit.id, user);
  }

  async obtenirHistorique(
    produitId: string,
    user: User,
  ): Promise<ProductHistoryEvent[]> {
    const produit = await this.produitRepository.findOne({
      where: { id: produitId },
      relations: { lotProduit: true },
    });
    if (!produit) throw new NotFoundException('Produit non trouvé');
    verifierAccesProduit(user, produit.lotProduit?.id_entreprise_ref, {
      autoriserProduitNonRattache: true,
    });

    const evenements: ProductHistoryEvent[] = [
      {
        id: `produit:${produit.id}`,
        horodatage: produit.date_creation,
        nature_evenement: 'creation_produit',
        libelle: 'Création du produit',
        acteur_responsable: null,
        localisation: null,
        statut_resultant: produit.statut_stock,
        description: `Produit ${produit.numero_serie} créé dans PHAOS TRACE.`,
        preuves: [],
      },
    ];

    const lotImport = produit.lot_import_id
      ? await this.lotImportRepository.findOne({
          where: { id: produit.lot_import_id },
        })
      : null;
    if (lotImport) {
      evenements.push({
        id: `import:${lotImport.id}`,
        horodatage: lotImport.date_creation,
        nature_evenement: 'importation',
        libelle: 'Importation du produit',
        acteur_responsable: null,
        localisation: null,
        statut_resultant: lotImport.statut,
        description: `Importé depuis « ${lotImport.nom_fichier} ».`,
        preuves: [],
      });
    }

    const codesQr = await this.codeQrRepository.find({
      where: { produit_id: produit.id },
      order: { date_generation: 'ASC' },
    });

    for (const qr of codesQr) {
      const preuveQr: ProductHistoryProof[] = qr.url_image
        ? [
            {
              id: `qr-image:${qr.id}`,
              url_fichier: qr.url_image,
              type_mime: 'image/png',
              date_capture: qr.date_generation,
              type_source: 'qrcode',
            },
          ]
        : [];
      evenements.push({
        id: `qr-generation:${qr.id}`,
        horodatage: qr.date_generation,
        nature_evenement: 'generation_qr',
        libelle: 'Génération du QR code',
        acteur_responsable: null,
        localisation: null,
        statut_resultant: 'généré',
        description: `QR code ${qr.code} généré pour le produit.`,
        preuves: preuveQr,
      });

      if (qr.date_activation) {
        evenements.push({
          id: `qr-activation:${qr.id}`,
          horodatage: qr.date_activation,
          nature_evenement: 'activation_qr',
          libelle: 'Activation du QR code',
          acteur_responsable: null,
          localisation: null,
          statut_resultant: qr.statut,
          description: `QR code ${qr.code} activé.`,
          preuves: preuveQr,
        });
      }
    }

    const remplacementsPromesse = this.produitRepository.manager.query<
      Array<{
        id: string;
        ancien_produit_id: string;
        date_remplacement: Date;
        motif: string;
        region: string | null;
        latitude: number;
        longitude: number;
        sous_garantie: boolean;
        prix: string | null;
        agent: string | null;
        ancien_numero_serie: string;
        nouveau_numero_serie: string;
        beneficiaire: string | null;
      }>
    >(
      `SELECT r.id, r.ancien_produit_id, r.date_remplacement, r.motif, r.region,
              r.latitude, r.longitude, r.sous_garantie, r.prix,
              NULLIF(TRIM(CONCAT_WS(' ', a."firstName", a."lastName")), '') AS agent,
              pa.numero_serie AS ancien_numero_serie,
              pn.numero_serie AS nouveau_numero_serie,
              COALESCE(
                NULLIF(TRIM(COALESCE(b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom)), ''),
                NULLIF(TRIM(v.nom_acheteur), '')
              ) AS beneficiaire
         FROM remplacements r
         JOIN produits pa ON pa.id = r.ancien_produit_id
         JOIN produits pn ON pn.id = r.nouveau_produit_id
         LEFT JOIN users a ON a.id = r.agent_id
         LEFT JOIN beneficiaires b ON b.id = r.menage_id
         LEFT JOIN ventes v ON v.id = r.vente_id
        WHERE r.ancien_produit_id = $1 OR r.nouveau_produit_id = $1`,
      [produit.id],
    );
    const [ventesProduits, distributions, retours, rebuts] = await Promise.all([
      this.venteProduitRepository.find({
        where: { produit_id: produit.id },
        relations: { vente: { vendeurAgent: true, piecesPreuve: true } },
      }),
      this.distributionRepository.find({
        where: { produit_id: produit.id },
        relations: { piecesPreuve: true },
      }),
      this.retourRepository.find({
        where: { produit_id: produit.id },
        relations: { agent: true, entrepot: true, piecesPreuve: true },
      }),
      this.rebutRepository.find({
        where: { produit_id: produit.id },
        relations: { agent: true, entrepot: true, piecesPreuve: true },
      }),
    ]);

    for (const venteProduit of ventesProduits) {
      const vente = venteProduit.vente;
      if (!vente) continue;
      evenements.push({
        id: `vente:${vente.id}:${venteProduit.id}`,
        horodatage: vente.date_vente,
        nature_evenement: 'vente',
        libelle: this.libelleStatutVente(vente.type_vente),
        acteur_responsable: vente.vendeurAgent
          ? `${vente.vendeurAgent.firstName} ${vente.vendeurAgent.lastName}`.trim()
          : null,
        localisation: this.formaterLocalisation(
          vente.region,
          vente.latitude,
          vente.longitude,
        ),
        statut_resultant: this.libelleStatutVente(vente.type_vente),
        description: `Vente ${vente.type_vente} au ménage/client ${vente.nom_acheteur}.`,
        preuves: (vente.piecesPreuve ?? []).map((preuve) => ({
          id: preuve.id,
          url_fichier: preuve.url_fichier,
          type_mime: preuve.type_mime,
          date_capture: preuve.date_capture,
          type_source: preuve.type_source,
        })),
      });
    }

    for (const distribution of distributions) {
      evenements.push({
        id: `distribution:${distribution.id}`,
        horodatage: distribution.date_distribution,
        nature_evenement: 'distribution',
        libelle: 'Distribution au ménage',
        acteur_responsable: distribution.responsable_distributeur,
        localisation: this.formaterLocalisation(
          distribution.region,
          distribution.latitude,
          distribution.longitude,
        ),
        statut_resultant: 'distribué',
        description: `Distribution au bénéficiaire ${distribution.beneficiaire} dans le projet ${distribution.nom_projet}.`,
        preuves: (distribution.piecesPreuve ?? []).map((preuve) => ({
          id: preuve.id,
          url_fichier: preuve.url_fichier,
          type_mime: preuve.type_mime,
          date_capture: preuve.date_capture,
          type_source: preuve.type_source,
        })),
      });
    }

    for (const retour of retours) {
      evenements.push({
        id: `sav-retour:${retour.id}`,
        horodatage: retour.date_retour,
        nature_evenement: 'sav_retour',
        libelle: 'Retour SAV et réintégration au stock',
        acteur_responsable: retour.agent
          ? `${retour.agent.firstName} ${retour.agent.lastName}`.trim()
          : null,
        localisation: this.formaterLocalisation(
          retour.region,
          retour.latitude,
          retour.longitude,
        ),
        statut_resultant: 'réintégré au stock',
        description: retour.motif,
        preuves: (retour.piecesPreuve ?? []).map((preuve) => ({
          id: preuve.id,
          url_fichier: preuve.url_fichier,
          type_mime: preuve.type_mime,
          date_capture: preuve.date_capture,
          type_source: preuve.type_source,
        })),
      });
    }

    for (const rebut of rebuts) {
      evenements.push({
        id: `sav-rebut:${rebut.id}`,
        horodatage: rebut.date_rebut,
        nature_evenement: 'sav_rebut',
        libelle: 'Mise au rebut SAV',
        acteur_responsable: rebut.agent
          ? `${rebut.agent.firstName} ${rebut.agent.lastName}`.trim()
          : null,
        localisation: this.formaterLocalisation(
          rebut.region,
          rebut.latitude,
          rebut.longitude,
        ),
        statut_resultant: 'réformé',
        description: rebut.motif,
        preuves: (rebut.piecesPreuve ?? []).map((preuve) => ({
          id: preuve.id,
          url_fichier: preuve.url_fichier,
          type_mime: preuve.type_mime,
          date_capture: preuve.date_capture,
          type_source: preuve.type_source,
        })),
      });
    }

    for (const remplacement of await remplacementsPromesse) {
      const estAncien = remplacement.ancien_produit_id === produit.id;
      const garantie = remplacement.sous_garantie
        ? 'sous garantie'
        : `hors garantie${remplacement.prix !== null ? ` — ${Number(remplacement.prix).toLocaleString('fr-FR')} Ar` : ''}`;
      evenements.push({
        id: `sav-remplacement:${remplacement.id}:${estAncien ? 'ancien' : 'nouveau'}`,
        horodatage: new Date(remplacement.date_remplacement),
        nature_evenement: 'sav_remplacement',
        libelle: estAncien
          ? `Remplacé par ${remplacement.nouveau_numero_serie} (SAV)`
          : `Remis en remplacement de ${remplacement.ancien_numero_serie} (SAV)`,
        acteur_responsable: remplacement.agent,
        localisation: this.formaterLocalisation(
          remplacement.region,
          remplacement.latitude,
          remplacement.longitude,
        ),
        statut_resultant: estAncien
          ? 'réformé (rebut) — remplacé au foyer'
          : 'remis au foyer',
        description: [
          remplacement.motif,
          garantie,
          remplacement.beneficiaire
            ? `Bénéficiaire : ${remplacement.beneficiaire}`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        preuves: [],
      });
    }

    return evenements.sort(
      (a, b) => a.horodatage.getTime() - b.horodatage.getTime(),
    );
  }

  private formaterLocalisation(
    region: string | null | undefined,
    latitude: number | null | undefined,
    longitude: number | null | undefined,
  ): string | null {
    if (
      latitude === null ||
      latitude === undefined ||
      longitude === null ||
      longitude === undefined
    ) {
      return region?.trim() || null;
    }
    return `${region?.trim() || 'Région inconnue'} (${latitude}, ${longitude})`;
  }
}
