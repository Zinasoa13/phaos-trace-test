import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { normaliserSymboleSexe } from '../../common/utils/normaliser-sexe';
import { ProduitParseDto } from './dto/produit-parse.dto';
import { ErreurParseDto } from './dto/erreur-parse.dto';
import { ResultatParseDto } from './dto/resultat-parse.dto';
import { StatutAchatMenage } from '../beneficiaires/entities/beneficiaire.entity';
import {
  FeuilleParseMenagesDto,
  MenageParseDto,
  ResultatParseMenagesDto,
  libelleStatutAchat,
  normaliserStatutAchatExcel,
} from './dto/import-excel-menage.dto';

// ---------------------------------------------------------------------------
// En-têtes techniques produits autorisés après normalisation.
// ---------------------------------------------------------------------------

/**
 * Les intitulés du modèle technique actuel et ceux du format produit historique sont reconnus.
 * Les variations de casse, d'accents et de tirets sont prises en charge par
 * normaliserNomColonne.
 */
const COLUMN_ALIASES: Record<string, string> = {
  categorie: 'categorie',
  categories: 'categorie',
  categorie_de_produit: 'categorie',
  categorie_produit: 'categorie',
  categorie_de_foyer: 'categorie',
  categorie_foyer: 'categorie',
  combustible: 'combustible',
  materiau: 'materiau',
  prix_indicatif_ar: 'prix_indicatif',
  masse_kg: 'masse',
  rendement_pct: 'rendement',
  economie_combustible_pct: 'economie_combustible',
  chambre_combustion_g: 'chambre_combustion',
  epaisseur_insert_mm: 'epaisseur_insert',
  epaisseur_coque_mm: 'epaisseur_coque',
  hauteur_pose_marmite_mm: 'hauteur_pose_marmite',
  dimensions: 'dimensions',
  duree_vie: 'duree_vie',
  norme_reference: 'norme_reference',
  quantite: 'quantite',
  modele: 'modele',
  model: 'modele',
  // « Type de foyer » tient lieu de catégorie quand la colonne Catégorie
  // est absente (voir validerEtNormaliser) ; les deux sont acceptées.
  type_de_foyer: 'type_foyer',
  type_de_foyers: 'type_foyer',
  types_de_foyer: 'type_foyer',
  types_de_foyers: 'type_foyer',
  type_foyer: 'type_foyer',
  type_foyers: 'type_foyer',
  type_du_foyer: 'type_foyer',
  materiaux_utilises: 'materiaux_utilises',
  modeles_disponibles: 'modeles_disponibles',
  masse_du_foyer: 'masse_foyer',
  dimensions_principales: 'dimensions_principales',
  performance_bois_de_feu: 'performance_bois_de_feu',
  performance_charbon_de_bois: 'performance_charbon_de_bois',
  durabilite: 'durabilite',
  capacite_de_production_par_atelier: 'capacite_de_production_par_atelier',
  capacite_totale_de_production: 'capacite_totale_de_production',
  capacite_de_stockage: 'capacite_de_stockage',
  conformite: 'conformite',
  statut_conformite: 'conformite',
};

const CHAMPS_OBLIGATOIRES: (keyof ProduitParseDto)[] = [
  'type_foyer',
  'materiaux_utilises',
  'modeles_disponibles',
];

/**
 * Alias de colonnes des fichiers ménages malagasy.
 *
 * Les clés sont volontairement « simplifiées » (minuscules, sans accents, sans
 * espaces, apostrophes, tirets, slashs ni symboles comme ° ou #) : ainsi
 * « N° », « Numéro de série », « Laharan'ny karapanondro » ou
 * « Isan'ny ao an-trano » sont reconnus quelles que soient les variantes de
 * saisie. Les valeurs ciblent les noms de champs malagasy portés par l'entité.
 */
