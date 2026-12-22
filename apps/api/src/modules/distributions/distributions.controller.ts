import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { RequireActiveSubscription } from '../../common/decorators/require-active-subscription.decorator';
import { User } from '../identity/users/entities/user.entity';
import { CreateDistributionDto } from './dto/create-distribution.dto';
import { DistributionsService } from './distributions.service';
import { StatutSynchronisationDolibarr } from './entities/distribution.entity/distribution.entity';
import { serialiserDistribution } from './distributions-response';

const MAX_PHOTOS = 15;
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const TYPES_IMAGE_AUTORISES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const TYPES_FACTURE_AUTORISES = new Set([
  ...TYPES_IMAGE_AUTORISES,
  'application/pdf',
]);

@Controller('api/v1/distributions')
@RequireActiveSubscription()
export class DistributionsController {
  constructor(private readonly distributionsService: DistributionsService) {}

  /**
   * GET /api/v1/distributions
   * Liste les distributions enregistrées avec leur produit et leurs preuves.
   */
  @Get()
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
  )
  async lister(
    @Query('canal') canal?: 'gratuit' | 'subventionne',
    @Query('region') region?: string,
  ) {
    const distributions = await this.distributionsService.lister({
      canal: canal as never,
      region,
    });
    return {
      success: true,
      data: distributions,
    };
  }

  /** Projets disponibles pour la liste déroulante du formulaire de distribution. */
  @Get('projets-disponibles')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async listerProjetsDisponibles() {
    return {
      success: true,
      data: await this.distributionsService.listerProjetsDisponibles(),
    };
  }

  /** Équipements disponibles pour une nouvelle distribution. */
  @Get('produits-disponibles')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async listerProduitsDisponibles() {
    return {
      success: true,
      data: await this.distributionsService.listerProduitsDisponibles(),
    };
  }

  /** Ménages importés disponibles, éventuellement filtrés par projet. */
  @Get('menages-disponibles')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async listerMenagesDisponibles(@Query('projet_id') projetId?: string) {
    return {
      success: true,
      data: await this.distributionsService.listerMenagesDisponibles(projetId),
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'photos', maxCount: MAX_PHOTOS },
    { name: 'facture_paiement', maxCount: 1 },
  ], {
    storage: memoryStorage(),
    limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: MAX_PHOTOS + 1 },
    fileFilter: (_request, file, callback) => {
      const typesAutorises = file.fieldname === 'facture_paiement'
        ? TYPES_FACTURE_AUTORISES
        : TYPES_IMAGE_AUTORISES;
      if (!typesAutorises.has(file.mimetype.toLowerCase())) {
        callback(new BadRequestException(
          file.fieldname === 'facture_paiement'
            ? 'Type de facture non autorisé. Formats acceptés : PDF, JPEG, PNG, WEBP, HEIC.'
            : 'Type de photo non autorisé. Formats acceptés : JPEG, PNG, WEBP, HEIC.',
        ), false);
        return;
      }
      callback(null, true);
    },
  }))
  async creer(
    @Body() dto: CreateDistributionDto,
    @UploadedFiles()
    fichiers: {
      photos?: Express.Multer.File[];
      facture_paiement?: Express.Multer.File[];
    } | undefined,
    @CurrentUser() utilisateur: User,
  ) {
    const photosValides = (fichiers?.photos || []).filter(
      (photo) => photo && Buffer.isBuffer(photo.buffer) && photo.buffer.length > 0,
    );

    const facture = fichiers?.facture_paiement?.[0];
    const distribution = await this.distributionsService.creer(
      dto,
      photosValides,
      utilisateur,
      facture,
    );
    return {
      success: true,
      message: distribution.dolibarr_sync_status === StatutSynchronisationDolibarr.SYNCHRONISEE
        ? 'Distribution enregistrée et stock synchronisé avec Dolibarr.'
        : 'Distribution enregistrée localement; synchronisation Dolibarr en attente.',
      data: serialiserDistribution(distribution),
    };
  }
}
