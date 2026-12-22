import {
  Controller,
  Post,
  Patch,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Body,
  Res,
  UseInterceptors,
  UploadedFile,
  UseGuards,
  HttpCode,
  HttpStatus,
  UnsupportedMediaTypeException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { ImportsService } from './imports.service';
import { UpdateImportRowDto } from './dto/update-import-row.dto';
import { UpdateClientInstitutionnelDto } from './dto/update-client-institutionnel.dto';
import { ClientsInstitutionnelsService } from './clients-institutionnels.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../identity/users/entities/user.entity';

/** Taille maximale de fichier acceptée : 10 Mo */
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/** Types MIME autorisés (synchronisés avec ImportsService) */
const ALLOWED_MIMETYPES: string[] = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'text/plain',
];

/** Extensions autorisées */
const ALLOWED_EXTENSIONS: string[] = ['.xlsx', '.xls', '.csv'];

@Controller('api/v1/imports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ImportsController {
  private readonly logger = new Logger(ImportsController.name);

  constructor(
    private readonly importsService: ImportsService,
    private readonly clientsInstitutionnelsService: ClientsInstitutionnelsService,
  ) {}

  /**
   * POST /api/v1/imports/excel
   *
   * Analyse un fichier et persiste les produits unitaires comme brouillon
   * PostgreSQL. La création des fiches Dolibarr reste réservée à la validation.
   */
  @Post('excel/preview')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
    }),
  )
  async previsualiserFichierExcel(
    @UploadedFile() file: Express.Multer.File,
    @Body() options: { codeEntreprise?: string },
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni.');
    }
    const data = await this.importsService.previsualiserImportProduits(
      file.originalname,
      file.buffer,
      options?.codeEntreprise || 'PHAOS',
    );
    return {
      success: true,
      message: `${data.produits.length} produit(s) persisté(s) en brouillon PostgreSQL.`,
      data,
    };
  }

  @Post('excel')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: (_req, file, callback) => {
        const ext =
          '.' + (file.originalname.split('.').pop() ?? '').toLowerCase();
        const mimeOk = ALLOWED_MIMETYPES.includes(file.mimetype);
        const extOk = ALLOWED_EXTENSIONS.includes(ext);

        if (!mimeOk || !extOk) {
          return callback(
            new UnsupportedMediaTypeException(
              `Format de fichier non autorisé. ` +
                `Extensions acceptées : ${ALLOWED_EXTENSIONS.join(', ')}. ` +
                `Type MIME reçu : "${file.mimetype}".`,
            ),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  async importerFichierExcel(
    @UploadedFile() file: Express.Multer.File,
    @Body() options: { codeEntreprise?: string },
  ) {
    // Vérification présence fichier (fileFilter laisse passer uniquement les formats valides)
    if (!file) {
      throw new BadRequestException(
        'Aucun fichier fourni. Veuillez joindre un fichier Excel (.xlsx, .xls) ou CSV (.csv).',
      );
    }

    this.logger.log(
      `Réception fichier : "${file.originalname}" ` +
        `(${file.size} octets, MIME: ${file.mimetype})`,
    );

    const data = await this.importsService.previsualiserImportProduits(
      file.originalname,
      file.buffer,
      options?.codeEntreprise || 'PHAOS',
    );

    return {
      success: true,
      message: `${data.produits.length} produit(s) persisté(s) en brouillon PostgreSQL.`,
      data,
    };
  }

  /**
   * POST /api/v1/imports/excel-menages
   * Tâche 1.4 — Importe un fichier Excel/CSV de ménages malagasy
   * (Faritra, Distrika, Kaominina, Fokontany, N°, Numéro de série,
   * Anarana sy Fanampin'ny Loham-pianakaviana, Lahy/Vavy, Asa fanao,
   * Laharan'ny karapanondro, Laharana telefaonina, Adiresy mazava,
   * Isan'ny ao an-trano, Lehibe, Ankizy, Sonia).
   */
  @Post('excel-menages')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: (_req, file, callback) => {
        const ext =
          '.' + (file.originalname.split('.').pop() ?? '').toLowerCase();
        const mimeOk = ALLOWED_MIMETYPES.includes(file.mimetype);
        const extOk = ALLOWED_EXTENSIONS.includes(ext);

        if (!mimeOk || !extOk) {
          return callback(
            new UnsupportedMediaTypeException(
              `Format de fichier non autorisé. Extensions acceptées : ${ALLOWED_EXTENSIONS.join(', ')}.`,
            ),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  async importerFichierExcelMenages(
    @UploadedFile() file: Express.Multer.File,
    @Body()
    options: {
      distributionId?: string;
      distribution_id?: string;
      projetId?: string;
      projet_id?: string;
    },
  ): Promise<Record<string, unknown>> {
    if (!file) {
      throw new BadRequestException(
        'Aucun fichier fourni. Veuillez joindre un fichier Excel (.xlsx, .xls) ou CSV (.csv).',
      );
    }

    const data = await this.importsService.importerFichierMenages(
      file.originalname,
      file.buffer,
      {
        distributionId: options?.distributionId ?? options?.distribution_id,
        projetId: options?.projetId ?? options?.projet_id,
      },
    );

    const feuilles = data.feuilles_detectees.length
      ? data.feuilles_detectees.join(', ')
      : 'aucune feuille reconnue';

    return {
      success: true,
      message: data.est_doublon
        ? `Fichier déjà importé (doublon détecté) : ${data.lignes_valides} ménage(s) relu(s) sans duplication ` +
          `(feuille(s) : ${feuilles} ; distribution : ${data.distribution_nom} ; projet : ${data.projet_titre}).`
        : `Import ménages terminé : ${data.menages_crees} ménage(s) créé(s), ` +
          `${data.menages_lies_ou_mis_a_jour} mis à jour, ` +
          `${data.lignes_invalides} ligne(s) en erreur — feuille(s) : ${feuilles} ; ` +
          `distribution : ${data.distribution_nom} ; projet : ${data.projet_titre}.`,
      data,
    };
  }

  @Get()
  @Roles(RoleName.SUPERADMIN)
  async listerImports() {
    return { success: true, data: await this.importsService.listerImports() };
  }

  @Get('menages')
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE, RoleName.RESPONSABLE_PRODUIT)
  async listerMenages() {
    return { success: true, data: await this.importsService.listerMenages() };
  }

  /**
   * POST /api/v1/imports/clients-institutionnels
   * Tâche 2.2A — Importe un fichier Excel/CSV de ministères,
   * crée les comptes actifs rattachés au suivi d'abonnement et synchronise vers Dolibarr.
   */
  @Post('clients-institutionnels')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: (_req, file, callback) => {
        const ext =
          '.' + (file.originalname.split('.').pop() ?? '').toLowerCase();
        const mimeOk = ALLOWED_MIMETYPES.includes(file.mimetype);
        const extOk = ALLOWED_EXTENSIONS.includes(ext);

        if (!mimeOk || !extOk) {
          return callback(
            new UnsupportedMediaTypeException(
              `Format de fichier non autorisé. Extensions acceptées : ${ALLOWED_EXTENSIONS.join(', ')}.`,
            ),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  async importerClientsInstitutionnels(
    @UploadedFile() file: Express.Multer.File,
    @Body() options: { typeClient?: 'MINISTERE' },
  ): Promise<Record<string, unknown>> {
    if (!file) {
      throw new BadRequestException(
        'Aucun fichier fourni. Veuillez joindre un fichier Excel (.xlsx, .xls) ou CSV (.csv).',
      );
    }

    const data = await this.importsService.importerClientsInstitutionnels(
      file.originalname,
      file.buffer,
      { typeClient: options?.typeClient },
    );

    return {
      success: true,
      message: `${data.comptes_crees} compte(s) Ministère importé(s) et synchronisé(s).`,
      data,
    };
  }

  /**
   * GET /api/v1/imports/clients-institutionnels
   * Liste les Bailleurs et Ministères avec filtre optionnel (ALL | BAILLEUR | MINISTERE).
   */
  @Get('clients-institutionnels')
  @Roles(RoleName.SUPERADMIN, RoleName.MINISTERE)
  async listerClientsInstitutionnels(
    @Query('type') type?: 'ALL' | 'BAILLEUR' | 'MINISTERE',
  ) {
    const clients =
      await this.importsService.listerClientsInstitutionnels(type);
    return {
      success: true,
      data: clients,
    };
  }

  /**
   * GET /api/v1/imports/clients-institutionnels/export
   * Exporte le tableau Excel consolidé des Bailleurs / Ministères (nom_projet, description, régions).
   */
  @Get('clients-institutionnels/export')
  @Roles(RoleName.SUPERADMIN, RoleName.MINISTERE)
  async exporterClientsInstitutionnels(
    @Res() res: Response,
    @Query('type') type?: 'ALL' | 'BAILLEUR' | 'MINISTERE',
  ) {
    const buffer =
      await this.importsService.exporterClientsInstitutionnelsExcel(type);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="bailleurs-ministeres.xlsx"',
    );
    res.send(buffer);
  }

  /**
   * PATCH /api/v1/imports/clients-institutionnels/:id
   * Modifie un client ministère (colonnes du tableau) ; le contact est mis au
   * format malgache et les anomalies de données sont recalculées.
   */
  @Patch('clients-institutionnels/:id')
  @Roles(RoleName.SUPERADMIN)
  async modifierClientInstitutionnel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClientInstitutionnelDto,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Client ministère mis à jour.',
      data: await this.clientsInstitutionnelsService.modifier(id, dto, user.id),
    };
  }

  /**
   * DELETE /api/v1/imports/clients-institutionnels/:id
   * Supprime un client ministère et ses comptes (refusé s'il a des projets
   * ou un historique).
   */
  @Delete('clients-institutionnels/:id')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerClientInstitutionnel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Client ministère supprimé.',
      data: await this.clientsInstitutionnelsService.supprimer(id, user.id),
    };
  }

  /**
   * DELETE /api/v1/imports/purge/:categorie
   * Tâche 2.5 — Purge transactionnelle des données institutionnelles importées.
   */
  @Delete('purge/:categorie')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async purgerDonneesImportees(
    @Param('categorie') categorie: 'INSTITUTIONS' | 'MENAGES' | 'PRODUITS',
    @Query('lotId') lotId?: string,
  ) {
    const valides = new Set(['INSTITUTIONS', 'MENAGES', 'PRODUITS']);
    if (!valides.has(categorie)) {
      throw new BadRequestException(
        'Catégorie de purge invalide (INSTITUTIONS, MENAGES ou PRODUITS).',
      );
    }
    const data = await this.importsService.purgerDonneesImportees(categorie, lotId);
    return {
      success: true,
      message: `${data.elements_supprimes} élément(s) supprimé(s) (${data.categorie}).`,
      data,
    };
  }

  /**
   * DELETE /api/v1/imports/menages
   * Purge transactionnelle des ménages importés.
   */
  @Delete('menages')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerMenagesImportes(@Query('lotId') lotId?: string) {
    const data = await this.importsService.purgerDonneesImportees('MENAGES', lotId);
    return {
      success: true,
      message: `${data.elements_supprimes} ménage(s) supprimé(s).`,
      data,
    };
  }

  /**
   * DELETE /api/v1/imports/clients-institutionnels
   * Purge transactionnelle des comptes Bailleur / Ministère importés.
   */
  @Delete('clients-institutionnels')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerClientsInstitutionnelsImportes() {
    const data = await this.importsService.purgerDonneesImportees('INSTITUTIONS');
    return {
      success: true,
      message: `${data.elements_supprimes} entité(s) Bailleur / Ministère supprimée(s).`,
      data,
    };
  }

  /**
   * DELETE /api/v1/imports/:id
   * Supprime un import Excel (ménages ou produits) et les lignes associées.
   */
  @Delete(':id')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerImport(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.importsService.supprimerImport(id);
    return {
      success: true,
      message: `Import "${data.nom_fichier}" supprimé avec succès.`,
      data,
    };
  }

  /**
   * PATCH /api/v1/imports/:id/rows/:rowId
   * Met à jour une ligne du tableau d'importation sans modifier le numéro de série (Tâche 2.6).
   * Recalcule immédiatement le statut de conformité et le score de risque.
   */
  @Patch(':id/rows/:rowId')
  @Roles(RoleName.SUPERADMIN)
  async mettreAJourLigne(
    @Param('id') id: string,
    @Param('rowId') rowId: string,
    @Body() updateDto: UpdateImportRowDto,
  ) {
    const updated = await this.importsService.mettreAJourLigne(
      id,
      rowId,
      updateDto,
    );
    return {
      success: true,
      message: 'Ligne mise à jour et conformité recalculée avec succès.',
      data: updated,
    };
  }

  /**
   * GET /api/v1/imports/:id/rows
   * Récupère la collection complète des lignes associées à un import pour revue tabulaire (Tâche 2.6).
   */
  @Get(':id/rows')
  @Roles(RoleName.SUPERADMIN)
  async obtenirLignesImport(@Param('id') id: string) {
    const rows = await this.importsService.obtenirProduitsParLot(id);
    return {
      success: true,
      data: rows,
    };
  }

  /**
   * POST /api/v1/imports/:id/sync-dolibarr
   * Envoie les fiches produits du lot vers Dolibarr (sans QR code).
   */
  @Post(':id/sync-dolibarr')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleName.SUPERADMIN)
  async synchroniserDolibarr(@Param('id') id: string) {
    const resultat = await this.importsService.synchroniserProduitsDolibarr(id);
    return {
      success: true,
      message: `${resultat.synchronises} fiche(s) produit synchronisée(s) avec Dolibarr.`,
      data: resultat,
    };
  }
}