const MENAGE_COLUMN_ALIASES: Record<string, string> = {
  // Localisation
  faritra: 'faritra',
  region: 'faritra',
  province: 'faritra',
  zone: 'faritra',
  distrika: 'distrika',
  district: 'distrika',
  kaominina: 'kaominina',
  commune: 'kaominina',
  fokontany: 'fokontany',
  village: 'fokontany',
  localite: 'fokontany',
  quartier: 'fokontany',

  // Identification de la ligne / du ménage
  n: 'numero_ordre',
  no: 'numero_ordre',
  num: 'numero_ordre',
  numero: 'numero_ordre',
  numeroordre: 'numero_ordre',
  ordre: 'numero_ordre',
  numerodeserie: 'numero_serie',
  numeroserie: 'numero_serie',
  numserie: 'numero_serie',
  noserie: 'numero_serie',
  serie: 'numero_serie',
  // Variantes fautives fréquemment rencontrées (« Nméro de série », etc.)
  nmerodeserie: 'numero_serie',
  nmeroserie: 'numero_serie',
  numrodeserie: 'numero_serie',
  numerodesrie: 'numero_serie',
  numdeserie: 'numero_serie',
  serial: 'numero_serie',
  serialnumber: 'numero_serie',
  sn: 'numero_serie',
  menage: 'numero_serie',
  foyer: 'numero_serie',
  codemenage: 'numero_serie',
  referencemenage: 'numero_serie',
  household: 'numero_serie',

  // Identité du chef de ménage
  nom: 'anarana_sy_fanampiny_loham_pianakaviana',
  name: 'anarana_sy_fanampiny_loham_pianakaviana',
  anarana: 'anarana_sy_fanampiny_loham_pianakaviana',
  nomcomplet: 'anarana_sy_fanampiny_loham_pianakaviana',
  nomchefmenage: 'anarana_sy_fanampiny_loham_pianakaviana',
  nombeneficiaire: 'anarana_sy_fanampiny_loham_pianakaviana',
  beneficiaire: 'anarana_sy_fanampiny_loham_pianakaviana',
  chefmenage: 'anarana_sy_fanampiny_loham_pianakaviana',
  anaranasyfanampinnylohampianakaviana:
    'anarana_sy_fanampiny_loham_pianakaviana',
  anaranasyfanampinylohampianakaviana:
    'anarana_sy_fanampiny_loham_pianakaviana',
  lohampianakaviana: 'anarana_sy_fanampiny_loham_pianakaviana',

  // Sexe : Lahy/Vavy ou L/V
  lahyvavy: 'lahy_vavy',
  lahyvavyoulv: 'lahy_vavy',
  lv: 'lahy_vavy',
  sexe: 'lahy_vavy',
  genre: 'lahy_vavy',

  // Type de foyer (fatana) attribué / acheté
  typedefoyer: 'type_foyer',
  typedefoyers: 'type_foyer',
  typesdefoyer: 'type_foyer',
  typesdefoyers: 'type_foyer',
  typefoyer: 'type_foyer',
  typefoyers: 'type_foyer',
  typedufoyer: 'type_foyer',
  karazanafatana: 'type_foyer',
  karazamfatana: 'type_foyer',

  // Activité professionnelle
  asafanao: 'asa_fanao',
  profession: 'asa_fanao',
  metier: 'asa_fanao',
  emploi: 'asa_fanao',
  situationprofessionnelle: 'asa_fanao',

  // CIN
  laharannykarapanondro: 'laharan_ny_karapanondro',
  karapanondro: 'laharan_ny_karapanondro',
  cin: 'laharan_ny_karapanondro',

  // Téléphone
  laharanatelefaonina: 'laharana_telefaonina',
  laharanafinday: 'laharana_telefaonina',
  telephone: 'laharana_telefaonina',
  tel: 'laharana_telefaonina',
  phone: 'laharana_telefaonina',
  contact: 'laharana_telefaonina',
  numerotelephone: 'laharana_telefaonina',

  // Adresse
  adiresymazava: 'adiresy_mazava',
  adiresy: 'adiresy_mazava',
  adresse: 'adiresy_mazava',
  address: 'adiresy_mazava',

  // Composition du ménage
  isannyoaantrano: 'isan_ny_ao_an_trano',
  isannyoantrano: 'isan_ny_ao_an_trano',
  nombrepersonnes: 'isan_ny_ao_an_trano',
  nombredepersonnes: 'isan_ny_ao_an_trano',
  nombrepersonnesmenage: 'isan_ny_ao_an_trano',
  nombredepersonnesmenage: 'isan_ny_ao_an_trano',
  tailleenombre: 'isan_ny_ao_an_trano',
  taillemenage: 'isan_ny_ao_an_trano',
  tailledumenage: 'isan_ny_ao_an_trano',
  menagesize: 'isan_ny_ao_an_trano',
  personnes: 'isan_ny_ao_an_trano',
  lehibe: 'lehibe',
  adultes: 'lehibe',
  nombreadultes: 'lehibe',
  nombredadultes: 'lehibe',
  ankizy: 'ankizy',
  enfants: 'ankizy',
  nombreenfants: 'ankizy',
  nombredenfants: 'ankizy',

  // Observations
  sonia: 'sonia',
  observation: 'sonia',
  observations: 'sonia',
  remarque: 'sonia',
  commentaire: 'sonia',

  // Statut d'achat (optionnel)
  achat: 'achat',
  statutachat: 'achat',
  achatvalide: 'achat',
  achatvalidee: 'achat',
  validationachat: 'achat',
  purchase: 'achat',

  // Entreprise / programme (optionnel)
  entreprise: 'entreprise',
  company: 'entreprise',
  organisation: 'entreprise',
  organization: 'entreprise',
  codeentreprise: 'entreprise',
};

/**
 * Alias des métadonnées administratives situées en haut de feuille,
 * avant la ligne d'en-tête du tableau.
 */
const MENAGE_METADATA_ALIASES: Record<string, string> = {
  faritra: 'faritra',
  region: 'faritra',
  province: 'faritra',
  distrika: 'distrika',
  district: 'distrika',
  kaominina: 'kaominina',
  commune: 'kaominina',
  fokontany: 'fokontany',
  village: 'fokontany',
  localite: 'fokontany',
  quartier: 'fokontany',
};

/** Libellés affichés des métadonnées administratives. */
const MENAGE_METADATA_LABELS: Record<string, string> = {
  faritra: 'Faritra',
  distrika: 'Distrika',
  kaominina: 'Kaominina',
  fokontany: 'Fokontany',
};

/**
 * Mots-clés reconnus dans une véritable ligne d'en-tête ménages.
 * Ils servent à distinguer l'en-tête des lignes de données ou des titres.
 */
const MENAGE_HEADER_KEYWORDS = [
  'anarana',
  'loham',
  'karapanondro',
  'telefaonina',
  'finday',
  'adiresy',
  'trano',
  'lehibe',
  'ankizy',
  'lahy',
  'vavy',
  'asa',
  'serie',
  'numero',
  'nom',
  'sexe',
  'profession',
  'cin',
  'telephone',
  'adresse',
  'personne',
  'adulte',
  'enfant',
  'observation',
  'menage',
  'foyer',
];

/** Fragments permettant d'identifier les lignes de signature de pied de tableau. */
const MENAGE_SIGNATURE_FRAGMENTS = [
  'soniannymaire',
  'soniannypdt',
  'soniannypresident',
  'soniannytompo',
  'sonianny',
];

const MENAGE_HEADER_MIN_SCORE = 3;
const MENAGE_HEADER_MIN_COLONNES = 2;
const MENAGE_HEADER_SCAN_LIMIT = 80;

@Injectable()
export class ExcelParserService {
  private readonly logger = new Logger(ExcelParserService.name);

  // ---------------------------------------------------------------------------
  // Méthodes publiques
  // ---------------------------------------------------------------------------

  private async chargerClasseur(buffer: Buffer): Promise<ExcelJS.Workbook> {
    const workbook = new ExcelJS.Workbook();
    const isCSV = this.detecterCSV(buffer);

    if (isCSV) {
      const bufferStream = this.bufferToStream(buffer);
      await workbook.csv.read(bufferStream);
    } else {
      const ab = buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ) as ArrayBuffer;
      await workbook.xlsx.load(ab);
    }

