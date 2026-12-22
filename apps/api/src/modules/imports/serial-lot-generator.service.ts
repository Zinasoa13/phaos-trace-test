import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, FindOptionsWhere } from 'typeorm';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Produit } from '../products/entities/produit.entity';
import { calculerSignatureCaracteristiques } from '../products/lot-signature';
import { ProduitParseDto } from './dto/produit-parse.dto';

// ---------------------------------------------------------------------------
// Types internes
// ---------------------------------------------------------------------------

/** Produit enrichi avec numero_serie, lot_produit_id et reference_lot */
export interface ProduitEnrichi extends ProduitParseDto {
  numero_serie_genere: string;
  lot_produit_id: string;
  reference_lot_generee: string;
}

/** Résultat de l'enrichissement d'un lot de produits */
export interface ResultatEnrichissement {
  produits: ProduitEnrichi[];
  lots_crees: number;
  lots_reutilises: number;
}

export interface IdentifiantsModeleReserves {
  numerosSerie: number[];
  numerosLot: number[];
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

@Injectable()
export class SerialLotGeneratorService implements OnModuleInit {
  private readonly logger = new Logger(SerialLotGeneratorService.name);

  constructor(
    @InjectRepository(LotProduit)
    private readonly lotProduitRepository: Repository<LotProduit>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS produit_modele_compteurs (
        code_modele VARCHAR(32) PRIMARY KEY,
        compteur_serie BIGINT NOT NULL DEFAULT 0,
        compteur_lot BIGINT NOT NULL DEFAULT 0
      );
    `);
    await this.dataSource.query(`
      ALTER TABLE produit_modele_compteurs
      ALTER COLUMN code_modele TYPE VARCHAR(32);
    `);
    this.logger.log('Table produit_modele_compteurs prête.');
  }

  // ---------------------------------------------------------------------------
  // API publique
  // ---------------------------------------------------------------------------

  /**
   * Enrichit une collection de produits parsés (Tâche 2.3) en leur attribuant :
   *  - un numéro de série unique au format {CODE_MODELE}{SEQ_2}
   *  - un code de lot court basé sur le modèle et la signature technique
   *
   * L'allocation des séquences est atomique côté PostgreSQL (pas de collision possible).
   *
   * @param produits        Lignes normalisées issues de ExcelParserService.
   * @param codeEntreprise  Code court de l'entreprise (ex: "FBA"), 2–10 majuscules.
   * @param idEntreprise    UUID de l'entreprise propriétaire (facultatif).
   */
  async enrichirProduits(
    produits: ProduitParseDto[],
    codeEntreprise: string,
    idEntreprise?: string,
  ): Promise<ResultatEnrichissement> {
    if (produits.length === 0) {
      return { produits: [], lots_crees: 0, lots_reutilises: 0 };
    }

    const codeEnt = this.normaliserCodeEntreprise(codeEntreprise);
    const lignesParModele = new Map<
      string,
      Array<{ ligne: ProduitParseDto; unites: ProduitParseDto[] }>
    >();
    for (const ligne of produits) {
      const quantite = ligne.quantite ?? ligne.unites ?? 1;
      if (!Number.isSafeInteger(quantite) || quantite <= 0) {
        throw new BadRequestException(
          `La quantité de la ligne ${ligne.numero_ligne} doit être un entier positif.`,
        );
      }
      const codeModele = this.normaliserCodeModele(
        ligne.modeles_disponibles ?? ligne.modele,
      );
      const unites = Array.from({ length: quantite }, () => ({
        ...ligne,
        quantite: 1,
        unites: 1,
        numero_serie: '',
      }));
      const lignes = lignesParModele.get(codeModele) ?? [];
      lignes.push({ ligne, unites });
      lignesParModele.set(codeModele, lignes);
    }

    this.logger.log(
      `Enrichissement de ${produits.length} ligne(s) — ` +
        `entreprise="${codeEnt}"`,
    );

    const sequencesParModele = new Map<
      string,
      IdentifiantsModeleReserves
    >();
    for (const [codeModele, lignes] of lignesParModele) {
      const nombreUnites = lignes.reduce(
        (total, entree) => total + entree.unites.length,
        0,
      );
      sequencesParModele.set(
        codeModele,
        await this.reserverIdentifiantsModele(
          codeModele,
          nombreUnites,
          lignes.length,
        ),
      );
    }

    const produitsEnrichis: ProduitEnrichi[] = [];
    for (const [codeModele, lignes] of lignesParModele) {
      const sequences = sequencesParModele.get(codeModele);
      if (!sequences) {
        throw new Error(
          `Aucune séquence réservée pour le modèle "${codeModele}".`,
        );
      }

      let indexSerie = 0;
      let indexLot = 0;
      for (const { ligne, unites } of lignes) {
        const sequenceLot = sequences.numerosLot[indexLot++];
        if (sequenceLot === undefined) {
          throw new Error(
            `Séquence de lot absente pour le modèle "${codeModele}".`,
          );
        }
        const codeLot = this.formaterNumeroLot(codeModele, sequenceLot);
        const lot = await this.lotProduitRepository.save(
          this.lotProduitRepository.create({
            code_lot: codeLot,
            signature_caracteristiques:
              this.calculerSignature(ligne),
            id_entreprise_ref: idEntreprise,
          }),
        );

        for (const unite of unites) {
          const sequenceSerie = sequences.numerosSerie[indexSerie++];
          if (sequenceSerie === undefined) {
            throw new Error(
              `Séquence de série absente pour le modèle "${codeModele}".`,
            );
          }
          const numeroSerie = this.formaterNumeroSerie(
            codeModele,
            sequenceSerie,
          );
          produitsEnrichis.push({
            ...unite,
            numero_serie: numeroSerie,
            numero_serie_genere: numeroSerie,
            lot_produit_id: lot.id,
            reference_lot_generee: codeLot,
            entreprise: unite.entreprise || codeEnt,
            quantite: 1,
            unites: 1,
          });
        }
      }
    }

    this.logger.log(
      `Enrichissement terminé : ${produitsEnrichis.length} numéro(s) de série attribué(s)`,
    );

    return {
      produits: produitsEnrichis,
      lots_crees: produits.length,
      lots_reutilises: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // Génération de la signature technique
  // ---------------------------------------------------------------------------

  /**
   * Calcule la signature technique d'un produit à partir de ses
   * caractéristiques déterminantes : type, matériaux, modèles et dimensions.
   *
   * La signature est un hash SHA-256 (hex 64 chars) de la concaténation
   * normalisée (minuscules, espaces supprimés) de ces quatre champs.
   */
  calculerSignature(produit: ProduitParseDto): string {
    return calculerSignatureCaracteristiques([
      produit.type_foyer ?? '',
      produit.materiaux_utilises ?? '',
      produit.modeles_disponibles ?? '',
      produit.dimensions_principales ?? '',
    ]);
  }

  // ---------------------------------------------------------------------------
  // Génération du code de lot
  // ---------------------------------------------------------------------------

  /**
   * Crée ou récupère un LotProduit pour une signature donnée.
   * Retourne le lot et un indicateur `estNouveau`.
   */
  async obtenirOuCreerLotProduit(
    signature: string,
    codeEntreprise: string,
    annee: number,
    idEntreprise?: string,
    codeModele?: string,
  ): Promise<{ lot: LotProduit; estNouveau: boolean }> {
    // Recherche d'un lot existant avec la même signature et la même entreprise
    const whereClause: FindOptionsWhere<LotProduit> = {
      signature_caracteristiques: signature,
    };
    if (idEntreprise) {
      whereClause.id_entreprise_ref = idEntreprise;
    }

    const lotExistant = await this.lotProduitRepository.findOne({
      where: whereClause,
    });

    if (lotExistant) {
      this.logger.debug(
        `Lot réutilisé : ${lotExistant.code_lot} (signature: ${signature.substring(0, 12)}...)`,
      );
      return { lot: lotExistant, estNouveau: false };
    }

    // Génération d'un nouveau code de lot via compteur atomique PostgreSQL
    const codeLot = codeModele
      ? await this.genererCodeLotModele(codeModele)
      : await this.genererCodeLot(codeEntreprise, annee);

    const nouveauLot = this.lotProduitRepository.create({
      code_lot: codeLot,
      signature_caracteristiques: signature,
      id_entreprise_ref: idEntreprise,
    });

    const saved = await this.lotProduitRepository.save(nouveauLot);
    this.logger.log(`Nouveau lot créé : ${codeLot}`);
    return { lot: saved, estNouveau: true };
  }

  /**
   * Génère un code de lot séquentiel unique pour (annee, code_entreprise).
   * Utilise un UPSERT avec RETURNING pour garantir l'atomicité sans deadlock.
   * Format : LOT-{ANNEE}-{CODE_ENT}-{SEQ_3_CHIFFRES}
   * ex: LOT-2026-FBA-001
   */
  async genererCodeLot(
    codeEntreprise: string,
    annee: number,
  ): Promise<string> {
    const result: { compteur: number }[] = await this.dataSource.query(
      `
      INSERT INTO lot_compteurs (annee, code_entreprise, compteur)
      VALUES ($1, $2, 1)
      ON CONFLICT (annee, code_entreprise)
      DO UPDATE SET compteur = lot_compteurs.compteur + 1
      RETURNING compteur;
      `,
      [annee, codeEntreprise],
    );

    const seq = result[0].compteur;
    return `LOT-${annee}-${codeEntreprise}-${String(seq).padStart(3, '0')}`;
  }

  async genererCodeLotModele(codeModele: string): Promise<string> {
    const codeNormalise = this.normaliserCodeModele(codeModele);
    const reserves = await this.reserverIdentifiantsModele(
      codeNormalise,
      0,
      1,
    );
    return this.formaterNumeroLot(
      codeNormalise,
      reserves.numerosLot[0],
    );
  }

  async reserverIdentifiantsModele(
    codeModele: string,
    nombreSeries: number,
    nombreLots: number,
  ): Promise<IdentifiantsModeleReserves> {
    if (nombreSeries < 0 || nombreLots < 0) {
      throw new BadRequestException(
        'Le nombre d’identifiants à réserver ne peut pas être négatif.',
      );
    }
    if (nombreSeries === 0 && nombreLots === 0) {
      return { numerosSerie: [], numerosLot: [] };
    }
    const codeNormalise = this.normaliserCodeModele(codeModele);

    const resultat: {
      compteur_serie: string | number;
      compteur_lot: string | number;
    }[] = await this.dataSource.query(
      `
      INSERT INTO produit_modele_compteurs
        (code_modele, compteur_serie, compteur_lot)
      VALUES ($1, $2, $3)
      ON CONFLICT (code_modele)
      DO UPDATE SET
        compteur_serie = produit_modele_compteurs.compteur_serie + EXCLUDED.compteur_serie,
        compteur_lot = produit_modele_compteurs.compteur_lot + EXCLUDED.compteur_lot
      RETURNING compteur_serie, compteur_lot;
      `,
      [codeNormalise, nombreSeries, nombreLots],
    );

    const compteurs = resultat[0];
    if (!compteurs) {
      throw new Error(
        `La réservation des identifiants du modèle "${codeNormalise}" n’a retourné aucun compteur.`,
      );
    }

    const compteurSerieFinal = Number(compteurs.compteur_serie);
    const compteurLotFinal = Number(compteurs.compteur_lot);
    if (
      !Number.isSafeInteger(compteurSerieFinal) ||
      !Number.isSafeInteger(compteurLotFinal)
    ) {
      throw new Error(
        `Les compteurs du modèle "${codeNormalise}" sont hors plage numérique.`,
      );
    }
    return {
      numerosSerie: Array.from(
        { length: nombreSeries },
        (_value, index) => compteurSerieFinal - nombreSeries + index + 1,
      ),
      numerosLot: Array.from(
        { length: nombreLots },
        (_value, index) => compteurLotFinal - nombreLots + index + 1,
      ),
    };
  }

  // ---------------------------------------------------------------------------
  // Réservation de séquences de numéros de série
  // ---------------------------------------------------------------------------

  /**
   * Réserve atomiquement N valeurs consécutives dans la séquence PostgreSQL
   * `phaos_numero_serie_seq`. Évite toute collision en cas d'import concurrent.
   *
   * @param count  Nombre de numéros de série à réserver.
   * @returns      Tableau de N entiers (valeurs de séquence brutes).
   */
  async reserverSequences(count: number): Promise<number[]> {
    if (count <= 0) return [];

    const rows: { val: string }[] = await this.dataSource.query(
      `SELECT nextval('phaos_numero_serie_seq') AS val
       FROM generate_series(1, $1)`,
      [count],
    );

    const sequences = rows.map((r) => parseInt(r.val, 10));

    this.logger.debug(
      `${count} séquence(s) réservée(s) : ` +
        `${sequences[0]} → ${sequences[sequences.length - 1]}`,
    );

    return sequences;
  }

  // ---------------------------------------------------------------------------
  // Formatage des identifiants
  // ---------------------------------------------------------------------------

  formaterNumeroSerie(codeModele: string, sequence: number): string {
    return `${codeModele}${String(sequence).padStart(2, '0')}`;
  }

  formaterNumeroLot(codeModele: string, sequence: number): string {
    return `LOT-${codeModele}-${String(sequence).padStart(2, '0')}`;
  }

  normaliserCodeModele(modele: string | null | undefined): string {
    const nomNormalise = (modele ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z]+/g, ' ')
      .trim();

    if (!nomNormalise) {
      throw new BadRequestException(
        'Le modèle du produit est requis pour générer ses numéros courts.',
      );
    }
    if (/\bPETIT(?:E)?\b/.test(nomNormalise)) return 'PM';
    if (/\bMOYEN(?:NE)?\b/.test(nomNormalise)) return 'MM';
    if (/^[A-Z]{2,4}$/.test(nomNormalise)) return nomNormalise;

    const mots = nomNormalise.split(/\s+/);
    const code = (mots.length === 1
      ? mots[0].slice(0, 2)
      : mots.map((mot) => mot[0]).join('')
    ).slice(0, 4);
    return code || nomNormalise.slice(0, 4);
  }

  /**
   * Normalise le code entreprise : majuscules, suppression des caractères
   * non alphanumériques, troncature à 10 caractères.
   */
  normaliserCodeEntreprise(code: string): string {
    return (
      code
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .substring(0, 10) || 'PHAOS'
    );
  }

  // ---------------------------------------------------------------------------
  // Méthodes utilitaires privées
  // ---------------------------------------------------------------------------

  /**
   * Regroupe les produits par leur signature technique.
   * Retourne un objet { [signature]: ProduitParseDto[] }.
   */
  private grouperParSignature(
    produits: ProduitParseDto[],
  ): Record<string, ProduitParseDto[]> {
    const groupes: Record<string, ProduitParseDto[]> = {};
    for (const produit of produits) {
      const sig = this.calculerSignature(produit);
      if (!groupes[sig]) groupes[sig] = [];
      groupes[sig].push(produit);
    }
    return groupes;
  }
}
