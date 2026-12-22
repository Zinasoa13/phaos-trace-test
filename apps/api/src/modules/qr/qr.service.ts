import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { CodeQR, StatutCodeQr } from './entities/code-qr.entity';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from '../products/entities/produit.entity';
import { QrCodeGeneratorService } from './qr-code-generator.service';
import { QrStorageService } from './qr-storage/qr-storage.service';
import { LabelPdfService, EtiquettePdfItem } from './label-pdf/label-pdf.service';
import { AlerteAnomalieService } from './alerte-anomalie/alerte-anomalie.service';
import { AlerteAnomalie, TypeAnomalie } from './entities/alerte-anomalie.entity';
import {
  ENTREPOT_DEFAUT_ID,
  Entrepot,
} from '../entrepots/entities/entrepot.entity';
import {
  VerificationDoublonResultDto,
  TypeAnomalieDoublon,
  AnomalieDoublonItem,
  CodeQrValideItem,
} from './dto/verification-doublon-result.dto';
import { ActivateQrCodeDto } from './dto/activate-qr-code.dto';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';

/**
 * Résultat de la génération par lot des QR codes.
 */
export interface ResultatGenerationBatch {
  /** Nombre de numéros de série demandés. */
  nombre_saisies: number;
  /** Nombre de QR codes réellement créés. */
  nombres_generes: number;
  /** Numéros de série introuvables parmi les produits (non générés). */
  nombres_inconnus: string[];
  /** QR codes persistés (avec statut initial 'non-attribue'). */
  qrcodes: CodeQR[];
}

/**
 * Service de génération, de stockage, de persistance et d'export des QR codes (Tâches 3.2 & 3.4).
 */
@Injectable()
export class QrService {
  private readonly logger = new Logger(QrService.name);

  constructor(
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    private readonly qrCodeGeneratorService: QrCodeGeneratorService,
    private readonly qrStorageService: QrStorageService,
    private readonly labelPdfService: LabelPdfService,
    private readonly alerteAnomalieService: AlerteAnomalieService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // API publique
  // ---------------------------------------------------------------------------

  /**
   * Lit l'image PNG d'un QR code. Le disque de l'hébergeur peut être vidé à chaque
   * redémarrage : si le fichier manque, l'image est régénérée à partir du numéro de
   * série du produit, puis réenregistrée. Le scan identifie le produit par ce numéro
   * de série : l'image régénérée renvoie au même produit que l'étiquette imprimée.
   */
  async lireOuRegenererImage(code: string): Promise<Buffer> {
    try {
      return await this.qrStorageService.lireImage(code);
    } catch (erreur) {
      const codeQr = await this.codeQrRepository.findOne({ where: { code } });
      const produit = codeQr
        ? await this.produitRepository.findOne({
            where: codeQr.produit_id
              ? { id: codeQr.produit_id }
              : { code_qr_id: codeQr.id },
          })
        : null;
      if (!produit?.numero_serie) throw erreur;

      const generation =
        await this.qrCodeGeneratorService.genererQrCodeComplet(
          produit.numero_serie,
        );
      await this.qrStorageService.sauvegarderImage(generation.png_buffer, code);
      this.logger.warn(
        `Image QR "${code}" absente du disque : régénérée pour le produit ${produit.numero_serie}.`,
      );
      return generation.png_buffer;
    }
  }

  async listerPourEntreprise(user: User): Promise<CodeQR[]> {
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    const estSuperAdmin = role === RoleName.SUPERADMIN;
    if (!estSuperAdmin && !user.organizationId) {
      throw new ForbiddenException(
        'Aucune entreprise n’est associée à ce compte.',
      );
    }

    const qb = this.codeQrRepository
      .createQueryBuilder('codeQr')
      .leftJoinAndSelect('codeQr.produit', 'produit')
      .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
      .leftJoinAndSelect('produit.distribution', 'distribution')
      .orderBy('codeQr.date_generation', 'DESC');

    if (!estSuperAdmin) {
      qb.andWhere('lotProduit.id_entreprise_ref = :organizationId', {
        organizationId: user.organizationId,
      });
    }
    return qb.getMany();
  }

  /**
   * Génère des charges utiles signées en mémoire, sans stocker d'image ni créer
   * de ligne en base. La validation finale se charge de leur persistance.
   */
  async previsualiserBatch(
    numeroSeries: string[],
    referenceLot: string,
  ): Promise<{
    reference_lot: string;
    qrcodes: Array<{ numero_serie: string; code: string; payload: string }>;
  }> {
    const numeros = (numeroSeries ?? []).map((numeroSerie) =>
      String(numeroSerie ?? '').trim(),
    );
    const lot = String(referenceLot ?? '').trim();

    if (!lot) {
      throw new BadRequestException('La référence du lot est obligatoire.');
    }
    if (numeros.length === 0 || numeros.some((numeroSerie) => !numeroSerie)) {
      throw new BadRequestException(
        'La liste doit contenir au moins un numéro de série valide.',
      );
    }
    if (new Set(numeros).size !== numeros.length) {
      throw new BadRequestException(
        'Un numéro de série ne peut apparaître qu’une seule fois dans le lot.',
      );
    }

    const qrcodes = numeros.map((numeroSerie) => ({
      numero_serie: numeroSerie,
      code: this.genererCodeQr(numeroSerie),
      payload: this.qrCodeGeneratorService.genererPayload(numeroSerie).payload,
    }));
    const codes = qrcodes.map((qr) => qr.code);
    if (new Set(codes).size !== codes.length) {
      throw new ConflictException(
        'La génération a produit des codes QR dupliqués. Réessayez.',
      );
    }

    const codesExistants = await this.codeQrRepository.find({
      where: { code: In(codes) },
      select: { code: true },
    });
    if (codesExistants.length > 0) {
      throw new ConflictException(
        'Un code QR généré existe déjà. Relancez la génération du lot.',
      );
    }

    return { reference_lot: lot, qrcodes };
  }

  /**
   * Génère, stocke et persiste en lot les QR codes pour une liste de numéros
   * de série de produits.
   *
   * Chaque QR code est :
   *  - généré (payload signé HMAC + PNG HD + SVG),
   *  - enregistré sur le stockage (disque local) avec génération de l'`url_image`,
   *  - persisté en base dans `codes_qr` avec le statut initial `non-attribue`.
   *
   * L'insertion par lot (`save` transactionnel) est exécutée dans une seule
   * transaction : en cas d'interruption, aucune génération partielle n'est
   * validée côté base de données.
   *
   * @param numeroSeries Liste des numéros de série à traiter (ex: ["PHS-2026-FBA-000042"]).
   */
  async genererBatch(
    numeroSeries: string[],
  ): Promise<ResultatGenerationBatch> {
    const codes = [
      ...new Set(
        (numeroSeries ?? [])
          .map((code) => String(code ?? '').trim())
          .filter((code) => code.length > 0),
      ),
    ];

    if (codes.length === 0) {
      return {
        nombre_saisies: 0,
        nombres_generes: 0,
        nombres_inconnus: [],
        qrcodes: [],
      };
    }

    this.logger.log(
      `Génération par lot de QR codes : ${codes.length} demande(s) entrante(s).`,
    );

    // 1. Récupération des produits rattachés (un QR code par produit)
    const produits = await this.produitRepository.find({
      where: { numero_serie: In(codes) },
    });
    const produitsParSerie = new Map<string, Produit>();
    for (const produit of produits) {
      produitsParSerie.set(produit.numero_serie, produit);
    }

    // 2. Génération + stockage des images pour chaque produit connu
    const dossiers: {
      code: string;
      urlImage: string;
      produitId: string;
    }[] = [];
    const nombresInconnus: string[] = [];

    for (const numeroSerie of codes) {
      const produit = produitsParSerie.get(numeroSerie);
      if (!produit) {
        nombresInconnus.push(numeroSerie);
        continue;
      }

      const dossier = await this.genererEtEnregistrer(numeroSerie, produit);
      if (dossier) {
        dossiers.push(dossier);
      }
    }

    // 3. Insertion par lot (transaction unique) des QR codes avec statut initial
    const qrcodes: CodeQR[] = dossiers.map((dossier) =>
      this.codeQrRepository.create({
        code: dossier.code,
        url_image: dossier.urlImage,
        statut: StatutCodeQr.NON_ATTRIBUE,
        date_generation: new Date(),
        date_activation: undefined,
        produit_id: dossier.produitId,
      }),
    );

    let qrcodesCrees: CodeQR[] = [];
    if (qrcodes.length > 0) {
      await this.dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(CodeQR);
        qrcodesCrees = await repository.save(qrcodes);
      });
    }