    return workbook;
  }

  private async chargerPremiereFeuille(
    buffer: Buffer,
  ): Promise<ExcelJS.Worksheet | null> {
    const workbook = await this.chargerClasseur(buffer);
    return workbook.worksheets[0] ?? null;
  }

  /**
   * Point d'entrée principal.
   * Charge le buffer via ExcelJS, normalise les colonnes de la première feuille
   * et retourne les produits valides + les lignes en erreur.
   *
   * @param buffer Buffer binaire du fichier Excel ou CSV.
   */
  async mapperColonnes(buffer: Buffer): Promise<ResultatParseDto> {
    const feuille = await this.chargerPremiereFeuille(buffer);
    if (!feuille) {
      this.logger.warn('Le classeur ne contient aucune feuille de calcul.');
      return this.viderResultat();
    }

    this.logger.log(
      `Parsing de la feuille "${feuille.name}" — ${feuille.rowCount} ligne(s) détectée(s)`,
    );

    // Lecture de la ligne d'en-tête (ligne 1)
    const mapColonnes = this.extraireMapColonnes(feuille);

    if (Object.keys(mapColonnes).length === 0) {
      this.logger.warn('Aucune colonne reconnue dans la feuille.');
      const erreurs: ErreurParseDto[] = [];
      feuille.eachRow({ includeEmpty: false }, (_row, rowNumber) => {
        if (rowNumber === 1) return;
        const erreur = new ErreurParseDto();
        erreur.numero_ligne = rowNumber - 1;
        erreur.donnees_brutes = {};
        erreur.erreurs = [
          'Aucune colonne produit attendue n’a été reconnue.',
        ];
        erreurs.push(erreur);
      });

      const resultat = new ResultatParseDto();
      resultat.produits = [];
      resultat.erreurs = erreurs;
      resultat.total_lignes = erreurs.length;
      resultat.lignes_valides = 0;
      resultat.lignes_invalides = erreurs.length;
      return resultat;
    }

    const produits: ProduitParseDto[] = [];
    const erreurs: ErreurParseDto[] = [];

    // Itération sur les lignes de données (à partir de la ligne 2)
    feuille.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // Ignorer l'en-tête

      const donneesBrutes = this.extraireDonneesBrutes(row, mapColonnes);
      const { produit, champsEnErreur } = this.validerEtNormaliser(
        donneesBrutes,
        rowNumber - 1, // numéro relatif aux données (hors en-tête)
      );

      if (champsEnErreur.length === 0 && produit) {
        produits.push(produit);
      } else {
        const erreur = new ErreurParseDto();
        erreur.numero_ligne = rowNumber - 1;
        erreur.donnees_brutes = donneesBrutes;
        erreur.erreurs = champsEnErreur;
        erreurs.push(erreur);
      }
    });

    const totalLignes = produits.length + erreurs.length;
    this.logger.log(
      `Parsing terminé : ${produits.length} ligne(s) valide(s), ` +
        `${erreurs.length} rejetée(s) sur ${totalLignes} ligne(s) de données.`,
    );

    const resultat = new ResultatParseDto();
    resultat.produits = produits;
    resultat.erreurs = erreurs;
    resultat.total_lignes = totalLignes;
    resultat.lignes_valides = produits.length;
    resultat.lignes_invalides = erreurs.length;

    return resultat;
  }

  // ---------------------------------------------------------------------------
  // Méthodes privées — normalisation
  // ---------------------------------------------------------------------------

  /**
   * Normalise un intitulé de colonne :
   *  - minuscules
   *  - suppression des accents (NFD + suppression des diacritiques)
   *  - suppression des apostrophes
   *  - remplacement des espaces, tirets et séparateurs par "_"
   *  - suppression des underscores en début/fin
   */
  private normaliserNomColonne(valeur: string): string {
    return valeur
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // supprime les diacritiques
      .toLowerCase()
      .replace(/['’‘`´]/g, '')
      .replace(/[\s/()[\].‐‑‒–—−-]+/g, '_')
      .replace(/_+/g, '_')             // underscore multiples → un seul
      .replace(/^_|_$/g, '');          // supprime en début/fin
  }

  /**
   * Résout un nom de colonne normalisé vers un champ interne via COLUMN_ALIASES.
   * Retourne null si non reconnu.
   */
  private resoudreChamp(nomNormalise: string): string | null {
    return COLUMN_ALIASES[nomNormalise] ?? null;
  }

  /**
   * Lit la première ligne du worksheet et construit une map :
   *   index de colonne (1-based) → nom de champ interne
   */
  private extraireMapColonnes(
    feuille: ExcelJS.Worksheet,
    aliases: Record<string, string> = COLUMN_ALIASES,
  ): Record<number, string> {
    return this.construireMapColonnes(feuille.getRow(1), aliases);
  }

  /**
   * Construit une map index de colonne → champ interne pour une ligne d'en-tête.
   * Le résolveur permet de gérer les intitulés malagasy simplifiés.
   */
  private construireMapColonnes(
    headerRow: ExcelJS.Row,
    aliases: Record<string, string>,
    resolver: (nom: string) => string | null = (nom) =>
      aliases[this.normaliserNomColonne(nom)] ?? null,
  ): Record<number, string> {
    const map: Record<number, string> = {};

    headerRow.eachCell({ includeEmpty: false }, (cell, colIndex) => {
      const texte = this.lireTexteCellule(cell.value);
      if (!texte) return;

      const champ = resolver(texte);
      if (champ) {
        map[colIndex] = champ;
      }
    });

    return map;
  }

  /** Extrait le texte exploitable d'une cellule Excel (y compris texte enrichi). */
  private lireTexteCellule(valeur: unknown): string {
    if (valeur === null || valeur === undefined) return '';
    if (valeur instanceof Date) return valeur.toISOString();
    if (typeof valeur === 'object') {
      if ('richText' in (valeur as object)) {
        return (
          (valeur as { richText: { text: string }[] }).richText
            ?.map((rt) => rt.text)
            .join('') ?? ''
        ).trim();
      }
      if ('text' in (valeur as object)) {
        return String((valeur as { text: unknown }).text ?? '').trim();
      }
      if ('result' in (valeur as object)) {
        return this.lireTexteCellule((valeur as { result: unknown }).result);
      }
    }
    return String(valeur).trim();
  }

  /** Simplifie un intitulé : minuscules, sans accents ni caractères spéciaux. */
  private simplifierEntete(valeur: string): string {
    return valeur
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  /** Résout un intitulé malagasy vers son champ interne. */
  private resoudreChampMenage(nom: string): string | null {
    const cle = this.simplifierEntete(nom);
    if (!cle) return null;

    const direct = MENAGE_COLUMN_ALIASES[cle];
    if (direct) return direct;

    // « Type de foyer(s) » : à tester avant les règles du N° de série (le mot
    // « foyer » seul désigne le ménage).
    if (cle.includes('type') && cle.includes('foyer')) return 'type_foyer';
    if (cle.includes('karazan') && cle.includes('fatana')) return 'type_foyer';

    // Tolérance sur les libellés composés, les variantes d'apostrophes et les
    // fautes de frappe fréquentes (« Nméro de série », « Lahy Vavy », etc.).
    if (cle.includes('karapanondro')) return 'laharan_ny_karapanondro';
    if (cle.includes('telefaonina') || cle.includes('finday')) {
      return 'laharana_telefaonina';
    }
    if (cle.includes('adiresy')) return 'adiresy_mazava';
    if (
      cle.includes('anaranasy') ||
      cle.includes('anaranan') ||
      cle.includes('lohampianakaviana') ||
      cle.includes('fanampin')
    ) {
      return 'anarana_sy_fanampiny_loham_pianakaviana';
    }
    if (cle.includes('isanny') && cle.includes('trano')) {
      return 'isan_ny_ao_an_trano';
    }
    if (cle.includes('lahyvavy')) return 'lahy_vavy';
    if (cle.includes('asafanao')) return 'asa_fanao';
    if (
      cle.includes('serie') ||
      cle.includes('serial') ||
      cle.includes('numerodes')
    ) {
      return 'numero_serie';
    }
    if (cle.includes('sonia')) return 'sonia';
    if (cle === 'n' || cle === 'no' || cle.startsWith('numero')) {
      return 'numero_ordre';
    }

    return null;
  }

  /** Nettoie un texte : espaces insécables, retours à la ligne, espaces multiples. */
  private nettoyerTexte(valeur: string): string {
    return String(valeur ?? '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  /** Nettoie la valeur d'une métadonnée administrative. */
  private nettoyerValeurMetadonnee(valeur: string): string {
    return this.nettoyerTexte(valeur)
      .replace(/\s*\n\s*/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s:：\-–—;]+/, '')
      .replace(/[\s:：\-–—;]+$/, '')
      .trim();
  }

  /**
   * Repère les paires « libellé : valeur » d'une ligne de métadonnées.
   * Gère « Faritra : ATSIMO ANDREFANA », « Faritra ATSIMO ANDREFANA »,
   * les libellés français (Région, District, Commune, Village) et les
   * libellés seuls dont la valeur est portée par une autre cellule.
   */
  private extrairePairesMetadonnees(
    texte: string,
  ): Array<{ champ: string; valeur: string }> {
    const brut = this.nettoyerTexte(texte).replace(/\n+/g, ' ');
    if (!brut) return [];

    const motif =
      /(faritra|r[ée]gion|province|distrika|district|kaominina|commune|fokontany|village|quartier|localit[ée])(?=\s|[:：\-–—]|$)\s*(?:[:：\-–—]\s*)?/gi;
    const reperes: Array<{ champ: string; debut: number; fin: number }> = [];

    let correspondance: RegExpExecArray | null;
    while ((correspondance = motif.exec(brut)) !== null) {
      const champ =
        MENAGE_METADATA_ALIASES[this.simplifierEntete(correspondance[1])];
      if (!champ) continue;
      reperes.push({
        champ,
        debut: correspondance.index,
        fin: motif.lastIndex,
      });
    }

    return reperes.map((repere, index) => {
      const fin =
        index + 1 < reperes.length ? reperes[index + 1].debut : brut.length;
      return {
        champ: repere.champ,
        valeur: this.nettoyerValeurMetadonnee(brut.slice(repere.fin, fin)),
      };
    });
  }

  /** Indique si une cellule contient un libellé de métadonnée administrative. */
  private estCelluleMetadonnee(texte: string): boolean {
    return this.extrairePairesMetadonnees(texte).length > 0;
  }

  /** Indique si la cellule ne contient qu'un libellé de métadonnée, sans valeur. */
  private estLibelleMetadonneeSeul(texte: string): boolean {
    const cle = this.simplifierEntete(this.nettoyerValeurMetadonnee(texte));
    return Boolean(cle && MENAGE_METADATA_ALIASES[cle]);
  }

  /**
   * Cherche une valeur de métadonnée placée sous son libellé, dans la même
   * colonne (disposition verticale), jusqu'à la ligne d'en-tête du tableau.
   */
  private lireValeurMetadonneeSous(
    feuille: ExcelJS.Worksheet,
    ligneDepart: number,
    colonne: number,
    ligneEntete: number,
  ): string {
    for (let ligne = ligneDepart; ligne < ligneEntete; ligne += 1) {
      const texte = this.nettoyerTexte(
        this.lireTexteCellule(feuille.getRow(ligne).getCell(colonne).value),
      );
      if (!texte) continue;
      if (this.estCelluleMetadonnee(texte)) return '';
      return this.nettoyerValeurMetadonnee(texte);
    }
    return '';
  }

  /**
   * Extrait les métadonnées administratives (Faritra, Distrika, Kaominina,
   * Fokontany) situées avant la ligne d'en-tête du tableau. Elles sont
   * ensuite appliquées à chaque ligne de ménage de la feuille.
   */
  private extraireMetadonneesAdministratives(
    feuille: ExcelJS.Worksheet,
    ligneEntete: number,
  ): Record<string, string> {
    const metadonnees: Record<string, string> = {};
    const derniereLigne = Math.max(0, ligneEntete - 1);

    for (let numeroLigne = 1; numeroLigne <= derniereLigne; numeroLigne += 1) {
      const row = feuille.getRow(numeroLigne);
      const cellules: Array<{ colonne: number; texte: string }> = [];

      row.eachCell({ includeEmpty: false }, (cell, colonne) => {
        const texte = this.nettoyerTexte(this.lireTexteCellule(cell.value));
        if (texte) cellules.push({ colonne, texte });
      });

      for (let index = 0; index < cellules.length; index += 1) {
        const { colonne, texte } = cellules[index];
        const paires = this.extrairePairesMetadonnees(texte);

        for (const paire of paires) {
          let valeur = paire.valeur;

          // Libellé seul : la valeur est dans la cellule voisine à droite.
          if (!valeur) {
            const voisine = cellules[index + 1];
            if (voisine && !this.estLibelleMetadonneeSeul(voisine.texte)) {
              valeur = this.nettoyerValeurMetadonnee(voisine.texte);
            }
          }

          // Sinon, la valeur est éventuellement sous le libellé.
          if (!valeur) {
            valeur = this.lireValeurMetadonneeSous(
              feuille,
              numeroLigne + 1,
              colonne,
              ligneEntete,
            );
          }

          if (valeur) {
            metadonnees[paire.champ] = valeur;
          }
        }
      }
    }

    return metadonnees;
  }

  /** Indique si une ligne ne contient aucune valeur exploitable. */
  private estLigneVide(row: ExcelJS.Row): boolean {
    let vide = true;
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (vide && this.lireTexteCellule(cell.value)) {
        vide = false;
      }
    });
    return vide;
  }

  /** Retourne le texte de la première cellule non vide d'une ligne. */
  private premiereCelluleNonVide(row: ExcelJS.Row): string {
    let texte = '';
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (texte) return;
      texte = this.lireTexteCellule(cell.value);
    });
    return texte;
  }

  /** Une ligne de données possède généralement un numéro d'ordre en 1ère colonne. */
  private premiereCelluleEstNumerique(row: ExcelJS.Row): boolean {
    const premiere = this.premiereCelluleNonVide(row).replace(/\s/g, '');
    return /^\d+(?:[.,]\d+)?$/.test(premiere);
  }

  /** Compte les mots-clés d'en-tête reconnus dans une ligne. */
  private scoreMotsClesEntete(row: ExcelJS.Row): number {
    const textes: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell) => {
      const texte = this.lireTexteCellule(cell.value);
      if (texte) textes.push(texte);
    });

    const complet = this.simplifierEntete(textes.join(' '));
    if (!complet) return 0;

    return MENAGE_HEADER_KEYWORDS.reduce(
      (score, mot) => (complet.includes(mot) ? score + 1 : score),
      0,
    );
  }

  /** Détecte les lignes de signature de pied de tableau. */
  private estLigneSignature(row: ExcelJS.Row): boolean {
    const textes: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell) => {
      const texte = this.lireTexteCellule(cell.value);
      if (texte) textes.push(texte);
    });

    const complet = this.simplifierEntete(textes.join(' '));
    if (!complet) return false;

    return MENAGE_SIGNATURE_FRAGMENTS.some((fragment) =>
      complet.includes(fragment),
    );
  }

  /** Indique si une ligne de données ressemble à un en-tête répété. */
  private estLigneRessemblantEntete(row: ExcelJS.Row): boolean {
    if (this.premiereCelluleEstNumerique(row)) return false;
    if (this.scoreMotsClesEntete(row) < MENAGE_HEADER_MIN_SCORE) return false;

    // Exige également plusieurs colonnes réellement reconnues, afin de ne pas
    // confondre une ligne de données avec un en-tête répété.
    let colonnesReconnues = 0;
    row.eachCell({ includeEmpty: false }, (cell) => {
      const texte = this.lireTexteCellule(cell.value);
      if (texte && this.resoudreChampMenage(texte)) colonnesReconnues += 1;
    });

    return colonnesReconnues >= MENAGE_HEADER_MIN_COLONNES;
  }

  /**
   * Détecte la véritable ligne d'en-tête d'une feuille ménages.
   *
   * Une ligne candidate doit :
   *  - contenir un score minimal de mots-clés d'en-tête connus ;
   *  - posséder au moins deux colonnes reconnues ;
   *  - ne pas commencer par une valeur numérique (ligne de données) ;
   *  - ne pas être une ligne de signature.
   *
   * La meilleure candidate (le plus de colonnes reconnues, puis le meilleur
   * score) est retenue ; sa table de correspondance est conservée pour toutes
   * les lignes de données situées strictement après elle.
   */
  private detecterLigneEntete(feuille: ExcelJS.Worksheet): {
    ligne_entete: number;
    map: Record<number, string>;
    colonnes: string[];
  } | null {
    const limite = Math.min(
      feuille.rowCount || 0,
      MENAGE_HEADER_SCAN_LIMIT,
    );
    let meilleure:
      | {
          ligne_entete: number;
          map: Record<number, string>;
          colonnes: string[];
          score: number;
          nbColonnes: number;
        }
      | null = null;

    for (let numeroLigne = 1; numeroLigne <= limite; numeroLigne += 1) {
      const row = feuille.getRow(numeroLigne);

      if (this.estLigneVide(row)) continue;
      if (this.estLigneSignature(row)) continue;
      if (this.premiereCelluleEstNumerique(row)) continue;

      const score = this.scoreMotsClesEntete(row);
      if (score < MENAGE_HEADER_MIN_SCORE) continue;

      const colonnes: string[] = [];
      const map = this.construireMapColonnes(
        row,
        MENAGE_COLUMN_ALIASES,
        (nom) => {
          const champ = this.resoudreChampMenage(nom);
          if (champ) colonnes.push(nom);
          return champ;
        },
      );

      const nbColonnes = Object.keys(map).length;
      if (nbColonnes < MENAGE_HEADER_MIN_COLONNES) continue;

      const candidat = {
        ligne_entete: numeroLigne,
        map,
        colonnes: [...new Set(colonnes)],
        score,
        nbColonnes,
      };

      if (
        !meilleure ||
        candidat.nbColonnes > meilleure.nbColonnes ||
        (candidat.nbColonnes === meilleure.nbColonnes &&
          candidat.score > meilleure.score)
      ) {
        meilleure = candidat;
      }
    }

    if (!meilleure) return null;

    return {
      ligne_entete: meilleure.ligne_entete,
      map: meilleure.map,
      colonnes: meilleure.colonnes,
    };
  }

  /**
   * Tâche 1.4 — Parse et normalise les fichiers Excel de ménages malagasy
   * ([PHAOS][FOYER AMELIORE]...). Gère le multi-feuilles, la détection
   * dynamique et robuste de la ligne d'en-tête, l'extraction des métadonnées
   * administratives situées au-dessus du tableau, les valeurs optionnelles ou
   * vides et l'ignorance des lignes de signature de pied de page.
   *
   * Colonnes reconnues : N°, Numéro de série,
   * Anarana sy Fanampin'ny Loham-pianakaviana, Lahy/Vavy ou L/V, Asa fanao,
   * Laharan'ny karapanondro, Laharana telefaonina, Adiresy mazava,
   * Isan'ny ao an-trano, Lehibe, Ankizy, Sonia.
   * Métadonnées : Faritra, Distrika, Kaominina, Fokontany.
   */
  async mapperColonnesMenages(buffer: Buffer): Promise<ResultatParseMenagesDto> {
    const workbook = await this.chargerClasseur(buffer);
    const menages: MenageParseDto[] = [];
    const erreurs: ErreurParseDto[] = [];
    const feuilles: FeuilleParseMenagesDto[] = [];
    const colonnesDetectees = new Set<string>();
    let numeroLigneGlobal = 0;

    for (const feuille of workbook.worksheets) {
      const entete = this.detecterLigneEntete(feuille);
      if (!entete) {
        this.logger.debug(
          `Feuille "${feuille.name}" ignorée : aucun en-tête ménages reconnu.`,
        );
        continue;
      }

      // Les métadonnées administratives (Faritra, Distrika, Kaominina,
      // Fokontany) sont lues une seule fois, au-dessus de l'en-tête, puis
      // appliquées à chaque ménage de la feuille.
      const metadonnees = this.extraireMetadonneesAdministratives(
        feuille,
        entete.ligne_entete,
      );

      entete.colonnes.forEach((colonne) => colonnesDetectees.add(colonne));
      Object.keys(metadonnees).forEach((champ) =>
        colonnesDetectees.add(MENAGE_METADATA_LABELS[champ] ?? champ),
      );
      let lignesValides = 0;
      let lignesInvalides = 0;

      this.logger.log(
        `Feuille "${feuille.name}" : en-tête détecté ligne ${entete.ligne_entete} ` +
          `(${Object.keys(entete.map).length} colonne(s) reconnue(s), ` +
          `${Object.keys(metadonnees).length} métadonnée(s)).`,
      );

      feuille.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber <= entete.ligne_entete) return;

        // Ignore les lignes vides, les signatures de pied de page et les
        // en-têtes répétés au fil du tableau.
        if (this.estLigneVide(row)) return;
        if (this.estLigneSignature(row)) return;
        if (this.estLigneRessemblantEntete(row)) return;

        const brutes = this.extraireDonneesBrutes(row, entete.map);
        const estVide = Object.values(brutes).every(
          (valeur) =>
            valeur === null ||
            valeur === undefined ||
            String(valeur).trim() === '',
        );
        if (estVide) return;

        numeroLigneGlobal += 1;
        const { menage, champsEnErreur } = this.normaliserLigneMenage(
          brutes,
          numeroLigneGlobal,
          feuille.name,
          metadonnees,
        );

        if (menage && champsEnErreur.length === 0) {
          menages.push(menage);
          lignesValides += 1;
        } else {
          erreurs.push({
            numero_ligne: numeroLigneGlobal,
            donnees_brutes: brutes,
            erreurs: champsEnErreur.map(
              (champ) =>
                `Champ "${champ}" manquant ou invalide (feuille "${feuille.name}", ligne ${numeroLigneGlobal}).`,
            ),
          });
          lignesInvalides += 1;
        }
      });

      feuilles.push({
        nom: feuille.name,
        ligne_entete: entete.ligne_entete,
        colonnes_detectees: entete.colonnes,
        total_lignes: lignesValides + lignesInvalides,
        lignes_valides: lignesValides,
        lignes_invalides: lignesInvalides,
      });
    }

    this.logger.log(
      `Parsing ménages terminé : ${menages.length} ligne(s) valide(s), ` +
        `${erreurs.length} rejetée(s), ${feuilles.length} feuille(s) exploitée(s).`,
    );

    return {
      total_lignes: menages.length + erreurs.length,
      lignes_valides: menages.length,
      lignes_invalides: erreurs.length,
      menages,
      erreurs,
      feuilles,
      colonnes_detectees: [...colonnesDetectees],
    };
  }

  /**
   * Normalise une ligne ménages malagasy et produit les champs français
   * destinés à l'API / au Web. Seules les lignes totalement dépourvues
   * d'identifiant (nom, n° de série ou n° d'ordre) sont rejetées.
   */
  private normaliserLigneMenage(
    brutes: Record<string, unknown>,
    numeroLigne: number,
    feuille: string,
    metadonnees: Record<string, string> = {},
  ): { menage: MenageParseDto | null; champsEnErreur: string[] } {
    const texte = (...champs: string[]): string => {
      for (const champ of champs) {
        const valeur = brutes[champ];
        if (valeur !== null && valeur !== undefined) {
          const texteValeur = String(valeur).trim();
          if (texteValeur) return texteValeur;
        }
      }
      return '';
    };
    const meta = (champ: string): string =>
      texte(champ) || (metadonnees[champ] ?? '').trim();
    const entier = (champ: string): number | null =>
      this.convertirEntier(brutes[champ]);

    const nomMalagasy = texte('anarana_sy_fanampiny_loham_pianakaviana');
    const numeroSerie = texte('numero_serie');
    const numeroOrdre = texte('numero_ordre');
    const faritra = meta('faritra');
    const distrika = meta('distrika');
    const kaominina = meta('kaominina');
    const fokontany = meta('fokontany');
    const lahyVavyBrut = texte('lahy_vavy');
    const lahyVavy = normaliserSymboleSexe(lahyVavyBrut) ?? '';
    const asaFanao = texte('asa_fanao');
    const typeFoyer = texte('type_foyer');
    const cin = texte('laharan_ny_karapanondro');
    const telephone = texte('laharana_telefaonina');
    const adiresy = texte('adiresy_mazava');
    const sonia = texte('sonia');
    const entreprise = texte('entreprise') || 'PHAOS';

    if (!nomMalagasy && !numeroSerie && !numeroOrdre) {
      return {
        menage: null,
        champsEnErreur: [
          'Nom du chef de ménage / numéro de série / numéro d’ordre',
        ],
      };
    }

    const nomChefMenage =
      nomMalagasy || numeroSerie || `Ménage ${numeroOrdre}`;
    const achatNormalise = normaliserStatutAchatExcel(brutes.achat) ?? {
      achat_validee: false,
      statut_achat: StatutAchatMenage.NON_VALIDEE,
    };

    const menage: MenageParseDto = {
      ligne: numeroLigne,
      feuille,
      numero_ordre: numeroOrdre || undefined,
      numero_serie: numeroSerie || undefined,
      faritra: faritra || undefined,
      distrika: distrika || undefined,
      kaominina: kaominina || undefined,
      fokontany: fokontany || undefined,
      anarana_sy_fanampiny_loham_pianakaviana: nomMalagasy || undefined,
      lahy_vavy: lahyVavy || undefined,
      asa_fanao: asaFanao || undefined,
      type_foyer: typeFoyer || undefined,
      laharan_ny_karapanondro: cin || undefined,
      laharana_telefaonina: telephone || undefined,
      adiresy_mazava: adiresy || undefined,
      isan_ny_ao_an_trano: entier('isan_ny_ao_an_trano'),
      lehibe: entier('lehibe'),
      ankizy: entier('ankizy'),
      sonia: sonia || undefined,
      // Restitution en français
      nom: nomChefMenage,
      nom_chef_menage: nomChefMenage,
      entreprise,
      telephone: telephone || undefined,
      village: fokontany || kaominina || undefined,
      commune: kaominina || undefined,
      district: distrika || undefined,
      region: faritra || undefined,
      menage: numeroSerie || numeroOrdre || nomChefMenage,
      sexe: lahyVavy || undefined,
      situation_professionnelle: asaFanao || undefined,
      cin: cin || undefined,
      adresse: adiresy || undefined,
      nombre_personnes: entier('isan_ny_ao_an_trano'),
      nombre_adultes: entier('lehibe'),
      nombre_enfants: entier('ankizy'),
      observations: sonia || undefined,
      achat_validee: achatNormalise.achat_validee,
      statut_achat: achatNormalise.statut_achat,
      statut_achat_libelle: libelleStatutAchat(achatNormalise.statut_achat),
    };

    return { menage, champsEnErreur: [] };
  }

  /**
   * Extrait les valeurs brutes d'une ligne en utilisant la map des colonnes.
   */
  private extraireDonneesBrutes(
    row: ExcelJS.Row,
    mapColonnes: Record<number, string>,
  ): Record<string, unknown> {
    const donnees: Record<string, unknown> = {};

    row.eachCell({ includeEmpty: true }, (cell, colIndex) => {
      const champ = mapColonnes[colIndex];
      if (!champ) return;

      // Extraction de la valeur brute
      let valeur: unknown = cell.value;

      // ExcelJS peut retourner des objets richText ou formula
      if (valeur !== null && typeof valeur === 'object') {
        if ('result' in (valeur as object)) {
          // Résultat de formule
          valeur = (valeur as { result: unknown }).result;
        } else if ('richText' in (valeur as object)) {
          // Texte enrichi
          valeur = (valeur as { richText: { text: string }[] }).richText
            .map((rt) => rt.text)
            .join('');
        } else if (valeur instanceof Date) {
          valeur = valeur.toISOString();
        }
      }

      donnees[champ] = valeur;
    });

    return donnees;
  }

  /**
   * Convertit une chaîne ou un nombre en flottant.
   * Gère les séparateurs décimaux virgule (,) et point (.).
   * Retourne null si la conversion échoue.
   */
  private convertirFlottant(valeur: unknown): number | null {
    if (valeur === null || valeur === undefined || valeur === '') return null;
    if (typeof valeur === 'number') return isNaN(valeur) ? null : valeur;

    const str = String(valeur)
      .trim()
      .replace(/\s/g, '')  // supprime les espaces (séparateurs de milliers)
      .replace(',', '.');  // virgule → point

    const nombre = str.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)/)?.[0];
    if (!nombre) return null;
    const num = Number(nombre);
    return isNaN(num) ? null : num;
  }

  /** Convertit une valeur en entier (comptage), ou null si absente / invalide. */
  private convertirEntier(valeur: unknown): number | null {
    const nombre = this.convertirFlottant(valeur);
    return nombre === null ? null : Math.trunc(nombre);
  }

  /**
   * Valide et normalise les données brutes d'une ligne.
   * Retourne un ProduitParseDto si valide, ou la liste des erreurs.
   */
  private validerEtNormaliser(
    donnees: Record<string, unknown>,
    numeroLigne: number,
  ): { produit: ProduitParseDto | null; champsEnErreur: string[] } {
    const champsEnErreur: string[] = [];
    const texte = (champ: string): string => {
      const valeur = donnees[champ];
      return valeur === null || valeur === undefined
        ? ''
        : String(valeur).replace(/\s+/g, ' ').trim();
    };

    const schemaProduit = [
      'categorie',
      'combustible',
      'materiau',
      'prix_indicatif',
      'masse',
      'rendement',
      'economie_combustible',
      'chambre_combustion',
      'epaisseur_insert',
      'epaisseur_coque',
      'hauteur_pose_marmite',
      'dimensions',
      'duree_vie',
      'norme_reference',
      'quantite',
      'conformite',
    ].some((champ) => Object.prototype.hasOwnProperty.call(donnees, champ));

    if (schemaProduit) {
      if (
        !texte('categorie') &&
        !texte('modele') &&
        !texte('modeles_disponibles') &&
        !texte('type_foyer')
      ) {
        champsEnErreur.push(
          'Champ obligatoire manquant ou vide : "categorie".',
        );
      }
    } else {
      for (const champ of CHAMPS_OBLIGATOIRES) {
        if (!texte(String(champ))) {
          champsEnErreur.push(
            `Champ obligatoire manquant ou vide : "${String(champ)}"`,
          );
        }
      }
    }

    const conformiteSaisie = texte('conformite');

    const nombre = (
      champ: string,
      libelle: string,
      maximum?: number,
    ): number | undefined => {
      const valeur = donnees[champ];
      if (
        valeur === null ||
        valeur === undefined ||
        String(valeur).trim() === ''
      ) {
        return undefined;
      }
      const resultat = this.convertirFlottant(valeur);
      if (
        resultat === null ||
        resultat < 0 ||
        (maximum !== undefined && resultat > maximum)
      ) {
        champsEnErreur.push(
          `Valeur invalide pour "${libelle}" : "${String(valeur)}".`,
        );
        return undefined;
      }
      return resultat;
    };

    const quantiteSaisie = donnees.quantite;
    const quantite =
      quantiteSaisie === null ||
      quantiteSaisie === undefined ||
      String(quantiteSaisie).trim() === ''
        ? 1
        : this.convertirFlottant(quantiteSaisie);
    if (
      quantite === null ||
      quantite <= 0 ||
      !Number.isSafeInteger(quantite)
    ) {
      champsEnErreur.push(
        `Valeur invalide pour "quantite" : "${String(quantiteSaisie)}". Une quantité entière positive est requise.`,
      );
    }

    const prixIndicatif = nombre('prix_indicatif', 'prix_indicatif_ar');
    const masse = nombre('masse', 'masse_kg');
    const rendement = nombre('rendement', 'rendement_pct', 100);
    const economieCombustible = nombre(
      'economie_combustible',
      'economie_combustible_pct',
      100,
    );
    const epaisseurInsert = nombre('epaisseur_insert', 'epaisseur_insert_mm');
    const epaisseurCoque = nombre('epaisseur_coque', 'epaisseur_coque_mm');
    const hauteurPoseMarmite = nombre(
      'hauteur_pose_marmite',
      'hauteur_pose_marmite_mm',
    );

    if (champsEnErreur.length > 0) {
      return { produit: null, champsEnErreur };
    }

    const categorie = texte('categorie') || texte('type_foyer');
    const modele =
      texte('modele') ||
      texte('modeles_disponibles') ||
      categorie;
    const materiau =
      texte('materiau') || texte('materiaux_utilises');
    const combustionChambre =
      texte('chambre_combustion') || undefined;
    const dimensions =
      texte('dimensions') || texte('dimensions_principales') || undefined;
    const dureeVie = texte('duree_vie') || texte('durabilite') || undefined;

    const produit = new ProduitParseDto();
    produit.numero_ligne = numeroLigne;
    produit.numero_serie = '';
    produit.type_foyer = texte('type_foyer') || categorie;
    produit.materiaux_utilises = texte('materiaux_utilises') || materiau;
    produit.modeles_disponibles =
      texte('modeles_disponibles') || modele;
    produit.masse_foyer =
      texte('masse_foyer') || (masse === undefined ? undefined : String(masse));
    produit.dimensions_principales =
      texte('dimensions_principales') || dimensions;
    produit.performance_bois_de_feu =
      texte('performance_bois_de_feu') || undefined;
    produit.performance_charbon_de_bois =
      texte('performance_charbon_de_bois') || undefined;
    produit.durabilite = texte('durabilite') || undefined;
    produit.capacite_de_production_par_atelier =
      texte('capacite_de_production_par_atelier') || undefined;
    produit.capacite_totale_de_production =
      texte('capacite_totale_de_production') || undefined;
    produit.capacite_de_stockage =
      texte('capacite_de_stockage') || undefined;
    produit.conformite = conformiteSaisie || 'Non renseignée';

    // Compatibilité avec les champs de l'entité Produit encore consommés ailleurs.
    produit.modele = modele;
    produit.combustible = texte('combustible');
    produit.categorie = categorie || modele;
    produit.materiau = materiau;
    produit.prix_indicatif = prixIndicatif;
    produit.masse = masse ?? this.convertirFlottant(produit.masse_foyer) ?? undefined;
    produit.rendement = rendement;
    produit.economie_combustible = economieCombustible;
    produit.dimensions = dimensions;
    produit.norme_reference = texte('norme_reference') || undefined;
    produit.chambre_combustion = combustionChambre;
    produit.epaisseur_insert = epaisseurInsert;
    produit.epaisseur_coque = epaisseurCoque;
    produit.hauteur_pose_marmite = hauteurPoseMarmite;
    produit.duree_vie = dureeVie;
    produit.quantite = quantite ?? 1;
    produit.unites = 1;

    return { produit, champsEnErreur: [] };
  }

  // ---------------------------------------------------------------------------
  // Méthodes utilitaires
  // ---------------------------------------------------------------------------

  /** Détecte si le buffer est un CSV (absence de signature XLSX/XLS) */
  private detecterCSV(buffer: Buffer): boolean {
    // Signature XLSX : PK (0x50 0x4B)
    if (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
      return false;
    }
    // Signature XLS (OLE2 Compound) : D0 CF 11 E0
    if (
      buffer.length >= 4 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0
    ) {
      return false;
    }
    return true;
  }

  /** Convertit un Buffer en Readable stream (nécessaire pour csv.read) */
  private bufferToStream(buffer: Buffer): Readable {
    const stream = new Readable();
    stream.push(buffer);
    stream.push(null);
    return stream;
  }

  /** Retourne un ResultatParseDto vide */
  private viderResultat(): ResultatParseDto {
    const r = new ResultatParseDto();
    r.produits = [];
    r.erreurs = [];
    r.total_lignes = 0;
    r.lignes_valides = 0;
    r.lignes_invalides = 0;
    return r;
  }
}
