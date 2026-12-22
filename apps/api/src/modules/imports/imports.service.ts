import {
  Injectable,
  Logger,
  UnsupportedMediaTypeException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { normaliserTelephoneMadagascar } from '../../common/utils/telephone-madagascar';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { normaliserSymboleSexe } from '../../common/utils/normaliser-sexe';
import { LotImport, StatutLotImport } from './entities/lot-import.entity';
import {
  AspectsTechniquesProduit,
  Produit,
  StatutStock,
} from '../products/entities/produit.entity';
import {
  Beneficiaire,
  CanalMenage,
  StatutAchatMenage,
} from '../beneficiaires/entities/beneficiaire.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Projet } from '../projets/entities/projet.entity';
import { ExcelParserService } from './excel-parser.service';
import { ResultatParseDto } from './dto/resultat-parse.dto';
import { ProduitParseDto } from './dto/produit-parse.dto';
import { UpdateImportRowDto } from './dto/update-import-row.dto';
import {
  MenageParseDto,
  ResultatImportMenageDto,
} from './dto/import-excel-menage.dto';
import {
  SerialLotGeneratorService,
  ProduitEnrichi,
  ResultatEnrichissement,
} from './serial-lot-generator.service';
import {
  ControleConformiteService,
  RapportConformiteLot,
  ResultatControleLigne,
} from './controle-conformite.service';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import { TiersDolibarrService } from '../dolibarr/application/tiers-dolibarr.service';
import { AbonnementsService } from '../abonnements/abonnements/abonnements.service';
import { Abonnement } from '../abonnements/entities/abonnement.entity';
import { RolesService } from '../identity/roles/roles.service';
import { PasswordHasherService } from '../../infrastructure/security/password-hasher.service';
import { PasswordGeneratorService } from '../../infrastructure/security/password-generator.service';
import { Organization } from '../organizations/entities/organization.entity';
import { MinistryProfile } from '../organizations/entities/ministry-profile.entity';
import { DonorProfile } from '../organizations/entities/donor-profile.entity';
import { User } from '../identity/users/entities/user.entity';
import { UserSession } from '../identity/sessions/entities/user-session.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { ENTREPOT_DEFAUT_ID } from '../entrepots/entities/entrepot.entity';
import { OrganizationType, RoleName } from '../../common/enums';
import {
  champsManquantsClient,
  valeursClient,
} from './clients-anomalies.service';
import {
  champsManquantsProduit,
  designationLotProduits,
  ProduitsAnomaliesService,
} from './produits-anomalies.service';
import { champsManquantsMenage } from '../beneficiaires/menages-anomalies.service';
import { ProductsService } from '../products/products.service';
import {
  EVENEMENT_DONNEES_MANQUANTES,
  rapportDonneesManquantes,
  type ElementDonneesManquantes,
  type RapportDonneesManquantes,
} from '../alertes/donnees-manquantes-import';

/**
 * Tronque une valeur texte à la longueur maximale d'une colonne PostgreSQL
 * afin qu'une cellule Excel anormalement longue ne fasse pas échouer l'import.
 */
/** Téléphone au format malgache « 03X XX XXX XX » quand il est reconnu. */
function telephoneFormate(
  valeur: string | null | undefined,
): string | null {
  return tronquer(normaliserTelephoneMadagascar(valeur).valeur, 50);
}

function tronquer(
  valeur: string | null | undefined,
  longueur: number,
): string | null {
  if (valeur === null || valeur === undefined) return null;
  const texte = String(valeur);
  return texte.length > longueur ? texte.slice(0, longueur) : texte;
}

/**
 * Aspects techniques d'un produit importé. Un champ absent du fichier reste
 * vide (il n'interrompt plus l'import) : il est signalé dans les anomalies
 * « données manquantes » avec le produit concerné.
 */
function creerAspectsTechniques(
  produit: ProduitParseDto,
): AspectsTechniquesProduit {
  return {
    type_foyer: produit.type_foyer ?? '',
    materiaux_utilises: produit.materiaux_utilises ?? '',
    modeles_disponibles: produit.modeles_disponibles ?? produit.modele ?? '',
    masse_foyer: produit.masse_foyer ?? null,
    dimensions_principales: produit.dimensions_principales ?? null,
    performance_bois_de_feu: produit.performance_bois_de_feu ?? null,
    performance_charbon_de_bois:
      produit.performance_charbon_de_bois ?? null,
    durabilite: produit.durabilite ?? null,
    capacite_de_production_par_atelier:
      produit.capacite_de_production_par_atelier ?? null,
    capacite_totale_de_production:
      produit.capacite_totale_de_production ?? null,
    capacite_de_stockage: produit.capacite_de_stockage ?? null,
    conformite: produit.conformite || 'Non renseignée',
    norme_reference: produit.norme_reference ?? null,
  };
}

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  /** Types MIME autorisés pour l'import */
  static readonly ALLOWED_MIME_TYPES: string[] = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel',                                           // .xls
    'text/csv',
    'application/csv',
    'text/plain',                                                          // .csv (certains OS)
  ];

  /** Extensions de fichier autorisées */
  static readonly ALLOWED_EXTENSIONS: string[] = ['.xlsx', '.xls', '.csv'];

  constructor(
    @InjectRepository(LotImport)
    private readonly lotImportRepository: Repository<LotImport>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(Beneficiaire)
    private readonly beneficiaireRepository: Repository<Beneficiaire>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(Projet)
    private readonly projetRepository: Repository<Projet>,
    private readonly dataSource: DataSource,
    private readonly excelParserService: ExcelParserService,
    private readonly serialLotGeneratorService: SerialLotGeneratorService,
    private readonly controleConformiteService: ControleConformiteService,
    private readonly dolibarrService: DolibarrService,
    @Optional()
    private readonly tiersDolibarrService?: TiersDolibarrService,
    @Optional()
    private readonly abonnementsService?: AbonnementsService,
    @Optional()
    private readonly rolesService?: RolesService,
    @Optional()
    private readonly passwordHasher?: PasswordHasherService,
    @Optional()
    private readonly passwordGenerator?: PasswordGeneratorService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
    @Optional()
    private readonly produitsAnomaliesService?: ProduitsAnomaliesService,
    @Optional()
    private readonly productsService?: ProductsService,
  ) {}

  /** Diffuse le rapport des données manquantes (alerte superadmin) s'il y en a. */
  private signalerDonneesManquantes(rapport: RapportDonneesManquantes): void {
    if (rapport.elements.length === 0) return;
    this.logger.warn(
      `[IMPORT ${rapport.categorie}] ${rapport.elements.length} élément(s) avec données manquantes (lot ${rapport.import_id}).`,
    );
    this.eventEmitter?.emit(EVENEMENT_DONNEES_MANQUANTES, rapport);
  }

  // ---------------------------------------------------------------------------
  // Méthodes utilitaires
  // ---------------------------------------------------------------------------

  /**
   * Calcule l'empreinte SHA-256 (hex, 64 caractères) du buffer du fichier.
   */
  calculerEmpreinte(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Vérifie si un LotImport avec la même empreinte existe déjà en base.
   * Retourne le plus récent, ou null si aucun doublon.
   */
  async verifierDoublon(empreinte: string): Promise<LotImport | null> {
    return this.lotImportRepository.findOne({
      where: { empreinte_fichier: empreinte },
      order: { date_creation: 'DESC' },
    });
  }

  async listerImports(): Promise<
    Array<LotImport & { type_import: 'produits' | 'menages' }>
  > {
    const [lots, menageLots] = await Promise.all([
      this.lotImportRepository.find({ order: { date_creation: 'DESC' } }),
      this.beneficiaireRepository
        .createQueryBuilder('b')
        .select('DISTINCT b.lot_import_id', 'lot_import_id')
        .where('b.lot_import_id IS NOT NULL')
        .getRawMany<{ lot_import_id: string }>(),
    ]);

    const menageLotIds = new Set(menageLots.map((r) => r.lot_import_id));
    return lots.map((lot) =>
      Object.assign(lot, {
        type_import: (menageLotIds.has(lot.id) ? 'menages' : 'produits') as
          | 'produits'
          | 'menages',
      }),
    );
  }

  /**
   * Valide le type MIME et l'extension du fichier uploadé.
   * Lance UnsupportedMediaTypeException si le format n'est pas autorisé.
   */
  validerTypeFichier(nomFichier: string, mimeType: string): void {
    const ext = '.' + (nomFichier.split('.').pop() ?? '').toLowerCase();
    const extAutorisee = ImportsService.ALLOWED_EXTENSIONS.includes(ext);
    const mimeAutorise = ImportsService.ALLOWED_MIME_TYPES.includes(mimeType);

    if (!extAutorisee || !mimeAutorise) {
      throw new UnsupportedMediaTypeException(
        `Format de fichier non autorisé. ` +
          `Extensions acceptées : ${ImportsService.ALLOWED_EXTENSIONS.join(', ')}. ` +
          `Type MIME reçu : "${mimeType}".`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Traitement principal — Upload & historisation (Tâche 2.2)
  // ---------------------------------------------------------------------------

  /**
   * Traite le fichier uploadé :
   *  1. Calcule l'empreinte SHA-256.
   *  2. Détecte les doublons (avertissement uniquement — un nouveau LotImport est quand même créé).
   *  3. Insère immédiatement une entrée LotImport avec statut 'en_cours'.
   *
   * @param nomFichier  Nom original du fichier (file.originalname).
   * @param buffer      Contenu binaire du fichier en mémoire (file.buffer).
   */
  async traiterFichierImport(
    nomFichier: string,
    buffer: Buffer,
  ): Promise<{
    lotImport: LotImport;
    empreinte: string;
    estDoublon: boolean;
    lotImportExistant?: LotImport;
  }> {
    // 1. Empreinte SHA-256
    const empreinte = this.calculerEmpreinte(buffer);
    this.logger.log(
      `Empreinte SHA-256 calculée : ${empreinte} pour le fichier "${nomFichier}"`,
    );

    // 2. Détection de doublon
    const lotImportExistant = await this.verifierDoublon(empreinte);
    const estDoublon = !!lotImportExistant;

    if (estDoublon && lotImportExistant) {
      this.logger.warn(
        `⚠️ Doublon détecté : le fichier "${nomFichier}" a la même empreinte ` +
          `que l'import du ${lotImportExistant.date_creation.toISOString()} ` +
          `(ID: ${lotImportExistant.id}). Un nouvel enregistrement est quand même créé.`,
      );
    }

    // 3. Insertion de la nouvelle ligne d'historique
    const lotImport = this.lotImportRepository.create({
      nom_fichier: nomFichier,
      empreinte_fichier: empreinte,
      nombre_lignes: 0,                   // sera mis à jour après le parsing
      statut: StatutLotImport.EN_COURS,
    });

    const saved = await this.lotImportRepository.save(lotImport);
    this.logger.log(
      `LotImport enregistré : ID=${saved.id}, statut=${saved.statut}, ` +
        `fichier="${saved.nom_fichier}"`,
    );

    return {
      lotImport: saved,
      empreinte,
      estDoublon,
      lotImportExistant: estDoublon ? (lotImportExistant ?? undefined) : undefined,
    };
  }

  // ---------------------------------------------------------------------------
  // Parsing & normalisation (Tâche 2.3)
  // ---------------------------------------------------------------------------

  /**
   * Lance le parsing du fichier Excel / CSV via ExcelParserService,
   * puis met à jour le champ `nombre_lignes` sur l'enregistrement LotImport.
   *
   * @param lotImportId  UUID de l'entrée LotImport déjà créée.
   * @param buffer       Buffer binaire du fichier.
   * @returns ResultatParseDto contenant les produits normalisés et les lignes en erreur.
   */
  async parserEtMettreAJourLignes(
    lotImportId: string,
    buffer: Buffer,
  ): Promise<ResultatParseDto> {
    // 1. Parsing du fichier
    const resultat = await this.excelParserService.mapperColonnes(buffer);

    // 2. Mise à jour de nombre_lignes sur le LotImport
    await this.lotImportRepository.update(
      { id: lotImportId },
      { nombre_lignes: resultat.total_lignes },
    );

    this.logger.log(
      `LotImport ID=${lotImportId} mis à jour : ` +
        `nombre_lignes=${resultat.total_lignes} ` +
        `(${resultat.lignes_valides} valides, ${resultat.lignes_invalides} rejetées)`,
    );

    return resultat;
  }

  // ---------------------------------------------------------------------------
  // Attribution des numéros de série et codes de lot (Tâche 2.4)
  // ---------------------------------------------------------------------------

  /**
   * Attribue à chaque produit normalisé un numéro de série unique (PHS-...)
   * et une référence de lot (LOT-...) en appelant SerialLotGeneratorService.
   *
   * Les séquences sont réservées atomiquement côté PostgreSQL pour éviter
   * toute collision avec des imports simultanés ou des produits existants.
   *
   * @param produits        Produits normalisés issus de parserEtMettreAJourLignes().
   * @param codeEntreprise  Code court de l'entreprise (ex: "FBA").
   * @param idEntreprise    UUID de l'entreprise (facultatif, pour rattachement des lots).
   * @returns               Résultat d'enrichissement avec produits enrichis + stats lots.
   */
  async attribuerNumerosSerie(
    produits: import('./dto/produit-parse.dto').ProduitParseDto[],
    codeEntreprise: string,
    idEntreprise?: string,
  ): Promise<ResultatEnrichissement> {
    this.logger.log(
      `Démarrage attribution numéros de série pour ${produits.length} produit(s), ` +
        `entreprise="${codeEntreprise}"`,
    );

    const resultat = await this.serialLotGeneratorService.enrichirProduits(
      produits,
      codeEntreprise,
      idEntreprise,
    );

    this.logger.log(
      `Attribution terminée : ${resultat.produits.length} numéro(s) attribué(s), ` +
        `${resultat.lots_crees} lot(s) créé(s), ${resultat.lots_reutilises} réutilisé(s)`,
    );

    return resultat;
  }

  /**
   * Pipeline complet d'enrichissement après upload :
   *   1. Parse le fichier (Tâche 2.3)
   *   2. Met à jour nombre_lignes sur LotImport
   *   3. Attribue numéros de série et codes de lot (Tâche 2.4)
   *
   * @param lotImportId     UUID du LotImport déjà créé.
   * @param buffer          Buffer binaire du fichier.
   * @param codeEntreprise  Code court de l'entreprise.
   * @param idEntreprise    UUID de l'entreprise (facultatif).
   */
  async parserEtEnrichir(
    lotImportId: string,
    buffer: Buffer,
    codeEntreprise: string,
    idEntreprise?: string,
  ): Promise<{
    parse: ResultatParseDto;
    enrichissement: ResultatEnrichissement;
    produitsEnrichis: ProduitEnrichi[];
  }> {
    // Étape 2.3 — Parsing + mise à jour nombre_lignes
    const parse = await this.parserEtMettreAJourLignes(lotImportId, buffer);

    // Étape 2.4 — Attribution numéros de série + codes de lot
    const enrichissement = await this.attribuerNumerosSerie(
      parse.produits,
      codeEntreprise,
      idEntreprise,
    );

    return {
      parse,
      enrichissement,
      produitsEnrichis: enrichissement.produits,
    };
  }

  // ---------------------------------------------------------------------------
  // Contrôle automatique de conformité & calcul du score de risque (Tâche 2.5)
  // ---------------------------------------------------------------------------

  /**
   * Évalue la conformité d'une liste de produits et génère le rapport synthétique du lot (Tâche 2.5).
   *
   * @param produits Produits enrichis de numéros de série et lots.
   * @returns Rapport de conformité synthétique avec dérives, taux et scores de risque.
   */
  evaluerConformiteLot(
    produits: ProduitEnrichi[],
  ): RapportConformiteLot<ProduitEnrichi> {
    this.logger.log(
      `Soumission de ${produits.length} produit(s) au moteur de contrôle de conformité`,
    );

    const rapport = this.controleConformiteService.controlerLot(produits);

    this.logger.log(
      `Rapport de conformité généré : ${rapport.nb_conformes} conforme(s), ` +
        `${rapport.nb_non_conformes_mineur} mineur(s), ${rapport.nb_non_conformes_majeur} majeur(s) ` +
        `— Statut global: ${rapport.statut_global}`,
    );

    return rapport;
  }

  /**
   * Pipeline d'importation complet de bout en bout (Tâches 2.2 à 2.5) :
   *   1. Parse et normalise les lignes du fichier Excel/CSV (Tâche 2.3)
   *   2. Met à jour le nombre de lignes sur LotImport
   *   3. Attribue les numéros de série et codes de lot sans collision (Tâche 2.4)
   *   4. Exécute le contrôle automatique de conformité et calcul de risque (Tâche 2.5)
   *
   * @param lotImportId    UUID du LotImport existant.
   * @param buffer         Buffer binaire du fichier.
   * @param codeEntreprise Code de l'entreprise importatrice.
   * @param idEntreprise   UUID de l'entreprise (facultatif).
   */
  async previsualiserImportProduits(
    nomFichier: string,
    buffer: Buffer,
    codeEntreprise = 'PHAOS',
  ) {
    const parse = await this.excelParserService.mapperColonnes(buffer);
    const produitsValides = parse.produits;

    const codeEnt = (codeEntreprise || 'PHAOS').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'PHAOS';
    const lignesParModele = new Map<
      string,
      Array<{ ligne: ProduitParseDto; unites: ProduitParseDto[] }>
    >();
    for (const ligne of produitsValides) {
      const codeModele = this.serialLotGeneratorService.normaliserCodeModele(
        ligne.modeles_disponibles ?? ligne.modele,
      );
      const quantite = ligne.quantite ?? 1;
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

    const sequencesParModele = new Map<
      string,
      { numerosSerie: number[]; numerosLot: number[] }
    >();
    for (const [codeModele, lignes] of lignesParModele) {
      const nombreUnites = lignes.reduce(
        (total, entree) => total + entree.unites.length,
        0,
      );
      sequencesParModele.set(
        codeModele,
        await this.serialLotGeneratorService.reserverIdentifiantsModele(
          codeModele,
          nombreUnites,
          lignes.length,
        ),
      );
    }

    const produitsEnrichis: Array<
      ProduitParseDto & {
        numero_serie_genere: string;
        reference_lot_generee: string;
      }
    > = [];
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
            `Séquence de lot manquante pour le modèle "${codeModele}".`,
          );
        }
        const numeroLot = this.serialLotGeneratorService.formaterNumeroLot(
          codeModele,
          sequenceLot,
        );

        for (const unite of unites) {
          const sequenceSerie = sequences.numerosSerie[indexSerie++];
          if (sequenceSerie === undefined) {
            throw new Error(
              `Séquence de série manquante pour le modèle "${codeModele}".`,
            );
          }
          produitsEnrichis.push({
            ...unite,
            numero_serie_genere:
              this.serialLotGeneratorService.formaterNumeroSerie(
                codeModele,
                sequenceSerie,
              ),
            reference_lot_generee: numeroLot,
            entreprise: unite.entreprise || codeEnt,
            quantite: 1,
            unites: 1,
          });
        }
      }
    }

    const conformite = this.evaluerConformiteLot(produitsEnrichis as unknown as ProduitEnrichi[]);
    const produitsPersistees = await this.dataSource.transaction(
      async (manager) => {
        const lotImportRepo = manager.getRepository(LotImport);
        const lotProduitRepo = manager.getRepository(LotProduit);
        const produitRepo = manager.getRepository(Produit);
        const lotImport = await lotImportRepo.save(
          lotImportRepo.create({
            nom_fichier: nomFichier,
            empreinte_fichier: this.calculerEmpreinte(buffer),
            nombre_lignes: parse.total_lignes,
            statut: StatutLotImport.EN_COURS,
          }),
        );
        const lotsParCode = new Map<string, LotProduit>();
        const produitsParSerie = new Map<string, Produit>();

        for (const {
          produit,
          statut_conformite,
          score_risque,
          motifs,
        } of conformite.details) {
          const codeLot = produit.reference_lot_generee;
          let lotProduit = lotsParCode.get(codeLot);
          if (!lotProduit) {
            lotProduit =
              (await lotProduitRepo.findOne({ where: { code_lot: codeLot } })) ??
              (await lotProduitRepo.save(
                lotProduitRepo.create({
                  code_lot: codeLot,
                  signature_caracteristiques:
                    this.serialLotGeneratorService.calculerSignature(produit),
                }),
              ));
            lotsParCode.set(codeLot, lotProduit);
          }

          const enregistrement = await produitRepo.save(
            produitRepo.create({
              numero_serie: produit.numero_serie_genere,
              id_produit: produit.numero_serie_genere.split('-').pop(),
              entreprise: produit.entreprise || codeEnt,
              reference_lot: codeLot,
              lot_produit_id: lotProduit.id,
              lot_import_id: lotImport.id,
              modele: produit.modele,
              categorie: produit.categorie,
              combustible: produit.combustible,
              materiau: produit.materiau,
              prix_indicatif: produit.prix_indicatif,
              masse: produit.masse,
              rendement: produit.rendement,
              economie_combustible: produit.economie_combustible,
              dimensions: produit.dimensions,
              conformite: produit.conformite || 'Non renseignée',
              norme_reference: produit.norme_reference ?? null,
              aspects_techniques: creerAspectsTechniques(produit),
              chambre_combustion: produit.chambre_combustion,
              epaisseur_insert: produit.epaisseur_insert,
              epaisseur_coque: produit.epaisseur_coque,
              hauteur_pose_marmite: produit.hauteur_pose_marmite,
              duree_vie: produit.duree_vie,
              unites: 1,
              statut_conformite,
              statut_stock: StatutStock.EN_ATTENTE,
              entrepot_id: ENTREPOT_DEFAUT_ID,
              score_risque,
              motifs_non_conformite: motifs,
              id_produit_dolibarr: null,
            }),
          );
          produitsParSerie.set(enregistrement.numero_serie, enregistrement);
        }

        return {
          lotImportId: lotImport.id,
          produitsParSerie,
          lotProduitIds: [...lotsParCode.values()].map((l) => l.id),
        };
      },
    );

    // Données manquantes : une anomalie par ligne du fichier (lot), et une
    // alerte qui nomme chaque produit concerné.
    await this.produitsAnomaliesService?.synchroniserLots(
      produitsPersistees.lotProduitIds,
    );
    const produitsParLot = new Map<string, Produit[]>();
    for (const p of produitsPersistees.produitsParSerie.values()) {
      const cle = p.lot_produit_id ?? p.reference_lot ?? p.id;
      produitsParLot.set(cle, [...(produitsParLot.get(cle) ?? []), p]);
    }
    const rapportManquants = rapportDonneesManquantes(
      {
        categorie: 'PRODUITS',
        import_id: produitsPersistees.lotImportId,
        nom_fichier: nomFichier,
        total_elements: produitsParLot.size,
      },
      [...produitsParLot.values()].map((lot) => ({
        reference: designationLotProduits(lot),
        champs: [...new Set(lot.flatMap((p) => champsManquantsProduit(p)))],
      })),
    );
    this.signalerDonneesManquantes(rapportManquants);

    return {
      nom_fichier: nomFichier,
      donnees_manquantes: rapportManquants.elements,
      total_lignes: parse.total_lignes,
      lignes_valides: parse.lignes_valides,
      lignes_invalides: parse.lignes_invalides,
      erreurs: parse.erreurs,
      conformite: {
        total_produits: conformite.total_produits,
        nb_conformes: conformite.nb_conformes,
        nb_non_conformes_mineur: conformite.nb_non_conformes_mineur,
        nb_non_conformes_majeur: conformite.nb_non_conformes_majeur,
      },
      produits: conformite.details.map(
        ({ produit, statut_conformite, score_risque, motifs }) => {
          const enregistrement = produitsPersistees.produitsParSerie.get(
            produit.numero_serie_genere,
          );
          if (!enregistrement) {
            throw new Error(
              `Produit importé "${produit.numero_serie_genere}" non persisté.`,
            );
          }
          return {
            id: enregistrement.id,
            lot_import_id: produitsPersistees.lotImportId,
            numero_serie: produit.numero_serie_genere,
            numero_lot: produit.reference_lot_generee,
            entreprise: produit.entreprise || codeEnt,
            aspects_techniques: creerAspectsTechniques(produit),
            conformite: produit.conformite,
            categorie: produit.categorie,
            modele: produit.modele,
            combustible: produit.combustible,
            materiau: produit.materiau,
            prix_indicatif: produit.prix_indicatif,
            masse: produit.masse,
            rendement: produit.rendement,
            economie_combustible: produit.economie_combustible,
            dimensions: produit.dimensions,
            chambre_combustion: produit.chambre_combustion,
            epaisseur_insert: produit.epaisseur_insert,
            epaisseur_coque: produit.epaisseur_coque,
            hauteur_pose_marmite: produit.hauteur_pose_marmite,
            duree_vie: produit.duree_vie,
            norme_reference: produit.norme_reference,
            unites: 1,
            statut_conformite,
            score_risque,
            motifs_non_conformite: motifs,
            code_qr: null,
            statut_qr: 'non_genere' as const,
          };
        },
      ),
    };
  }

  async executerPipelineImport(
    lotImportId: string,
    buffer: Buffer,
    codeEntreprise: string,
    idEntreprise?: string,
  ): Promise<{
    parse: ResultatParseDto;
    enrichissement: ResultatEnrichissement;
    conformite: RapportConformiteLot<ProduitEnrichi>;
  }> {
    // Étape 2.3 & 2.4 : Parsing et enrichissement séquentiel
    const { parse, enrichissement, produitsEnrichis } = await this.parserEtEnrichir(
      lotImportId,
      buffer,
      codeEntreprise,
      idEntreprise,
    );

    // Étape 2.5 : Contrôle automatique de conformité et rapport synthétique
    const conformite = this.evaluerConformiteLot(produitsEnrichis);

    return {
      parse,
      enrichissement,
      conformite,
    };
  }

  // ---------------------------------------------------------------------------
  // Édition en ligne & consultation du tableau d'import (Tâche 2.6)
  // ---------------------------------------------------------------------------

  /**
   * Met à jour une ligne du tableau d'importation sans modifier son numéro de série (Tâche 2.6).
   * Recalcule immédiatement le statut de conformité et le score de risque via ControleConformiteService.
   */
  async mettreAJourLigne(
    lotImportId: string,
    rowId: string,
    updateDto: UpdateImportRowDto,
  ): Promise<Produit> {
    const produit = await this.produitRepository.findOne({
      where: [{ id: rowId, lot_import_id: lotImportId }, { id: rowId }],
    });

    if (!produit) {
      throw new NotFoundException(`Ligne de produit introuvable (ID: ${rowId}).`);
    }

    // Mise à jour unilatérale des cellules éditables (le numéro de série reste strictement inchangé)
    if (updateDto.modele !== undefined) produit.modele = updateDto.modele;
    if (updateDto.categorie !== undefined) {
      produit.categorie = updateDto.categorie;
      // La catégorie corrigée vaut type de foyer (contrôle des données manquantes).
      if (produit.aspects_techniques) {
        produit.aspects_techniques = {
          ...produit.aspects_techniques,
          type_foyer: updateDto.categorie,
        };
      }
    }
    if (updateDto.combustible !== undefined) produit.combustible = updateDto.combustible;
    if (updateDto.materiau !== undefined) produit.materiau = updateDto.materiau;
    if (updateDto.prix_indicatif !== undefined) produit.prix_indicatif = updateDto.prix_indicatif;
    if (updateDto.masse !== undefined) produit.masse = updateDto.masse;
    if (updateDto.rendement !== undefined) produit.rendement = updateDto.rendement;
    if (updateDto.economie_combustible !== undefined) {
      produit.economie_combustible = updateDto.economie_combustible;
    }
    if (updateDto.dimensions !== undefined) produit.dimensions = updateDto.dimensions;
    if (updateDto.conformite !== undefined) {
      produit.conformite = updateDto.conformite.trim() || 'Non renseignée';
    }
    if (updateDto.chambre_combustion !== undefined) produit.chambre_combustion = updateDto.chambre_combustion;
    if (updateDto.epaisseur_insert !== undefined) produit.epaisseur_insert = updateDto.epaisseur_insert;
    if (updateDto.epaisseur_coque !== undefined) produit.epaisseur_coque = updateDto.epaisseur_coque;
    if (updateDto.hauteur_pose_marmite !== undefined) {
      produit.hauteur_pose_marmite = updateDto.hauteur_pose_marmite;
    }
    if (updateDto.duree_vie !== undefined) produit.duree_vie = updateDto.duree_vie;
    if (updateDto.norme_reference !== undefined) {
      produit.norme_reference = updateDto.norme_reference;
    }
    if (updateDto.unites !== undefined) produit.unites = 1;
    if (updateDto.reference_lot !== undefined) produit.reference_lot = updateDto.reference_lot;
    if (!produit.entrepot_id) produit.entrepot_id = ENTREPOT_DEFAUT_ID;

    // Recalcul en temps réel de la conformité et du score de risque
    const evaluation = this.controleConformiteService.evaluerLigne({
      numero_serie: produit.numero_serie,
      modele: produit.modele,
      categorie: produit.categorie || '',
      combustible: produit.combustible || '',
      materiau: produit.materiau,
      prix_indicatif: produit.prix_indicatif,
      masse: produit.masse,
      rendement: produit.rendement,
      economie_combustible: produit.economie_combustible,
      dimensions: produit.dimensions,
      reference_lot: produit.reference_lot,
      numero_ligne: 0,
    });

    produit.statut_conformite = evaluation.statut_conformite;
    produit.score_risque = evaluation.score_risque;
    produit.motifs_non_conformite = evaluation.motifs;

    const saved = await this.produitRepository.save(produit);
    if (saved.lot_produit_id) {
      await this.produitsAnomaliesService?.synchroniserLots([
        saved.lot_produit_id,
      ]);
    }
    this.logger.log(
      `Ligne mise à jour : ID=${saved.id}, Numéro de série inchangé="${saved.numero_serie}", Statut=${saved.statut_conformite}`,
    );

    return saved;
  }

  /**
   * Récupère la liste de tous les produits associés à un lot d'import (Tâche 2.6).
   */
  async obtenirProduitsParLot(lotImportId: string): Promise<Produit[]> {
    return this.produitRepository.find({
      where: { lot_import_id: lotImportId },
      order: { date_creation: 'ASC' },
    });
  }

  /**
   * Envoie vers Dolibarr les fiches produits d'un lot d'import qui n'ont pas
   * encore d'identifiant Dolibarr. Le payload Dolibarr ne contient jamais de
   * QR code : uniquement les champs et valeurs de la fiche produit.
   */
  async synchroniserProduitsDolibarr(lotImportId: string): Promise<{
    total: number;
    synchronises: number;
    ignores: number;
    succes: { numero_serie: string; id_dolibarr: string }[];
    echecs: { numero_serie: string; erreur: string }[];
  }> {
    const produits = await this.obtenirProduitsParLot(lotImportId);
    const aSynchroniser = produits.filter((produit) => !produit.id_produit_dolibarr);
    const ignores = produits.length - aSynchroniser.length;

    if (aSynchroniser.length === 0) {
      return {
        total: produits.length,
        synchronises: 0,
        ignores,
        succes: [],
        echecs: [],
      };
    }

    const resultat = await this.dolibarrService.envoyerBatchFichesProduits(
      aSynchroniser,
    );

    const succes: { numero_serie: string; id_dolibarr: string }[] = [];
    for (const envoi of resultat.succes) {
      const produit = aSynchroniser.find(
        (candidat) => candidat.numero_serie === envoi.ref,
      );
      if (!produit) continue;
      produit.id_produit_dolibarr = envoi.id_dolibarr;
      await this.produitRepository.save(produit);
      succes.push({
        numero_serie: produit.numero_serie,
        id_dolibarr: envoi.id_dolibarr,
      });
    }

    this.logger.log(
      `Synchronisation Dolibarr du lot ${lotImportId} : ` +
        `${succes.length} fiche(s) envoyée(s), ${resultat.echecs.length} échec(s), ${ignores} déjà synchronisée(s).`,
    );

    return {
      total: produits.length,
      synchronises: succes.length,
      ignores,
      succes,
      echecs: resultat.echecs,
    };
  }

  /**
   * Résout le couple Distribution / Projet ciblé par un import de ménages.
   *
   * Règles :
   * - la distribution et le projet sont obligatoires (au moins l'un des deux
   *   identifiants, l'autre est déduit) ;
   * - le projet doit être rattaché à la distribution (`projets.distribution_id`) ;
   * - une distribution sans projet est refusée, car le chaînage
   *   Ménage → Distribution → Projet → Ministère/Bailleur serait incomplet.
   */
  private async resoudreContexteMenages(options?: {
    distributionId?: string;
    projetId?: string;
  }): Promise<{ distribution: Distribution; projet: Projet }> {
    const distributionId = options?.distributionId?.trim();
    const projetId = options?.projetId?.trim();

    if (!distributionId && !projetId) {
      throw new BadRequestException(
        'Sélectionnez la distribution et le projet auxquels rattacher les ménages importés.',
      );
    }

    let distribution: Distribution | null = null;
    let projet: Projet | null = null;

    if (projetId) {
      projet = await this.projetRepository.findOne({
        where: { id: projetId },
      });
      if (!projet) {
        throw new BadRequestException(
          `Le projet "${projetId}" est introuvable.`,
        );
      }
    }

    if (distributionId) {
      distribution = await this.distributionRepository.findOne({
        where: { id: distributionId },
      });
      if (!distribution) {
        throw new BadRequestException(
          `La distribution "${distributionId}" est introuvable.`,
        );
      }
    }

    if (!projet && distribution) {
      projet = await this.projetRepository.findOne({
        where: { distribution_id: distribution.id },
        order: { date_creation: 'DESC' },
      });
      if (!projet) {
        throw new BadRequestException(
          `Aucun projet n'est rattaché à la distribution "${distribution.id}". ` +
            'Rattachez d’abord un projet à cette distribution avant d’importer les ménages.',
        );
      }
    }

    if (!distribution && projet) {
      if (!projet.distribution_id) {
        throw new BadRequestException(
          `Le projet "${projet.titre}" n'est rattaché à aucune distribution.`,
        );
      }
      distribution = await this.distributionRepository.findOne({
        where: { id: projet.distribution_id },
      });
      if (!distribution) {
        throw new BadRequestException(
          `La distribution "${projet.distribution_id}" du projet "${projet.titre}" est introuvable.`,
        );
      }
    }

    if (!projet || !distribution) {
      throw new BadRequestException(
        'Impossible de résoudre la distribution et le projet de l’import.',
      );
    }

    if (projet.distribution_id !== distribution.id) {
      throw new BadRequestException(
        `Le projet "${projet.titre}" n'est pas rattaché à la distribution sélectionnée.`,
      );
    }

    return { distribution, projet };
  }

  /**
   * Tâche 1.4 / 2.3 — Importe un fichier Excel/CSV de ménages malagasy
   * (Faritra, Distrika, Kaominina, Fokontany, N°, Numéro de série,
   * Anarana sy Fanampin'ny Loham-pianakaviana, Lahy/Vavy ou L/V, Asa fanao,
   * Laharan'ny karapanondro, Laharana telefaonina, Adiresy mazava,
   * Isan'ny ao an-trano, Lehibe, Ankizy, Sonia) au sein d'une transaction
   * TypeORM atomique.
   *
   * Chaque ligne est rattachée à la distribution et au projet ciblés
   * (`distribution_id`, `projet_id`) et hérite ainsi de leur portée
   * régionale et institutionnelle (Ministère / Bailleur).
   *
   * Dédoublonnage : numéro de série s'il existe, sinon triplet
   * (ménage, fokontany, faritra) / (ménage, village, région).
   */
  async importerFichierMenages(
    nomFichier: string,
    buffer: Buffer,
    options?: { distributionId?: string; projetId?: string },
  ): Promise<ResultatImportMenageDto> {
    const { lotImport, empreinte, estDoublon } =
      await this.traiterFichierImport(nomFichier, buffer);

    const parse = await this.excelParserService.mapperColonnesMenages(buffer);

    const stats = await this.dataSource.transaction(async (manager) => {
      const lotRepo = manager.getRepository(LotImport);
      const beneficiaireRepo = manager.getRepository(Beneficiaire);

      let menagesCrees = 0;
      let menagesLiesOuMisAJour = 0;
      const enregistres: Array<{
        menage: Beneficiaire;
        ligne: MenageParseDto;
      }> = [];
      let achatsValides = 0;
      let achatsNonValides = 0;
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('menage_numero_serie'))`);
      const maximum = await beneficiaireRepo
        .createQueryBuilder('m')
        .select(`COALESCE(MAX(CAST(SUBSTRING(m.numero_serie FROM 'MEN-([0-9]+)') AS INTEGER)), 0)`, 'maximum')
        .getRawOne<{ maximum: string }>();
      let sequence = Number(maximum?.maximum ?? 0);

      for (const ligne of parse.menages) {
        const criteres: FindOptionsWhere<Beneficiaire>[] = [];
        if (ligne.numero_serie) {
          criteres.push({ numero_serie: ligne.numero_serie });
        }
        if (ligne.menage) {
          criteres.push({
            menage: ligne.menage,
            fokontany: ligne.fokontany ?? undefined,
          });
          criteres.push({
            menage: ligne.menage,
            village: ligne.village ?? undefined,
            region: ligne.region ?? undefined,
          });
        }

        const existant = criteres.length
          ? await beneficiaireRepo.findOne({
              where: criteres,
              order: { date_creation: 'ASC' },
            })
          : null;

        if (existant) {
          this.appliquerChampsMenage(existant, ligne, lotImport.id);
          enregistres.push({
            menage: await beneficiaireRepo.save(existant),
            ligne,
          });
          menagesLiesOuMisAJour += 1;
        } else {
          sequence += 1;
          const nouveau = this.appliquerChampsMenage(
            beneficiaireRepo.create(),
            ligne,
            lotImport.id,
          );
          nouveau.numero_serie = `MEN-${String(sequence).padStart(3, '0')}`;
          nouveau.canal = CanalMenage.NON_DEFINI;
          nouveau.distribution_id = null;
          nouveau.projet_id = null;
          enregistres.push({
            menage: await beneficiaireRepo.save(nouveau),
            ligne,
          });
          menagesCrees += 1;
        }

        if (ligne.statut_achat === StatutAchatMenage.VALIDEE) {
          achatsValides += 1;
        } else {
          achatsNonValides += 1;
        }
      }

      await lotRepo.update(
        { id: lotImport.id },
        {
          nombre_lignes: parse.total_lignes,
          statut:
            parse.menages.length > 0
              ? StatutLotImport.VALIDE
              : StatutLotImport.REJETE,
        },
      );

      return {
        menagesCrees,
        menagesLiesOuMisAJour,
        achatsValides,
        achatsNonValides,
        enregistres,
      };
    });

    this.logger.log(
      `[IMPORT MÉNAGES] Lot=${lotImport.id} | Feuilles=${parse.feuilles?.length ?? 0} | ` +
        `Valides=${parse.lignes_valides} | Erreurs=${parse.lignes_invalides} | ` +
        `Créés=${stats.menagesCrees} | Liés/MAJ=${stats.menagesLiesOuMisAJour}`,
    );
    const rapportManquants = rapportDonneesManquantes(
      {
        categorie: 'MENAGES',
        import_id: lotImport.id,
        nom_fichier: lotImport.nom_fichier,
        total_elements: stats.enregistres.length,
      },
      stats.enregistres.map(({ menage, ligne }) => {
        const telephone = normaliserTelephoneMadagascar(
          menage.laharana_telefaonina ?? menage.telephone,
        );
        const nom =
          menage.anarana_sy_fanampiny_loham_pianakaviana ??
          menage.nom_chef_menage;
        return {
          reference: `${menage.numero_serie ?? 'Ménage'} · ${nom} (ligne ${ligne.ligne}${ligne.feuille ? `, feuille ${ligne.feuille}` : ''})`,
          champs: [
            ...champsManquantsMenage(menage),
            ...(!telephone.vide && !telephone.valide
              ? [`Téléphone invalide (${telephone.valeur})`]
              : []),
          ],
        };
      }),
    );

    this.eventEmitter?.emit('menages.importes', {
      import_id: lotImport.id,
      menages_crees: stats.menagesCrees,
      menages_mis_a_jour: stats.menagesLiesOuMisAJour,
      date: new Date(),
    });
    this.signalerDonneesManquantes(rapportManquants);

    return {
      type_import: 'menages',
      import_id: lotImport.id,
      nom_fichier: lotImport.nom_fichier,
      empreinte_sha256: empreinte,
      est_doublon: estDoublon,
      total_lignes: parse.total_lignes,
      lignes_valides: parse.lignes_valides,
      lignes_invalides: parse.lignes_invalides,
      menages_crees: stats.menagesCrees,
      menages_lies_ou_mis_a_jour: stats.menagesLiesOuMisAJour,
      achats_valides: stats.achatsValides,
      achats_non_valides: stats.achatsNonValides,
      types_foyer_manquants: parse.menages.filter((m) => !m.type_foyer).length,
      donnees_manquantes: rapportManquants.elements,
      feuilles_detectees: (parse.feuilles ?? []).map((feuille) => feuille.nom),
      colonnes_detectees: parse.colonnes_detectees ?? [],
      menages: parse.menages,
      erreurs: parse.erreurs,
    };
  }

  /**
   * Mappe une ligne de ménage normalisée (colonnes malagasy + libellés
   * français) vers l'entité Beneficiaire persistée.
   */
  private appliquerChampsMenage(
    cible: Beneficiaire,
    ligne: MenageParseDto,
    lotImportId: string,
  ): Beneficiaire {
    // Champs malagasy (noms de colonnes PostgreSQL conservés en malagasy)
    cible.numero_ordre = tronquer(ligne.numero_ordre, 50);
    cible.faritra = tronquer(ligne.faritra, 150);
    cible.distrika = tronquer(ligne.distrika, 150);
    cible.kaominina = tronquer(ligne.kaominina, 150);
    cible.fokontany = tronquer(ligne.fokontany, 150);
    cible.anarana_sy_fanampiny_loham_pianakaviana = tronquer(
      ligne.anarana_sy_fanampiny_loham_pianakaviana ?? ligne.nom_chef_menage,
      255,
    );
    const sexeNormalise = normaliserSymboleSexe(ligne.sexe ?? ligne.lahy_vavy);
    cible.lahy_vavy = tronquer(sexeNormalise, 30);
    cible.asa_fanao = tronquer(ligne.asa_fanao, 150);
    cible.type_foyer = tronquer(ligne.type_foyer, 150);
    // Import (ou réimport) à partir d'aujourd'hui : type de foyer contrôlé.
    cible.type_foyer_requis = true;
    cible.laharana_telefaonina = telephoneFormate(
      ligne.laharana_telefaonina ?? ligne.telephone,
    );
    cible.laharan_ny_karapanondro = tronquer(
      ligne.laharan_ny_karapanondro,
      50,
    );
    cible.adiresy_mazava = ligne.adiresy_mazava ?? null;
    cible.isan_ny_ao_an_trano = ligne.isan_ny_ao_an_trano ?? null;
    cible.lehibe = ligne.lehibe ?? null;
    cible.ankizy = ligne.ankizy ?? null;
    cible.sonia = ligne.sonia ?? null;

    // Champs français historiques / de compatibilité (section Ménages)
    cible.nom_chef_menage = tronquer(
      ligne.nom_chef_menage || ligne.nom,
      150,
    ) as string;
    cible.nom = tronquer(ligne.nom, 150);
    cible.entreprise = tronquer(ligne.entreprise, 120);
    cible.telephone = telephoneFormate(
      ligne.telephone ?? ligne.laharana_telefaonina,
    );
    cible.village = tronquer(ligne.village ?? ligne.fokontany, 150);
    cible.region = tronquer(ligne.region ?? ligne.faritra, 150);
    cible.district = tronquer(ligne.district ?? ligne.distrika, 150);
    cible.commune = tronquer(ligne.commune ?? ligne.kaominina, 150);
    cible.menage = tronquer(ligne.menage, 150);
    cible.sexe = tronquer(sexeNormalise, 30);
    cible.situation_professionnelle = tronquer(
      ligne.situation_professionnelle ?? ligne.asa_fanao,
      150,
    );
    cible.cin = tronquer(ligne.cin ?? ligne.laharan_ny_karapanondro, 50);
    cible.adresse = ligne.adresse ?? ligne.adiresy_mazava ?? null;
    cible.nombre_personnes =
      ligne.nombre_personnes ?? ligne.isan_ny_ao_an_trano ?? null;
    cible.nombre_adultes = ligne.nombre_adultes ?? ligne.lehibe ?? null;
    cible.nombre_enfants = ligne.nombre_enfants ?? ligne.ankizy ?? null;
    cible.achat_validee = ligne.achat_validee;
    cible.statut_achat = ligne.statut_achat;
    cible.lot_import_id = lotImportId;

    return cible;
  }

  async listerMenages(): Promise<Beneficiaire[]> {
    const menages = await this.beneficiaireRepository.find({
      relations: {
        distribution: true,
        projet: {
          ministere: true,
          bailleur: true,
        },
      },
      order: { date_creation: 'DESC' },
    });
    for (const menage of menages) {
      const sexeNormalise = normaliserSymboleSexe(
        menage.sexe ?? menage.lahy_vavy,
      );
      if (sexeNormalise) {
        menage.sexe = sexeNormalise;
        menage.lahy_vavy = sexeNormalise;
      }
    }
    return menages;
  }

  /**
   * Supprime un import Excel (Ménages ou Produits) et les entités rattachées à ce lot
   * dans une transaction atomique.
   */
  async supprimerImport(importId: string): Promise<{
    import_id: string;
    nom_fichier: string;
    type_import: 'produits' | 'menages';
    menages_supprimes: number;
    produits_supprimes: number;
  }> {
    const lotImport = await this.lotImportRepository.findOne({
      where: { id: importId },
    });
    if (!lotImport) {
      throw new NotFoundException(`Import "${importId}" introuvable.`);
    }

    // Lot de produits : même suppression complète que depuis la page Produits
    // (ventes, distributions, QR codes, SAV, fiches Dolibarr) ; les ménages
    // servis avec ces produits reprennent leur statut initial.
    const nombreProduits = await this.produitRepository.count({
      where: { lot_import_id: importId },
    });
    if (nombreProduits > 0 && this.productsService) {
      const suppression =
        await this.productsService.supprimerProduitsImportes(importId);
      this.logger.log(
        `[SUPPRESSION IMPORT] Lot=${importId} (${lotImport.nom_fichier}) | Produits supprimés=${suppression.produits_supprimes}`,
      );
      return {
        import_id: importId,
        nom_fichier: lotImport.nom_fichier,
        type_import: 'produits',
        menages_supprimes: 0,
        produits_supprimes: suppression.produits_supprimes,
      };
    }

    // Éléments supprimés : leurs anomalies « données manquantes » sont résolues.
    const menageIds = (
      await this.beneficiaireRepository.find({
        where: { lot_import_id: importId },
        select: { id: true },
      })
    ).map((m) => m.id);
    const lotProduitIds = [
      ...new Set(
        (
          await this.produitRepository.find({
            where: { lot_import_id: importId },
            select: { id: true, lot_produit_id: true },
          })
        )
          .map((p) => p.lot_produit_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const resultat = await this.dataSource.transaction(async (manager) => {
      const beneficiaireRepo = manager.getRepository(Beneficiaire);
      const produitRepo = manager.getRepository(Produit);
      const lotRepo = manager.getRepository(LotImport);

      const delMenages = await beneficiaireRepo.delete({
        lot_import_id: importId,
      });
      const delProduits = await produitRepo.delete({
        lot_import_id: importId,
      });
      await lotRepo.delete({ id: importId });

      const menagesSupprimes = delMenages.affected ?? 0;
      const produitsSupprimes = delProduits.affected ?? 0;

      return {
        menagesSupprimes,
        produitsSupprimes,
        typeImport:
          menagesSupprimes > 0 ? ('menages' as const) : ('produits' as const),
      };
    });

    await this.produitsAnomaliesService?.synchroniserLots(lotProduitIds);
    this.eventEmitter?.emit('imports.supprimes', { menage_ids: menageIds });

    this.logger.log(
      `[SUPPRESSION IMPORT] Lot=${importId} (${lotImport.nom_fichier}) | Ménages supprimés=${resultat.menagesSupprimes} | Produits supprimés=${resultat.produitsSupprimes}`,
    );

    return {
      import_id: importId,
      nom_fichier: lotImport.nom_fichier,
      type_import: resultat.typeImport,
      menages_supprimes: resultat.menagesSupprimes,
      produits_supprimes: resultat.produitsSupprimes,
    };
  }

  // ---------------------------------------------------------------------------
  // Tâche 2.2A — Import de comptes clients (Bailleur / Ministère) & Dolibarr
  // ---------------------------------------------------------------------------

  private normaliserEnteteClient(valeur: unknown): string {
    return String(valeur ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  private extraireTexteCellule(cell: ExcelJS.Cell): string {
    const raw = cell.value;
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'string') return raw.replace(/^mailto:/i, '').trim();
    if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw).trim();
    if (raw instanceof Date) return raw.toISOString();
    if (typeof raw === 'object') {
      const obj = raw as unknown as Record<string, unknown>;
      if (Array.isArray(obj.richText)) {
        return obj.richText
          .map((part) => (part && typeof part === 'object' ? String((part as Record<string, unknown>).text ?? '') : ''))
          .join('')
          .replace(/^mailto:/i, '')
          .trim();
      }
      if (typeof obj.text === 'string') {
        return obj.text.replace(/^mailto:/i, '').trim();
      }
      if (typeof obj.hyperlink === 'string') {
        return obj.hyperlink.replace(/^mailto:/i, '').trim();
      }
      if (obj.result !== undefined && obj.result !== null) {
        return String(obj.result).replace(/^mailto:/i, '').trim();
      }
    }
    return String(cell.text ?? '').replace(/^mailto:/i, '').trim();
  }

  private async lireLignesTableurClients(
    nomFichier: string,
    buffer: Buffer,
  ): Promise<Record<string, string>[]> {
    const workbook = new ExcelJS.Workbook();
    if (nomFichier.toLowerCase().endsWith('.csv')) {
      const texte = buffer.toString('utf8');
      const premiereLigne = texte.split(/\r?\n/)[0] ?? '';
      const delimiter =
        premiereLigne.includes(';') && !premiereLigne.includes(',') ? ';' : ',';
      await workbook.csv.read(Readable.from(buffer), {
        parserOptions: { delimiter },
      });
    } else {
      await workbook.xlsx.load(buffer as never);
    }

    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    const headerRow = sheet.getRow(1);
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber] = this.normaliserEnteteClient(
        this.extraireTexteCellule(cell),
      );
    });

    const rows: Record<string, string>[] = [];
    for (let rowIndex = 2; rowIndex <= sheet.rowCount; rowIndex++) {
      const row = sheet.getRow(rowIndex);
      const record: Record<string, string> = {};
      let hasValue = false;

      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const key = headers[colNumber];
        if (!key) return;
        const val = this.extraireTexteCellule(cell);
        if (val) {
          record[key] = val;
          hasValue = true;
        }
      });

      if (hasValue) rows.push(record);
    }
    return rows;
  }

  private extraireChampClient(
    row: Record<string, string>,
    aliases: string[],
  ): string {
    for (const alias of aliases) {
      // Espaces superflus retirés (« Ministère  de l'eau » → « Ministère de l'eau »).
      if (row[alias]?.trim()) return row[alias].trim().replace(/\s+/g, ' ');
    }
    return '';
  }

  private resoudreTypeClientInstitutionnel(): 'MINISTERE' {
    // Les comptes institutionnels importés sont toujours des ministères :
    // le rôle BAILLEUR a été retiré de l'application Web.
    return 'MINISTERE';
  }

  /**
   * Importe un fichier Excel/CSV de clients institutionnels (Bailleur / Ministère),
   * crée l'organisation, le compte utilisateur actif avec abonnement initial dans
   * une transaction TypeORM, et synchronise vers Dolibarr pour récupérer l'ID unique.
   * Les champs nom_projet et regions restent libres/vides jusqu'au rattachement d'un projet.
   */
  async importerClientsInstitutionnels(
    nomFichier: string,
    buffer: Buffer,
    _options?: { typeClient?: 'MINISTERE' },
  ) {
    const empreinte = this.calculerEmpreinte(buffer);
    const lignes = await this.lireLignesTableurClients(nomFichier, buffer);
    if (lignes.length === 0) {
      throw new BadRequestException(
        'Le fichier ne contient aucune ligne exploitable.',
      );
    }

    const roleMinistere = this.rolesService
      ? await this.rolesService.findByName(RoleName.MINISTERE)
      : null;

    if (!roleMinistere) {
      throw new BadRequestException(
        'Le rôle MINISTERE doit être configuré pour importer des comptes institutionnels.',
      );
    }

    const erreurs: { ligne: number; motif: string; email?: string; nom?: string }[] = [];
    const crees: {
      organization_id: string;
      user_id: string;
      type: 'MINISTERE';
      nom: string;
      nom_responsable: string;
      email: string;
      dolibarr_tiers_id: string | null;
      nom_projet: string | null;
      regions: string[];
      statut_abonnement: string;
      dolibarr_erreur?: string;
    }[] = [];

    const motDePasseBrut =
      this.passwordGenerator?.generate() || 'PhaosTrace#2026';
    const passwordHash = this.passwordHasher
      ? await this.passwordHasher.hash(motDePasseBrut)
      : motDePasseBrut;

    const { lotImport, comptesCrees } = await this.dataSource.transaction(
      async (manager) => {
        const lotRepo = manager.getRepository(LotImport);
        const orgRepo = manager.getRepository(Organization);
        const ministryProfileRepo = manager.getRepository(MinistryProfile);
        const userRepo = manager.getRepository(User);

        const lot = await lotRepo.save(
          lotRepo.create({
            nom_fichier: tronquer(nomFichier, 255) || 'clients.xlsx',
            empreinte_fichier: empreinte,
            nombre_lignes: lignes.length,
            statut: StatutLotImport.VALIDE,
          }),
        );

        const createdEntries: {
          org: Organization;
          user: User;
          type: 'MINISTERE';
          nomResponsable: string;
          contact: string;
          adresse: string;
          statutAbonnement: string;
          ligne: number;
        }[] = [];

        for (let i = 0; i < lignes.length; i++) {
          const row = lignes[i];
          const numeroLigne = i + 2;

          const typeClient = this.resoudreTypeClientInstitutionnel();
          const nom = this.extraireChampClient(row, [
            'nom',
            'organisation',
            'raison_sociale',
            'nom_organisation',
            'ministere',
            'bailleur',
            'entite',
          ]);
          const nomResponsable = this.extraireChampClient(row, [
            'nom_responsable',
            'responsable',
            'responsable_nom',
            'nom_du_responsable',
          ]);
          // Format malgache « 03X XX XXX XX » ; un numéro non reconnu est gardé
          // tel quel et signalé dans les anomalies (ClientsAnomaliesService).
          const contact =
            normaliserTelephoneMadagascar(
              this.extraireChampClient(row, [
                'contact',
                'telephone',
                'tel',
                'contact_responsable',
                'phone',
              ]),
            ).valeur ?? '';
          const adresse = this.extraireChampClient(row, [
            'adresse',
            'address',
            'siege_social',
            'localisation',
          ]);
          const email = this.extraireChampClient(row, [
            'email',
            'courriel',
            'mail',
          ]).toLowerCase();

          if (!nom || !email) {
            const motif = !nom && !email
              ? 'Nom de l’organisation et email obligatoires.'
              : !nom
                ? 'Nom de l’organisation manquant.'
                : 'Adresse email manquante.';
            this.logger.warn(`[Import Clients] Ligne ${numeroLigne} ignorée (${email || nom || 'vide'}) : ${motif}`);
            erreurs.push({ ligne: numeroLigne, motif, email: email || undefined, nom: nom || undefined });
            continue;
          }

          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            const motif = `Format d’adresse email invalide : « ${email} ».`;
            this.logger.warn(`[Import Clients] Ligne ${numeroLigne} ignorée : ${motif}`);
            erreurs.push({ ligne: numeroLigne, motif, email, nom });
            continue;
          }

          const existingUser = await userRepo.findOne({
            where: { email },
            withDeleted: true,
          });
          if (existingUser) {
            const motif = existingUser.deletedAt
              ? `Un compte archivé/supprimé existe déjà avec l’email « ${email} ».`
              : `Un compte utilisateur existe déjà avec l’email « ${email} ».`;
            this.logger.warn(`[Import Clients] Ligne ${numeroLigne} ignorée : ${motif}`);
            erreurs.push({ ligne: numeroLigne, motif, email, nom });
            continue;
          }

          const orgType = OrganizationType.MINISTERE;

          const existingOrg = await orgRepo.findOne({
            where: { name: nom },
            withDeleted: true,
          });

          let org: Organization;
          if (existingOrg) {
            if (existingOrg.deletedAt) {
              await orgRepo.restore(existingOrg.id);
              existingOrg.deletedAt = undefined;
            }
            if (existingOrg.type !== orgType) {
              const motif = `L’organisation « ${nom} » existe déjà avec un autre type (${existingOrg.type}).`;
              this.logger.warn(`[Import Clients] Ligne ${numeroLigne} ignorée : ${motif}`);
              erreurs.push({ ligne: numeroLigne, motif, email, nom });
              continue;
            }
            org = existingOrg;
          } else {
            const prefixe = 'MIN';
            const codeUnique = `${prefixe}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

            org = await orgRepo.save(
              orgRepo.create({
                name: tronquer(nom, 150) || nom,
                code: codeUnique,
                type: orgType,
                email: tronquer(email, 255) || email,
                phone: tronquer(contact, 50) || undefined,
                address: adresse || undefined,
                // Laissé vide si absent du fichier : signalé dans les anomalies.
                responsableNom: tronquer(nomResponsable, 255) || undefined,
                contactResponsable: tronquer(contact, 50) || undefined,
                isActive: true,
              }),
            );

            await ministryProfileRepo.save(
              ministryProfileRepo.create({
                organizationId: org.id,
              }),
            );
          }

          const parts = (nomResponsable || nom).trim().split(/\s+/);
          const firstName = tronquer(parts[0] || nom, 100) || 'Responsable';
          const lastName =
            tronquer(parts.slice(1).join(' ') || nom, 100) || 'Institution';
          const usernameBase = email
            .split('@')[0]
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 36);
          const username = `${usernameBase}_${crypto.randomUUID().slice(0, 4)}`;

          const roleId = roleMinistere.id;
          const roleName = RoleName.MINISTERE;

          const user = await userRepo.save(
            userRepo.create({
              username,
              email,
              passwordHash,
              firstName,
              lastName,
              phoneNumber: tronquer(contact, 50) || undefined,
              address: adresse || undefined,
              isActive: true,
              isSuspended: false,
              roleId,
              organizationId: org.id,
            }),
          );

          let statutAbonnement = 'ACTIVE';
          if (this.abonnementsService?.estRoleEligible(roleName)) {
            const abonnement =
              await this.abonnementsService.activerAbonnementInitial(user.id, {
                dateDebut: user.createdAt ?? new Date(),
                manager,
              });
            statutAbonnement = abonnement.statut;
          }

          createdEntries.push({
            org,
            user,
            type: typeClient,
            nomResponsable: nomResponsable || nom,
            contact,
            adresse,
            statutAbonnement,
            ligne: numeroLigne,
          });
        }

        return { lotImport: lot, comptesCrees: createdEntries };
      },
    );

    // Synchronisation Dolibarr et enregistrement de l'ID unique retourné
    for (const entry of comptesCrees) {
      let dolibarrId: string | null = null;
      let dolibarrErreur: string | undefined;

      if (this.tiersDolibarrService) {
        try {
          dolibarrId = await this.tiersDolibarrService.synchroniserTiers(
            entry.org.name,
            'ministere',
            {
              email: entry.org.email,
              phone: entry.contact || undefined,
              address: entry.adresse || undefined,
            },
          );

          await this.dataSource
            .getRepository(Organization)
            .update(entry.org.id, { dolibarrTiersId: dolibarrId });
          await this.dataSource
            .getRepository(User)
            .update(entry.user.id, { dolibarrTiersId: dolibarrId });
        } catch (err) {
          dolibarrErreur =
            err instanceof Error ? err.message : 'Erreur Dolibarr';
          this.logger.warn(
            `[Import Clients] Synchronisation Dolibarr échouée pour "${entry.org.name}" : ${dolibarrErreur}`,
          );
        }
      }

      crees.push({
        organization_id: entry.org.id,
        user_id: entry.user.id,
        type: entry.type,
        nom: entry.org.name,
        nom_responsable: entry.nomResponsable,
        email: entry.user.email,
        dolibarr_tiers_id: dolibarrId,
        nom_projet: null,
        regions: [],
        statut_abonnement: entry.statutAbonnement,
        ...(dolibarrErreur ? { dolibarr_erreur: dolibarrErreur } : {}),
      });
    }

    // Contrôle des données importées (champs manquants, contact invalide).
    this.eventEmitter?.emit('clients.importes', {
      import_id: lotImport.id,
      organisation_ids: [...new Set(comptesCrees.map((e) => e.org.id))],
    });

    const rapportManquants = rapportDonneesManquantes(
      {
        categorie: 'CLIENTS',
        import_id: lotImport.id,
        nom_fichier: lotImport.nom_fichier,
        total_elements: comptesCrees.length,
      },
      comptesCrees.map((entry): ElementDonneesManquantes => {
        const org = Object.assign(new Organization(), entry.org, {
          users: [entry.user],
        });
        const contact = normaliserTelephoneMadagascar(entry.contact);
        return {
          reference: `${entry.org.name} (ligne ${entry.ligne}, ${entry.user.email})`,
          champs: [
            ...champsManquantsClient(org),
            ...(!contact.vide && !contact.valide
              ? [`Contact invalide (${contact.valeur})`]
              : []),
          ],
        };
      }),
    );
    this.signalerDonneesManquantes(rapportManquants);

    return {
      import_id: lotImport.id,
      nom_fichier: lotImport.nom_fichier,
      empreinte_sha256: empreinte,
      total_lignes: lignes.length,
      donnees_manquantes: rapportManquants.elements,
      comptes_crees: crees.length,
      lignes_en_erreur: erreurs.length,
      clients: crees,
      erreurs,
    };
  }

  /**
   * Liste les Bailleurs et Ministères avec leurs colonnes consolidées
   * (id_ministere / Dolibarr, nom_responsable, contact, adresse, email,
   * nom_projet, regions). Tant qu'aucun projet n'est rattaché, nom_projet
   * reste null et regions reste [].
   */
  async listerClientsInstitutionnels(
    typeFiltre?: 'ALL' | 'BAILLEUR' | 'MINISTERE',
  ) {
    const typesCibles: OrganizationType[] =
      typeFiltre === 'BAILLEUR'
        ? [OrganizationType.BAILLEUR]
        : typeFiltre === 'MINISTERE'
          ? [OrganizationType.MINISTERE]
          : [OrganizationType.MINISTERE, OrganizationType.BAILLEUR];

    const orgRepo = this.dataSource.getRepository(Organization);
    const organisations = await orgRepo.find({
      where: { type: In(typesCibles) },
      relations: {
        users: { abonnement: true },
        ministryProfile: true,
        donorProfile: true,
      },
      order: { createdAt: 'DESC' },
    });

    const orgIds = organisations.map((o) => o.id);
    const projets = orgIds.length
      ? await this.projetRepository
          .createQueryBuilder('projet')
          .where('projet.ministere_id IN (:...ids)', { ids: orgIds })
          .orWhere('projet.bailleur_id IN (:...ids)', { ids: orgIds })
          .orderBy('projet.date_creation', 'DESC')
          .getMany()
      : [];

    return organisations.map((org) => {
      const projetsLies = projets.filter(
        (p) => p.ministere_id === org.id || p.bailleur_id === org.id,
      );
      const nomProjet =
        projetsLies.length > 0
          ? projetsLies.map((p) => p.titre).join(', ')
          : null;
      const descriptionsProjets =
        projetsLies.length > 0
          ? projetsLies
              .map((p) => p.description?.trim())
              .filter(Boolean)
              .join(' | ') || null
          : null;
      const projetIds = projetsLies.map((p) => p.id);
      const regions = Array.from(
        new Set(projetsLies.flatMap((p) => p.regions ?? [])),
      ).sort((a, b) => a.localeCompare(b, 'fr'));

      const utilisateurPrincipal = org.users?.[0];
      const emailsUtilisateurs = (org.users ?? [])
        .map((u) => u.email?.trim())
        .filter(Boolean) as string[];
      const emailConsolidation =
        emailsUtilisateurs.length > 0
          ? Array.from(new Set(emailsUtilisateurs)).join(', ')
          : org.email || null;
      // Valeurs réelles (sans repli sur le nom de l'organisation) : un champ
      // vide doit apparaître comme manquant dans le tableau et les anomalies.
      const valeurs = valeursClient(org);

      return {
        id: org.id,
        id_ministere: org.dolibarrTiersId || org.code,
        dolibarr_tiers_id: org.dolibarrTiersId ?? null,
        type: org.type === OrganizationType.BAILLEUR ? 'BAILLEUR' : 'MINISTERE',
        nom: org.name,
        nom_responsable: valeurs.nom_responsable,
        contact: valeurs.contact,
        adresse: valeurs.adresse,
        email: emailConsolidation,
        projet_ids: projetIds,
        nom_projet: nomProjet,
        descriptions_projets: descriptionsProjets,
        regions,
        est_actif: org.isActive && (utilisateurPrincipal?.isActive ?? true),
        statut_abonnement: utilisateurPrincipal?.abonnement?.statut ?? null,
        date_expiration_abonnement:
          utilisateurPrincipal?.abonnement?.date_expiration ?? null,
      };
    });
  }

  /**
   * Génère le tableau Excel consolidé des Bailleurs et Ministères avec
   * leurs projets (nom_projet, description) et régions concernées.
   */
  async exporterClientsInstitutionnelsExcel(
    typeFiltre?: 'ALL' | 'BAILLEUR' | 'MINISTERE',
  ): Promise<Buffer> {
    const clients = await this.listerClientsInstitutionnels(typeFiltre);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Bailleurs et Ministères');

    sheet.columns = [
      { header: 'id_ministère', key: 'id_ministere', width: 22 },
      { header: 'Type', key: 'type', width: 14 },
      { header: 'nom', key: 'nom', width: 28 },
      { header: 'Nom responsable', key: 'nom_responsable', width: 24 },
      { header: 'Contact', key: 'contact', width: 18 },
      { header: 'Adresse', key: 'adresse', width: 28 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'nom_projet', key: 'nom_projet', width: 32 },
      { header: 'description', key: 'descriptions_projets', width: 38 },
      { header: 'Régions concernées', key: 'regions', width: 32 },
      { header: 'Statut abonnement', key: 'statut_abonnement', width: 18 },
    ];

    for (const client of clients) {
      sheet.addRow({
        id_ministere: client.id_ministere,
        type: client.type === 'BAILLEUR' ? 'Bailleur' : 'Ministère',
        nom: client.nom,
        nom_responsable: client.nom_responsable ?? '',
        contact: client.contact ?? '',
        adresse: client.adresse ?? '',
        email: client.email ?? '',
        nom_projet: client.nom_projet ?? '',
        descriptions_projets: client.descriptions_projets ?? '',
        regions: client.regions.join(', '),
        statut_abonnement: client.statut_abonnement ?? '',
      });
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  // ---------------------------------------------------------------------------
  // Tâche 2.5 — Purge transactionnelle des données importées par catégorie
  // ---------------------------------------------------------------------------

  async purgerDonneesImportees(
    categorie: 'INSTITUTIONS' | 'MENAGES' | 'PRODUITS',
    lotImportId?: string,
  ): Promise<{
    categorie: string;
    elements_supprimes: number;
    lots_supprimes: number;
  }> {
    const resultat = await this.purgerDansTransaction(categorie, lotImportId);
    // Données purgées : leurs anomalies « données manquantes » sont résolues.
    this.eventEmitter?.emit('imports.supprimes', { categorie });
    return resultat;
  }

  private async purgerDansTransaction(
    categorie: 'INSTITUTIONS' | 'MENAGES' | 'PRODUITS',
    lotImportId?: string,
  ): Promise<{
    categorie: string;
    elements_supprimes: number;
    lots_supprimes: number;
  }> {
    return this.dataSource.transaction(async (manager) => {
      const lotRepo = manager.getRepository(LotImport);

      if (categorie === 'MENAGES') {
        const beneficiaireRepo = manager.getRepository(Beneficiaire);
        const cibles = lotImportId
          ? await beneficiaireRepo.find({ where: { lot_import_id: lotImportId } })
          : await beneficiaireRepo.find();
        const lotIds = [...new Set(cibles.map((b) => b.lot_import_id).filter(Boolean))] as string[];

        const del = lotImportId
          ? await beneficiaireRepo.delete({ lot_import_id: lotImportId })
          : await beneficiaireRepo.createQueryBuilder().delete().execute();

        let lotsSupprimes = 0;
        if (lotImportId) {
          const restants = await manager.getRepository(Produit).count({ where: { lot_import_id: lotImportId } });
          if (restants === 0) {
            const resLot = await lotRepo.delete({ id: lotImportId });
            lotsSupprimes += resLot.affected ?? 0;
          }
        } else if (lotIds.length > 0) {
          for (const idLot of lotIds) {
            const restants = await manager.getRepository(Produit).count({ where: { lot_import_id: idLot } });
            if (restants === 0) {
              const resLot = await lotRepo.delete({ id: idLot });
              lotsSupprimes += resLot.affected ?? 0;
            }
          }
        }

        return {
          categorie,
          elements_supprimes: del.affected ?? 0,
          lots_supprimes: lotsSupprimes,
        };
      }

      if (categorie === 'INSTITUTIONS') {
        const orgRepo = manager.getRepository(Organization);
        const userRepo = manager.getRepository(User);
        const projetRepo = manager.getRepository(Projet);

        const orgs = await orgRepo.find({
          where: { type: In([OrganizationType.MINISTERE, OrganizationType.BAILLEUR]) },
        });
        const orgIds = orgs.map((o) => o.id);

        if (orgIds.length > 0) {
          await projetRepo
            .createQueryBuilder()
            .update(Projet)
            .set({ ministere_id: null, nom_ministere: null })
            .where('ministere_id IN (:...ids)', { ids: orgIds })
            .execute();

          await projetRepo
            .createQueryBuilder()
            .update(Projet)
            .set({ bailleur_id: null, nom_bailleur: null })
            .where('bailleur_id IN (:...ids)', { ids: orgIds })
            .execute();
        }

        const users = await userRepo
          .createQueryBuilder('user')
          .leftJoin('user.role', 'role')
          .where('role.name IN (:...roles)', { roles: [RoleName.MINISTERE] })
          .orWhere(orgIds.length > 0 ? 'user.organizationId IN (:...orgIds)' : '1 = 0', { orgIds })
          .getMany();
        const userIds = users.map((u) => u.id);

        if (userIds.length > 0) {
          await manager.getRepository(Abonnement).delete({ utilisateur_id: In(userIds) });
          await manager.getRepository(UserSession).delete({ userId: In(userIds) });
          await manager
            .getRepository(AuditLog)
            .createQueryBuilder()
            .update(AuditLog)
            .set({ userId: () => 'NULL' })
            .where('userId IN (:...userIds)', { userIds })
            .execute();
          await userRepo.delete({ id: In(userIds) });
        }

        if (orgIds.length > 0) {
          await manager.getRepository(MinistryProfile).delete({ organizationId: In(orgIds) });
          await manager.getRepository(DonorProfile).delete({ organizationId: In(orgIds) });
          await orgRepo.delete({ id: In(orgIds) });
        }

        return {
          categorie,
          elements_supprimes: orgIds.length,
          lots_supprimes: 0,
        };
      }

      // PRODUITS
      const produitRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const distRepo = manager.getRepository(Distribution);
      const preuveRepo = manager.getRepository(PiecePreuve);
      const alerteRepo = manager.getRepository(AlerteAnomalie);
      const lotProduitRepo = manager.getRepository(LotProduit);

      const produits = lotImportId
        ? await produitRepo.find({ where: { lot_import_id: lotImportId } })
        : await produitRepo.find();
      const produitIds = produits.map((p) => p.id);
      const lotImportIds = [...new Set(produits.map((p) => p.lot_import_id).filter(Boolean))] as string[];
      const lotProduitIds = [...new Set(produits.map((p) => p.lot_produit_id).filter(Boolean))] as string[];

      if (produitIds.length > 0) {
        const dists = await distRepo.find({ where: { produit_id: In(produitIds) } });
        const distIds = dists.map((d) => d.id);
        if (distIds.length > 0) {
          await preuveRepo.delete({ distribution_id: In(distIds) });
          await distRepo.delete({ id: In(distIds) });
        }

        const qrs = await qrRepo.find({ where: { produit_id: In(produitIds) } });
        const qrIds = qrs.map((q) => q.id);

        await produitRepo
          .createQueryBuilder()
          .update(Produit)
          .set({ code_qr_id: () => 'NULL' })
          .where('id IN (:...produitIds)', { produitIds })
          .execute();

        if (qrIds.length > 0) {
          await alerteRepo.delete({ code_qr_id: In(qrIds) });
          await qrRepo.delete({ id: In(qrIds) });
        }

        await produitRepo.delete({ id: In(produitIds) });
      }

      for (const lpId of lotProduitIds) {
        const restants = await produitRepo.count({ where: { lot_produit_id: lpId } });
        if (restants === 0) {
          await lotProduitRepo.delete({ id: lpId });
        }
      }

      let lotsSupprimes = 0;
      for (const liId of lotImportIds) {
        const restantsProd = await produitRepo.count({ where: { lot_import_id: liId } });
        const restantsMen = await manager.getRepository(Beneficiaire).count({ where: { lot_import_id: liId } });
        if (restantsProd === 0 && restantsMen === 0) {
          const resLot = await lotRepo.delete({ id: liId });
          lotsSupprimes += resLot.affected ?? 0;
        }
      }

      return {
        categorie,
        elements_supprimes: produitIds.length,
        lots_supprimes: lotsSupprimes,
      };
    });
  }
}