    this.logger.log(
      `Génération par lot terminée : ${qrcodesCrees.length} QR code(s) créé(s), ${nombresInconnus.length} produit(s) inconnu(s).`,
    );

    return {
      nombre_saisies: codes.length,
      nombres_generes: qrcodesCrees.length,
      nombres_inconnus: nombresInconnus,
      qrcodes: qrcodesCrees,
    };
  }

  /**
   * Génère et retourne un QR code individuel pour un numéro de série donné.
   */
  async genererIndividuel(numeroSerie: string): Promise<CodeQR> {
    const produit = await this.produitRepository.findOne({
      where: { numero_serie: numeroSerie },
    });

    if (!produit) {
      throw new NotFoundException(
        `Aucun produit avec le numéro de série "${numeroSerie}" n'a été trouvé.`,
      );
    }

    const dossier = await this.genererEtEnregistrer(numeroSerie, produit);
    if (!dossier) {
      throw new NotFoundException(
        `Échec de la génération du QR code pour le numéro de série "${numeroSerie}".`,
      );
    }

    const [qrcode] = await this.dataSource.transaction(async (manager) => {
      const qrcodes = [
        this.codeQrRepository.create({
          code: dossier.code,
          url_image: dossier.urlImage,
          statut: StatutCodeQr.NON_ATTRIBUE,
          date_generation: new Date(),
          date_activation: undefined,
          produit_id: dossier.produitId,
        }),
      ];
      const repository = manager.getRepository(CodeQR);
      return repository.save(qrcodes);
    });

    return qrcode;
  }

  /**
   * Tâche 3.4 — Moteur de mise en page et export de planches d'étiquettes PDF.
   *
   * Récupère les QR codes et les produits rattachés au `lotId`
   * (via `lot_produit_id`, `lot_import_id` ou `reference_lot`), prépare les vignettes
   * avec QR codes HD (lus sur disque ou générés à la volée si absents),
   * et transmet le tout au LabelPdfService pour produire le flux PDF A4.
   *
   * @param lotId Identifiant UUID du lot ou code de référence de lot.
   * @returns Buffer binaire du PDF d'étiquettes A4.
   */
  async exporterPlanchePdf(lotId: string): Promise<Buffer> {
    if (!lotId || !lotId.trim()) {
      throw new BadRequestException(
        'Le paramètre lotId est obligatoire pour exporter la planche d\'étiquettes.',
      );
    }

    const cleanLotId = lotId.trim();

    // 1. Récupérer les produits liés au lotId
    const produits = await this.produitRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.codeQr', 'codeQr')
      .where('produit.lot_produit_id = :lotId', { lotId: cleanLotId })
      .orWhere('produit.lot_import_id = :lotId', { lotId: cleanLotId })
      .orWhere('produit.reference_lot = :lotId', { lotId: cleanLotId })
      .orderBy('produit.numero_serie', 'ASC')
      .getMany();

    if (produits.length === 0) {
      throw new NotFoundException(
        `Aucun produit trouvé pour le lot "${cleanLotId}".`,
      );
    }

    this.logger.log(
      `Préparation de la planche d'étiquettes pour le lot "${cleanLotId}" : ${produits.length} produit(s).`,
    );

    // 2. Pour chaque produit, récupérer ou générer le buffer PNG du QR code HD
    const items: EtiquettePdfItem[] = [];

    for (const produit of produits) {
      let pngBuffer: Buffer | null = null;

      // Essai 1 : lecture de l'image déjà stockée si le code QR existe
      if (produit.codeQr?.code) {
        try {
          pngBuffer = await this.qrStorageService.lireImage(produit.codeQr.code);
        } catch {
          pngBuffer = null;
        }
      }

      // Essai 2 : si absent du stockage, générer le QR code HD signé à la volée
      if (!pngBuffer) {
        const generation = await this.qrCodeGeneratorService.genererQrCodeComplet(
          produit.numero_serie,
        );
        pngBuffer = generation.png_buffer;
      }

      items.push({
        numero_serie: produit.numero_serie,
        modele: produit.modele || 'Foyer Amélioré',
        reference_lot: produit.reference_lot,
        qr_code_buffer: pngBuffer,
      });
    }

    // 3. Déléguer au service de rendu PDF A4
    return this.labelPdfService.genererPlancheEtiquettes(items, {
      lotId: cleanLotId,
      titre: `Planche Étiquettes - Lot ${cleanLotId}`,
    });
  }

  /**
   * Exporte en PDF une sélection de QR codes (la tranche affichée sur la page
   * « QR Code » du web). Limité à 50 codes par export ; un responsable
   * entreprise ne peut exporter que les QR codes des lots de son entreprise.
   */
  async exporterSelectionPdf(
    ids: string[],
    user: User,
    libelleTranche?: string,
  ): Promise<Buffer> {
    const identifiants = Array.from(
      new Set(ids.map((id) => id.trim()).filter(Boolean)),
    );
    if (identifiants.length === 0) {
      throw new BadRequestException(
        'Aucun QR code sélectionné pour l’export PDF.',
      );
    }
    if (identifiants.length > 50) {
      throw new BadRequestException(
        'L’export PDF est limité à 50 QR codes à la fois.',
      );
    }
    const formatUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (identifiants.some((id) => !formatUuid.test(id))) {
      throw new BadRequestException('Identifiant de QR code invalide.');
    }

    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    const qb = this.codeQrRepository
      .createQueryBuilder('codeQr')
      .leftJoinAndSelect('codeQr.produit', 'produit')
      .leftJoinAndSelect('produit.lotProduit', 'lotProduit')
      .where('codeQr.id IN (:...identifiants)', { identifiants });
    if (role === RoleName.RESPONSABLE_ENTREPRISE) {
      if (!user.organizationId) {
        throw new ForbiddenException(
          'Aucune entreprise n’est associée à ce compte.',
        );
      }
      qb.andWhere('lotProduit.id_entreprise_ref = :organizationId', {
        organizationId: user.organizationId,
      });
    }
    const codes = await qb.getMany();
    if (codes.length !== identifiants.length) {
      throw new NotFoundException(
        'Certains QR codes sont introuvables ou hors de votre périmètre.',
      );
    }
    const parId = new Map(codes.map((code) => [code.id, code]));
    const ordonnes = identifiants.map((id) => parId.get(id) as CodeQR);

    const images = new Map<string, Buffer | null>();
    for (const code of ordonnes) {
      let png: Buffer | null = null;
      try {
        png = await this.lireOuRegenererImage(code.code);
      } catch {
        png = null;
      }
      images.set(code.id, png);
    }

    const { default: PDFDocument } = await import('pdfkit');
    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      bufferPages: true,
      info: { Title: 'QR codes PHAOS COOKTRACE', Author: 'Cabinet PHAOS' },
    });
    const morceaux: Buffer[] = [];
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    const termine = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(morceaux)));
      doc.on('error', reject);
    });

    const gauche = 40;
    const largeur = doc.page.width - 80;
    const encre = '#0F172A';
    const gris = '#64748B';
    const bordure = '#E2E8F0';
    const dateFr = (valeur?: Date | null) =>
      valeur ? new Date(valeur).toLocaleDateString('fr-FR') : '—';

    const entete = () => {
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#EA580C')
        .text('PHAOS COOKTRACE', gauche, 40);
      doc
        .font('Helvetica-Bold')
        .fontSize(16)
        .fillColor(encre)
        .text('QR codes des foyers', gauche, 52);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(gris)
        .text(
          `${libelleTranche ? `${libelleTranche} · ` : ''}${ordonnes.length} QR code(s) · Généré le ${new Date().toLocaleDateString('fr-FR')}`,
          gauche,
          72,
        );
      doc
        .moveTo(gauche, 90)
        .lineTo(gauche + largeur, 90)
        .lineWidth(0.6)
        .strokeColor(bordure)
        .stroke();
      return 100;
    };

    const tailleQr = 110;
    const hauteurLigne = tailleQr + 16;
    let y = entete();
    for (const code of ordonnes) {
      if (y + hauteurLigne > doc.page.height - 60) {
        doc.addPage();
        y = entete();
      }
      const png = images.get(code.id);
      if (png) {
        doc.image(png, gauche, y + 8, { fit: [tailleQr, tailleQr] });
      } else {
        doc
          .rect(gauche, y + 8, tailleQr, tailleQr)
          .lineWidth(0.6)
          .strokeColor(bordure)
          .stroke();
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(gris)
          .text('Image QR indisponible', gauche, y + 8 + tailleQr / 2 - 4, {
            width: tailleQr,
            align: 'center',
          });
      }
      const xTexte = gauche + tailleQr + 18;
      const largeurTexte = largeur - tailleQr - 18;
      const produit = code.produit;
      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .fillColor(encre)
        .text(produit?.numero_serie ?? '—', xTexte, y + 12, {
          width: largeurTexte,
        });
      const lignes: Array<[string, string]> = [
        ['Modèle', produit?.modele || 'Non renseigné'],
        ['Lot', produit?.reference_lot || '—'],
        ['Statut', code.statut],
        ['Activation / création', dateFr(code.date_activation ?? code.date_generation)],
        ['Code', code.code],
      ];
      let yTexte = y + 34;
      for (const [libelle, valeur] of lignes) {
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(gris)
          .text(`${libelle} : `, xTexte, yTexte, {
            continued: true,
            width: largeurTexte,
          })
          .font('Helvetica')
          .fillColor(encre)
          .text(valeur);
        yTexte = doc.y + 3;
      }
      y += hauteurLigne;
      doc
        .moveTo(gauche, y)
        .lineTo(gauche + largeur, y)
        .lineWidth(0.4)
        .strokeColor(bordure)
        .stroke();
    }

    const pages = doc.bufferedPageRange();
    for (let i = pages.start; i < pages.start + pages.count; i += 1) {
      doc.switchToPage(i);
      const margeBasse = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor(gris)
        .text(
          `© ${new Date().getFullYear()} Cabinet PHAOS — PHAOS COOKTRACE · page ${i - pages.start + 1}/${pages.count}`,
          gauche,
          doc.page.height - 30,
          { width: largeur, align: 'center', lineBreak: false },
        );
      doc.page.margins.bottom = margeBasse;
    }
    doc.end();
    return termine;
  }

  /**
   * Tâche 4.1 — Moteur de détection de doublons et contrôle d'intégrité avant activation.
   *
   * Inspecte l'ensemble des identifiants (UUID ou code textuel) de QR codes à activer :
   * 1. Détecte les doublons intra-sélection (même identifiant saisi plusieurs fois).
   * 2. Exécute la requête d'unicité et d'intégrité croisant les tables `codes_qr` et `produits`.
   * 3. Vérifie l'existence en base pour chaque identifiant.
   * 4. Vérifie que chaque QR code cible est obligatoirement au statut préalable `non-attribue`.
   *    (Les codes déjà au statut 'active', 'bloque' ou 'distribue' sont immédiatement isolés en anomalie).
   * 5. Contrôle les collisions inter-lots et l'intégrité référentielle de la liaison 1-à-1 vers le produit.
   * 6. Retourne une distinction claire entre les éléments sains/conformes et les anomalies détaillées.
   *
   * @param listeCodeQrIds Liste d'identifiants UUID ou de codes textuels (ex: ['QR-PHS-2026-FBA-000042']).
   * @returns VerificationDoublonResultDto structurant les éléments sains et les anomalies.
   */
  async verifierDoublon(
    listeCodeQrIds: string[],
  ): Promise<VerificationDoublonResultDto> {
    const resultat = new VerificationDoublonResultDto();
    const anomalies: AnomalieDoublonItem[] = [];
    const valides: CodeQrValideItem[] = [];

    const saisies = (listeCodeQrIds ?? [])
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0);

    resultat.total_soumis = saisies.length;

    if (saisies.length === 0) {
      resultat.total_valides = 0;
      resultat.total_anomalies = 0;
      resultat.est_valide = true;
      resultat.valides = [];
      resultat.anomalies = [];
      return resultat;
    }

    // 1. Détection des doublons intra-lot / intra-sélection
    const occurrences = new Map<string, number>();
    for (const item of saisies) {
      occurrences.set(item, (occurrences.get(item) ?? 0) + 1);
    }

    const idsUniques: string[] = [];
    const doublonsIntraDetectes = new Set<string>();

    for (const item of saisies) {
      const count = occurrences.get(item) ?? 0;
      if (count > 1) {
        if (!doublonsIntraDetectes.has(item)) {
          doublonsIntraDetectes.add(item);
          anomalies.push({
            id_ou_code: item,
            type_anomalie: TypeAnomalieDoublon.DOUBLON_INTRA_SELECTION,
            motif: `Doublon intra-sélection : cet identifiant apparaît ${count} fois dans la liste soumise pour activation.`,
          });
        }
      } else {
        idsUniques.push(item);
      }
    }

    if (idsUniques.length === 0) {
      resultat.total_valides = 0;
      resultat.total_anomalies = anomalies.length;
      resultat.est_valide = false;
      resultat.valides = [];
      resultat.anomalies = anomalies;
      return resultat;
    }

    // 2. Requête d'intégrité croisant les tables `codes_qr` et `produits`
    const isUuid = (val: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

    const uuids = idsUniques.filter(isUuid);
    const codes = idsUniques.filter((val) => !isUuid(val));

    const qb = this.codeQrRepository
      .createQueryBuilder('codeQr')
      .leftJoinAndSelect('codeQr.produit', 'produit');

    if (uuids.length > 0 && codes.length > 0) {
      qb.where('codeQr.id IN (:...uuids) OR codeQr.code IN (:...codes)', {
        uuids,
        codes,
      });
    } else if (uuids.length > 0) {
      qb.where('codeQr.id IN (:...uuids)', { uuids });
    } else {
      qb.where('codeQr.code IN (:...codes)', { codes });
    }

    const qrEnBase = await qb.getMany();

    // Indexer les résultats en base par ID et par Code
    const qrParId = new Map<string, CodeQR>();
    const qrParCode = new Map<string, CodeQR>();
    for (const qr of qrEnBase) {
      qrParId.set(qr.id, qr);
      qrParCode.set(qr.code, qr);
    }

    // 3. Détection inter-lots, contrôle de statut préalable et intégrité produit
    const produitsVusDansLot = new Set<string>();

    for (const item of idsUniques) {
      const qr = qrParId.get(item) ?? qrParCode.get(item);

      // Cas A : Inexistant en base
      if (!qr) {
        anomalies.push({
          id_ou_code: item,
          type_anomalie: TypeAnomalieDoublon.CODE_INEXISTANT,
          motif: `Code QR introuvable en base de données pour "${item}".`,
        });
        continue;
      }

      // Un QR actif avec un produit encore en attente peut être resoumis
      // pour réparer le stock après une activation antérieure incomplète.
      const produitARegulariser =
        qr.statut === StatutCodeQr.ACTIVE &&
        qr.produit?.statut_stock === StatutStock.EN_ATTENTE;

      // Cas B : statut préalable invalide
      if (qr.statut !== StatutCodeQr.NON_ATTRIBUE && !produitARegulariser) {
        let typeAnomalie = TypeAnomalieDoublon.STATUT_INVALIDE;
        let motif = `Le QR code est au statut "${qr.statut}" (attendu : "${StatutCodeQr.NON_ATTRIBUE}").`;

        if (qr.statut === StatutCodeQr.ACTIVE) {
          typeAnomalie = TypeAnomalieDoublon.DEJA_ACTIVE;
          motif = `Code déjà activé par le passé le ${qr.date_activation ? qr.date_activation.toISOString() : 'date inconnue'}.`;
        } else if (qr.statut === StatutCodeQr.BLOQUE) {
          typeAnomalie = TypeAnomalieDoublon.CODE_BLOQUE;
          motif = `Ce QR code est actuellement bloqué et ne peut être activé.`;
        } else if (qr.statut === StatutCodeQr.DISTRIBUE) {
          typeAnomalie = TypeAnomalieDoublon.DEJA_DISTRIBUE;
          motif = `Ce QR code est déjà distribué sur le terrain.`;
        }

        anomalies.push({
          id_ou_code: item,
          code_qr_id: qr.id,
          code: qr.code,
          numero_serie: qr.produit?.numero_serie,
          produit_id: qr.produit_id,
          type_anomalie: typeAnomalie,
          motif,
          statut_actuel: qr.statut,
          date_activation: qr.date_activation,
        });
        continue;
      }

      // Cas C : Produit associé manquant
      if (!qr.produit || !qr.produit_id) {
        anomalies.push({
          id_ou_code: item,
          code_qr_id: qr.id,
          code: qr.code,
          type_anomalie: TypeAnomalieDoublon.PRODUIT_MANQUANT,
          motif: `Aucun produit associé à ce QR code (violation d'intégrité référentielle).`,
          statut_actuel: qr.statut,
        });
        continue;
      }

      // Cas D : Collision de produit dans la même sélection
      if (produitsVusDansLot.has(qr.produit_id)) {
        anomalies.push({
          id_ou_code: item,
          code_qr_id: qr.id,
          code: qr.code,
          numero_serie: qr.produit.numero_serie,
          produit_id: qr.produit_id,
          type_anomalie: TypeAnomalieDoublon.COLLISION_PRODUIT,
          motif: `Le produit "${qr.produit.numero_serie}" (id: ${qr.produit_id}) est déjà référencé par un autre QR code dans cette sélection.`,
          statut_actuel: qr.statut,
        });
        continue;
      }
      produitsVusDansLot.add(qr.produit_id);

      // Succès : QR sain, unique et activable ou à régulariser.
      valides.push({
        id: qr.id,
        code: qr.code,
        produit_id: qr.produit_id,
        numero_serie: qr.produit.numero_serie,
        modele: qr.produit.modele,
        statut: qr.statut,
        date_generation: qr.date_generation,
      });
    }

    resultat.total_valides = valides.length;
    resultat.total_anomalies = anomalies.length;
    resultat.est_valide = anomalies.length === 0;
    resultat.valides = valides;
    resultat.anomalies = anomalies;

    const anomaliesQrPersistables = new Set<TypeAnomalieDoublon>([
      TypeAnomalieDoublon.DOUBLON_INTRA_SELECTION,
      TypeAnomalieDoublon.DEJA_ACTIVE,
      TypeAnomalieDoublon.CODE_BLOQUE,
      TypeAnomalieDoublon.DEJA_DISTRIBUE,
      TypeAnomalieDoublon.STATUT_INVALIDE,
      TypeAnomalieDoublon.COLLISION_PRODUIT,
    ]);
    for (const anomalie of anomalies) {
      if (
        !anomalie.code_qr_id ||
        !anomaliesQrPersistables.has(anomalie.type_anomalie)
      ) {
        continue;
      }
      await this.alerteAnomalieService.declencherAlerte({
        type_anomalie: TypeAnomalie.DOUBLON_QR,
        description: anomalie.motif,
        code_qr_id: anomalie.code_qr_id,
        numero_serie: anomalie.numero_serie,
        produit_id: anomalie.produit_id,
        metadata: {
          code_qr: anomalie.code,
          type_detection: anomalie.type_anomalie,
          statut_actuel: anomalie.statut_actuel,
        },
      });
    }

    this.logger.log(
      `Vérification de doublons terminée : ${valides.length} valide(s), ${anomalies.length} anomalie(s) sur ${saisies.length} soumis.`,
    );

    return resultat;
  }

  /**
   * Tâche 4.2 — Procédure de blocage automatique des QR codes doublons et génération d'alerte rouge.
   *
   * 1. Bascule immédiatement le statut du CodeQR ciblé à 'bloque'.
   * 2. Déclenche une alerte anomalie rouge de gravité maximale ('grave', DOUBLON_QR).
   * 3. Met à jour le produit rattaché pour le rendre inaccessible à toute distribution.
   * 4. Journalise l'incident de sécurité dans les logs d'audit.
   * 5. Émet l'alerte en temps réel via WebSocket vers l'interface Superadmin.
   *
   * @param qrId Identifiant UUID ou code textuel du QR code.
   * @param motif Description détaillée du motif du blocage.
   * @param userId Identifiant optionnel de l'utilisateur ou agent ayant provoqué l'action.
   */
  async bloquer(
    qrId: string,
    motif: string,
    userId?: string,
  ): Promise<{ codeQr: CodeQR; alerte: AlerteAnomalie }> {
    if (!qrId || !qrId.trim()) {
      throw new BadRequestException('Identifiant de QR code obligatoire pour le blocage.');
    }

    const cleanId = qrId.trim();

    // 1. Rechercher le code QR avec son produit rattaché
    const codeQr = await this.codeQrRepository
      .createQueryBuilder('codeQr')
      .leftJoinAndSelect('codeQr.produit', 'produit')
      .where('codeQr.id = :id', { id: cleanId })
      .orWhere('codeQr.code = :code', { code: cleanId })
      .getOne();

    if (!codeQr) {
      throw new NotFoundException(
        `Code QR avec l'identifiant ou code "${cleanId}" introuvable.`,
      );
    }

    // 2. Basculer immédiatement le statut à 'bloque'
    codeQr.statut = StatutCodeQr.BLOQUE;
    const codeQrSauvegarde = await this.codeQrRepository.save(codeQr);

    // 3. Mettre à jour le produit lié pour interdire tout mouvement
    if (codeQr.produit) {
      const motifs = codeQr.produit.motifs_non_conformite || [];
      const nouveauMotif = `QR_CODE_BLOQUE: ${motif || 'Doublon ou anomalie critique détectée'}`;
      if (!motifs.includes(nouveauMotif)) {
        motifs.push(nouveauMotif);
      }
      codeQr.produit.motifs_non_conformite = motifs;
      codeQr.produit.score_risque = 1.0;
      await this.produitRepository.save(codeQr.produit);
    }

    // 4. Déclencher l'alerte rouge (gravité 'grave', enregistrée en base, audit + WebSocket)
    const alerte = await this.alerteAnomalieService.declencherAlerte({
      type_anomalie: TypeAnomalie.DOUBLON_QR,
      description:
        motif ||
        `QR Code "${codeQr.code}" bloqué d'urgence suite à une détection de doublon/collision.`,
      code_qr_id: codeQr.id,
      numero_serie: codeQr.produit?.numero_serie,
      produit_id: codeQr.produit_id,
      metadata: {
        code_qr: codeQr.code,
        date_blocage: new Date().toISOString(),
        motif,
      },
      userId,
    });

    this.logger.warn(
      `[QrService] Code QR "${codeQr.code}" (id=${codeQr.id}) basculé à l'état BLOQUÉ. Alerte rouge générée.`,
    );

    return { codeQr: codeQrSauvegarde, alerte };
  }

  /**
   * Tâche 4.3 — Mécanisme de régénération unitaire de QR code pour produit ciblé.
   *
   * 1. Recherche le produit ciblé (par UUID, numéro de série ou liaison QR).
   * 2. Marque l'ancien CodeQR lié comme révoqué/bloqué ('bloque').
   * 3. Génère un nouveau QR code cryptographique sain avec nouvelle image PNG HD.
   * 4. Enregistre le nouveau CodeQR avec le statut initial 'non-attribue'.
   * 5. Met à jour la liaison du Produit vers le nouveau CodeQR sain.
   * 6. Bascule l'anomalie associée en statut 'en_cours' avec détails de la régénération.
   * 7. Journalise l'audit et émet la mise à jour temps réel WebSocket.
   *
   * @param produitId Identifiant UUID du produit, numéro de série ou identifiant de QR.
   * @param userId Identifiant optionnel du Superadmin.
   */
  async regenerer(
    produitId: string,
    userId?: string,
  ): Promise<{
    produit: Produit;
    ancienCodeQr?: CodeQR;
    nouveauCodeQr: CodeQR;
    alerte?: AlerteAnomalie | null;
  }> {
    if (!produitId || !produitId.trim()) {
      throw new BadRequestException(
        'Identifiant de produit obligatoire pour la régénération.',
      );
    }

    const cleanId = produitId.trim();

    // 1. Rechercher le produit ciblé
    const produit = await this.produitRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.codeQr', 'codeQr')
      .where('produit.id = :id', { id: cleanId })
      .orWhere('produit.numero_serie = :id', { id: cleanId })
      .orWhere('produit.code_qr_id = :id', { id: cleanId })
      .getOne();

    if (!produit) {
      // Si l'identifiant passé était celui d'un QR code, tenter de retrouver le produit via le CodeQR
      const qrDirect = await this.codeQrRepository.findOne({
        where: [{ id: cleanId }, { code: cleanId }],
      });
      if (qrDirect?.produit_id) {
        return this.regenerer(qrDirect.produit_id, userId);
      }
      throw new NotFoundException(
        `Produit avec l'identifiant ou référence "${cleanId}" introuvable.`,
      );
    }

    // 2. Révoquer / bloquer définitivement l'ancien CodeQR s'il existe
    let ancienCodeQr: CodeQR | undefined = produit.codeQr;
    if (!ancienCodeQr && produit.code_qr_id) {
      ancienCodeQr =
        (await this.codeQrRepository.findOne({
          where: { id: produit.code_qr_id },
        })) || undefined;
    }

    if (ancienCodeQr) {
      ancienCodeQr.statut = StatutCodeQr.BLOQUE;
      await this.codeQrRepository.save(ancienCodeQr);
      this.logger.warn(
        `[QrService] Ancien QR code "${ancienCodeQr.code}" (id=${ancienCodeQr.id}) révoqué/bloqué pour le produit "${produit.numero_serie}".`,
      );
    }

    // 3. Génération cryptographique neuve du QR code (HMAC + PNG HD)
    const resultatGen =
      await this.qrCodeGeneratorService.genererQrCodeComplet(
        produit.numero_serie,
      );

    // Déterminer un code métier unique garanti sans collision
    const serieSanitise = produit.numero_serie.replace(/[^A-Za-z0-9]/g, '');
    const timestampSuffix = Date.now().toString(36).toUpperCase();
    const nouveauCode = `QR-${serieSanitise}-R${timestampSuffix}`;

    // 4. Stocker la nouvelle image PNG HD
    const urlImage = await this.qrStorageService.sauvegarderImage(
      resultatGen.png_buffer,
      nouveauCode,
    );

    // 5. Créer et persister le nouveau CodeQR au statut initial 'non-attribue'
    const nouveauCodeQr = this.codeQrRepository.create({
      code: nouveauCode,
      url_image: urlImage,
      statut: StatutCodeQr.NON_ATTRIBUE,
      date_generation: new Date(),
      date_activation: undefined,
      produit_id: produit.id,
    });

    const nouveauCodeQrSauvegarde =
      await this.codeQrRepository.save(nouveauCodeQr);

    // 6. Mettre à jour la liaison du Produit vers le nouveau CodeQR sain
    produit.codeQr = nouveauCodeQrSauvegarde;
    produit.code_qr_id = nouveauCodeQrSauvegarde.id;
    // Nettoyer les motifs d'anomalie liés au blocage précédent
    if (produit.motifs_non_conformite) {
      produit.motifs_non_conformite =
        produit.motifs_non_conformite.filter(
          (m) => !m.startsWith('QR_CODE_BLOQUE'),
        );
    }
    produit.score_risque = 0;
    const produitMisAJour = await this.produitRepository.save(produit);

    // 7. Mettre à jour l'anomalie associée vers le statut 'en_cours'
    const alerte =
      await this.alerteAnomalieService.marquerRegenerationEnCours(
        produit.id,
        {
          ancienCodeQrId: ancienCodeQr?.id,
          nouveauCodeQrId: nouveauCodeQrSauvegarde.id,
          nouveauCode: nouveauCodeQrSauvegarde.code,
          dateRegeneration: new Date(),
        },
      );

    this.logger.log(
      `[QrService] Régénération unitaire réussie pour le produit "${produit.numero_serie}". Nouveau QR: ${nouveauCodeQrSauvegarde.code} (statut: ${nouveauCodeQrSauvegarde.statut}).`,
    );

    return {
      produit: produitMisAJour,
      ancienCodeQr,
      nouveauCodeQr: nouveauCodeQrSauvegarde,
      alerte,
    };
  }

  /**
   * Active physiquement un produit à partir d'un QR, d'un numéro de série
   * et d'une preuve photographique.
   */
  async activerQrPhysique(
    dto: ActivateQrCodeDto,
    photo: Express.Multer.File,
    userId: string,
  ): Promise<{
    qr_id: string;
    code: string;
    produit_id: string;
    numero_serie: string;
    statut_qr: StatutCodeQr.ACTIVE;
    statut_produit: StatutStock.EN_STOCK;
    date_activation: Date;
    preuve_photo: string;
  }> {
    const numeroSerie = String(dto.numero_serie ?? '').trim();
    const qrCode = String(dto.qr_code ?? '').trim();
    const produitId = String(dto.produit_id ?? '').trim();
    if (!numeroSerie) {
      throw new BadRequestException('Le numéro de série est obligatoire.');
    }
    if (!qrCode && !produitId) {
      throw new BadRequestException('Le produit ou le code QR est obligatoire.');
    }

    let produitConnuId = produitId;
    if (!produitConnuId && qrCode) {
      const qrTemporaire = await this.codeQrRepository.findOne({
        where: { code: qrCode },
        select: { produit_id: true },
      });
      produitConnuId = qrTemporaire?.produit_id ?? '';
    }
    if (!produitConnuId) {
      // Le QR physique encode une URL signée (`…/{numero_serie}?s=…`) et non
      // le code interne : le numéro de série reste la source de vérité.
      const produitParSerie = await this.produitRepository.findOne({
        where: { numero_serie: numeroSerie },
        select: { id: true },
      });
      produitConnuId = produitParSerie?.id ?? '';
    }
    if (!produitConnuId) {
      throw new NotFoundException('Produit associé au QR code introuvable.');
    }

    const produitAttendu = await this.produitRepository.findOne({
      where: { id: produitConnuId },
      select: {
        id: true,
        numero_serie: true,
        entrepot_id: true,
        unites: true,
        statut_stock: true,
      },
    });
    if (!produitAttendu) {
      throw new NotFoundException('Produit introuvable.');
    }
    if (produitAttendu.numero_serie !== numeroSerie) {
      throw new ConflictException(
        'Le numéro de série ne correspond pas au produit ou au code QR scanné.',
      );
    }

    const preuveUrl = await this.qrStorageService.sauvegarderPreuveActivation(
      photo.buffer,
      produitAttendu.id,
      numeroSerie,
    );
    const dateActivation = new Date();

    try {
      const resultat = await this.dataSource.transaction(async (manager) => {
        const codeQrRepo = manager.getRepository(CodeQR);
        const produitRepo = manager.getRepository(Produit);
        let codeQr = qrCode
          ? await codeQrRepo.findOne({
              where: { code: qrCode },
              relations: { produit: true },
            })
          : null;
        if (!codeQr) {
          // QR scanné sous forme d'URL signée : on retombe sur le code QR
          // rattaché au produit identifié par le numéro de série.
          codeQr = await codeQrRepo.findOne({
            where: { produit_id: produitAttendu.id },
            relations: { produit: true },
          });
        }

        if (!codeQr) {
          throw new NotFoundException('Code QR introuvable.');
        }
        if (codeQr.statut === StatutCodeQr.BLOQUE) {
          throw new ConflictException(
            'Ce QR code est bloqué et ne peut pas être activé.',
          );
        }
        if (codeQr.statut === StatutCodeQr.ACTIVE) {
          throw new ConflictException('Ce QR code est déjà activé.');
        }
        if (!codeQr.produit_id || codeQr.produit_id !== produitAttendu.id) {
          throw new ConflictException(
            'Le QR code ne correspond pas au produit sélectionné.',
          );
        }

        const produit = await produitRepo.findOne({
          where: { id: codeQr.produit_id },
          select: {
            id: true,
            numero_serie: true,
            statut_stock: true,
            statut_conformite: true,
            entrepot_id: true,
            unites: true,
          },
        });
        if (!produit) {
          throw new NotFoundException('Produit introuvable.');
        }
        if (produit.numero_serie !== numeroSerie) {
          throw new ConflictException(
            'Le numéro de série ne correspond pas au produit associé.',
          );
        }
        if (
          produit.statut_conformite === StatutConformite.NON_CONFORME ||
          produit.statut_conformite === StatutConformite.NON_CONFORME_MINEUR ||
          produit.statut_conformite === StatutConformite.NON_CONFORME_MAJEUR
        ) {
          throw new ConflictException('Le produit est non conforme.');
        }

        const qrUpdate = await codeQrRepo.update(
          { id: codeQr.id, statut: StatutCodeQr.NON_ATTRIBUE },
          { statut: StatutCodeQr.ACTIVE, date_activation: dateActivation },
        );
        if (qrUpdate.affected !== 1) {
          throw new ConflictException(
            'Le QR code a changé d’état pendant l’activation.',
          );
        }

        if (produit.statut_stock !== StatutStock.EN_STOCK) {
          const entrepotId = produit.entrepot_id || ENTREPOT_DEFAUT_ID;
          const unites = produit.unites ?? 1;
          if (!Number.isInteger(unites) || unites <= 0) {
            throw new ConflictException('La quantité du produit est invalide.');
          }
          const stockUpdate = await manager
            .getRepository(Entrepot)
            .increment({ id: entrepotId }, 'stock_disponible', unites);
          if (stockUpdate.affected !== 1) {
            throw new NotFoundException('Entrepôt du produit introuvable.');
          }
        }

        await produitRepo.update(
          { id: produit.id },
          {
            statut_stock: StatutStock.EN_STOCK,
            statut_conformite: StatutConformite.VALIDE,
          },
        );

        return { codeQr, produit };
      });

      await this.alerteAnomalieService.enregistrerAudit({
        nombreActives: 1,
        userId,
        details: {
          mode: 'activation_physique',
          qr_id: resultat.codeQr.id,
          code: resultat.codeQr.code,
          produit_id: resultat.produit.id,
          numero_serie: numeroSerie,
          preuve_photo: preuveUrl,
          date_activation: dateActivation.toISOString(),
        },
      });

      this.eventEmitter?.emit('produit.active', {
        produit_id: resultat.produit.id,
        numero_serie: numeroSerie,
        qr_id: resultat.codeQr.id,
        code: resultat.codeQr.code,
        date_activation: dateActivation,
        acteur_id: userId,
      });
      this.eventEmitter?.emit('stock.mouvement', {
        mouvement_id: resultat.codeQr.id,
        type: 'entree_activation_produit',
        produit_ids: [resultat.produit.id],
        date: dateActivation,
      });
      this.alerteAnomalieService['qrAlertsGateway']?.emettreQrActive({
        qr_id: resultat.codeQr.id,
        code: resultat.codeQr.code,
        produit_id: resultat.produit.id,
        numero_serie: numeroSerie,
        statut_qr: StatutCodeQr.ACTIVE,
        statut_produit: StatutStock.EN_STOCK,
        date_activation: dateActivation,
      });

      return {
        qr_id: resultat.codeQr.id,
        code: resultat.codeQr.code,
        produit_id: resultat.produit.id,
        numero_serie: numeroSerie,
        statut_qr: StatutCodeQr.ACTIVE,
        statut_produit: StatutStock.EN_STOCK,
        date_activation: dateActivation,
        preuve_photo: preuveUrl,
      };
    } catch (error) {
      await this.qrStorageService.supprimerPreuveActivation(preuveUrl);
      throw error;
    }
  }

  /**
   * Tâche 4.4 — Traitement transactionnel de l'activation en masse et passage en stock disponible.
   *
   * Sous transaction ACID atomique :
   * 1. Bascule les enregistrements CodeQR sélectionnés au statut 'active' avec date_activation = NOW().
   * 2. Bascule les enregistrements Produit correspondants au statut_stock = 'en_stock'
   *    et statut_conformite = 'valide'.
   * 3. Annule l'ensemble de l'opération (rollback) si la moindre erreur survient.
   * 4. Émet un événement d'audit après commit réussi de la transaction.
   *
   * @param listeIds Liste des identifiants des QR codes à activer.
   * @param userId Identifiant optionnel de l'utilisateur exécutant l'action.
   */
  async activerEnMasse(
    listeIds: string[],
    userId?: string,
  ): Promise<{
    success: boolean;
    nombre_actives: number;
    date_activation: Date;
    ids_actives: string[];
  }> {
    if (!listeIds || listeIds.length === 0) {
      throw new BadRequestException(
        'La liste des identifiants à activer ne peut pas être vide.',
      );
    }

    const cleanIds = [
      ...new Set(
        listeIds
          .map((id) => String(id ?? '').trim())
          .filter((id) => id.length > 0),
      ),
    ];

    if (cleanIds.length === 0) {
      throw new BadRequestException(
        'La liste des identifiants à activer ne peut pas être vide.',
      );
    }

    const dateActivation = new Date();
    let idsProduitsActives: string[] = [];

    // 1. Exécution sous transaction ACID (rollback total si la moindre erreur survient)
    await this.dataSource.transaction(async (manager) => {
      const codeQrRepo = manager.getRepository(CodeQR);
      const produitRepo = manager.getRepository(Produit);
      const codesQr = await codeQrRepo.find({
        where: { id: In(cleanIds) },
        select: { id: true, produit_id: true, statut: true },
      });

      if (
        codesQr.length !== cleanIds.length ||
        codesQr.some((codeQr) => !codeQr.produit_id)
      ) {
        throw new BadRequestException(
          'Chaque QR code doit être rattaché à un produit pour être activé.',
        );
      }

      if (
        codesQr.some(
          (codeQr) =>
            codeQr.statut !== StatutCodeQr.NON_ATTRIBUE &&
            codeQr.statut !== StatutCodeQr.ACTIVE,
        )
      ) {
        throw new ConflictException(
          'Seuls les QR en attente ou actifs à régulariser peuvent être traités.',
        );
      }

      const idsProduits = [
        ...new Set(
          codesQr
            .map((codeQr) => codeQr.produit_id)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      idsProduitsActives = idsProduits;
      const produits = await produitRepo.find({
        where: { id: In(idsProduits) },
        select: {
          id: true,
          statut_stock: true,
          statut_conformite: true,
          entrepot_id: true,
          unites: true,
        },
      });

      if (produits.length !== idsProduits.length) {
        throw new BadRequestException(
          'Chaque QR code doit être rattaché à un produit existant.',
        );
      }

      const produitParId = new Map(produits.map((produit) => [produit.id, produit]));
      if (
        produits.some(
          (produit) =>
            (produit.statut_stock !== StatutStock.EN_ATTENTE &&
              produit.statut_stock !== StatutStock.EN_STOCK) ||
            produit.statut_conformite === StatutConformite.NON_CONFORME ||
            produit.statut_conformite === StatutConformite.NON_CONFORME_MINEUR ||
            produit.statut_conformite === StatutConformite.NON_CONFORME_MAJEUR,
        ) ||
        codesQr.some((codeQr) => {
          const produit = codeQr.produit_id
            ? produitParId.get(codeQr.produit_id)
            : undefined;
          return (
            codeQr.statut === StatutCodeQr.ACTIVE &&
            produit?.statut_stock !== StatutStock.EN_ATTENTE
          );
        })
      ) {
        throw new ConflictException(
          'Les produits non conformes ou déjà régularisés ne peuvent pas être activés.',
        );
      }

      const entreesStockParEntrepot = new Map<string, number>();
      for (const produit of produits) {
        if (produit.statut_stock === StatutStock.EN_STOCK) continue;
        const unites = produit.unites ?? 1;
        if (!Number.isInteger(unites) || unites <= 0) {
          throw new ConflictException(
            `La quantité du produit ${produit.id} ne permet pas sa mise en stock.`,
          );
        }
        const entrepotId = produit.entrepot_id || ENTREPOT_DEFAUT_ID;
        entreesStockParEntrepot.set(
          entrepotId,
          (entreesStockParEntrepot.get(entrepotId) ?? 0) + unites,
        );
      }

      const idsQrAActiver = codesQr
        .filter((codeQr) => codeQr.statut === StatutCodeQr.NON_ATTRIBUE)
        .map((codeQr) => codeQr.id);

      // Mise à jour des CodeQR : statut = 'active', date_activation = NOW()
      if (idsQrAActiver.length > 0) {
        const resultatActivationQr = await codeQrRepo.update(
          { id: In(idsQrAActiver), statut: StatutCodeQr.NON_ATTRIBUE },
          {
            statut: StatutCodeQr.ACTIVE,
            date_activation: dateActivation,
          },
        );
        if (resultatActivationQr.affected !== idsQrAActiver.length) {
          throw new ConflictException(
            'Un QR code a changé d’état pendant l’activation. Réessayez.',
          );
        }
      }

      const produitsSansEntrepot = await produitRepo.update(
        { id: In(idsProduits), entrepot_id: IsNull() },
        { entrepot_id: ENTREPOT_DEFAUT_ID },
      );
      if (produitsSansEntrepot.affected === undefined) {
        throw new ConflictException(
          'Impossible de rattacher les produits à l’entrepôt par défaut.',
        );
      }

      for (const [entrepotId, unites] of entreesStockParEntrepot) {
        const resultatStock = await manager
          .getRepository(Entrepot)
          .increment({ id: entrepotId }, 'stock_disponible', unites);
        if (resultatStock.affected !== 1) {
          throw new ConflictException(
            `Entrepôt introuvable pour la mise en stock des produits (${entrepotId}).`,
          );
        }
      }

      // Mise à jour des Produits : statut_stock = 'en_stock', statut_conformite = 'valide'
      await produitRepo.update(
        { id: In(idsProduits) },
        {
          statut_stock: StatutStock.EN_STOCK,
          statut_conformite: StatutConformite.VALIDE,
        },
      );
    });

    // 2. Événement d'audit récapitulant le nombre de produits activés
    if (this.alerteAnomalieService?.enregistrerAudit) {
      await this.alerteAnomalieService.enregistrerAudit({
        nombreActives: cleanIds.length,
        userId,
        details: {
          ids: cleanIds,
          date_activation: dateActivation.toISOString(),
        },
      });
    }

    this.logger.log(
      `[QrService] Activation en masse réussie pour ${cleanIds.length} élément(s). Statuts basculés à 'active' et 'en_stock'.`,
    );
    this.eventEmitter?.emit('produit.active', {
      qr_ids: cleanIds,
      produit_ids: idsProduitsActives,
      date_activation: dateActivation,
      acteur_id: userId,
    });
    this.eventEmitter?.emit('stock.mouvement', {
      mouvement_id: `activation:${dateActivation.toISOString()}`,
      type: 'entree_activation_produit',
      qr_ids: cleanIds,
      produit_ids: idsProduitsActives,
      date: dateActivation,
    });

    return {
      success: true,
      nombre_actives: cleanIds.length,
      date_activation: dateActivation,
      ids_actives: cleanIds,
    };
  }

  /**
   * Tâche 4.5 — Liste les QR codes et informations produits pour la page d'activation Superadmin.
   */
  async listerPourActivation(
    lotId?: string,
    disponibleUniquement = false,
  ): Promise<any[]> {
    const qb = this.codeQrRepository
      .createQueryBuilder('codeQr')
      // LEFT JOIN : on conserve les QR codes sans produit lié sans lever d'erreur.
      // On ne sélectionne QUE des colonnes réellement présentes en base
      // (pas de `produit.id_produit`, d'où l'ancienne erreur PostgreSQL 42703).
      .leftJoin('codeQr.produit', 'produit')
      .select([
        'codeQr.id',
        'codeQr.code',
        'codeQr.statut',
        'codeQr.url_image',
        'codeQr.date_generation',
        'codeQr.date_activation',
        'codeQr.produit_id',
        'produit.id',
        'produit.numero_serie',
        'produit.modele',
        'produit.reference_lot',
        'produit.statut_stock',
        'produit.statut_conformite',
        'produit.motifs_non_conformite',
      ])
      .orderBy('codeQr.date_generation', 'DESC');
    qb.andWhere('produit.statut_conformite IN (:...statutsConformes)', {
      statutsConformes: [StatutConformite.CONFORME, StatutConformite.VALIDE],
    });

    if (disponibleUniquement) {
      qb.andWhere('codeQr.statut = :statutQrDisponible', {
        statutQrDisponible: StatutCodeQr.ACTIVE,
      })
        .andWhere('produit.statut_stock = :statutStockDisponible', {
          statutStockDisponible: StatutStock.EN_STOCK,
        })
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM vente_produits venteProduit WHERE venteProduit.code_qr_id = codeQr.id OR venteProduit.produit_id = produit.id)',
        )
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM distributions distribution WHERE distribution.produit_id = produit.id)',
        );
    }

    if (lotId && lotId.trim()) {
      const cleanLot = lotId.trim();
      qb.andWhere(
        new Brackets((lotQuery) => {
          lotQuery
            .where('produit.lot_produit_id = :lotId', { lotId: cleanLot })
            .orWhere('produit.lot_import_id = :lotId', { lotId: cleanLot })
            .orWhere('produit.reference_lot = :lotId', { lotId: cleanLot });
        }),
      );
    }

    let records: CodeQR[] = [];
    try {
      records = await qb.getMany();
    } catch (error) {
      // Aucun QR code / produit en base, ou colonne manquante : on renvoie []
      // sans propager de `QueryFailedError`. Une table vide ne doit pas planter l'API.
      this.logger.warn(
        `[QrService] listerPourActivation : impossible de charger les QR codes, retour d'une liste vide. ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return [];
    }

    if (!records || records.length === 0) {
      return [];
    }

    return records.map((qr) => ({
      id: qr.id,
      code: qr.code,
      statut: qr.statut,
      url_image: qr.url_image,
      date_generation: qr.date_generation?.toISOString?.() || qr.date_generation,
      date_activation: qr.date_activation?.toISOString?.() || qr.date_activation,
      produit_id: qr.produit_id || qr.produit?.id,
      numero_serie: qr.produit?.numero_serie || '',
      modele: qr.produit?.modele || '',
      reference_lot: qr.produit?.reference_lot,
      statut_stock: qr.produit?.statut_stock,
      statut_conformite: qr.produit?.statut_conformite,
      motif_blocage:
        qr.produit?.motifs_non_conformite?.find((m) =>
          m.startsWith('QR_CODE_BLOQUE'),
        ) ?? undefined,
    }));
  }

  // ---------------------------------------------------------------------------
  // Méthodes privées
  // ---------------------------------------------------------------------------

  /**
   * Génère le QR code (PNG HD) pour un produit, l'enregistre sur le stockage
   * et retourne le chemin d'enregistrement (code, url_image, produit_id).
   */
  private async genererEtEnregistrer(
    numeroSerie: string,
    produit: Produit,
  ): Promise<{ code: string; urlImage: string; produitId: string } | null> {
    const resultat = await this.qrCodeGeneratorService.genererQrCodeComplet(
      numeroSerie,
    );

    const code = await this.genererCodeQrDisponible(numeroSerie);
    const urlImage = await this.qrStorageService.sauvegarderImage(
      resultat.png_buffer,
      code,
    );

    return { code, urlImage, produitId: produit.id };
  }

  private async genererCodeQrDisponible(numeroSerie: string): Promise<string> {
    for (let tentative = 0; tentative < 3; tentative += 1) {
      const code = this.genererCodeQr(numeroSerie);
      const existant = await this.codeQrRepository.findOne({ where: { code } });
      if (!existant) return code;
    }
    throw new ConflictException(
      'Impossible de générer un code QR unique. Réessayez.',
    );
  }

  private genererCodeQr(numeroSerie: string): string {
    const serieSanitise = numeroSerie.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
    return `QR-${serieSanitise || 'PROD'}-${randomUUID()}`;
  }
}
