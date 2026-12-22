import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import { VentesService } from './ventes.service';
import { TypeVente } from './entities/vente.entity';
import { CreateVenteRevendeurDto } from './dto/create-vente-revendeur.dto';
import { CreateVenteMenageAgentDto } from './dto/create-vente-menage-agent.dto';
import { CreateVenteMenageRevendeurDto } from './dto/create-vente-menage-revendeur.dto';

const TYPES_PHOTO_AUTORISES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const TYPES_FACTURE_AUTORISES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

@Controller('api/v1/ventes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VentesController {
  constructor(private readonly ventesService: VentesService) {}

  @Get()
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE, RoleName.AGENT_TERRAIN)
  async listerVentes(@Query('type_vente') typeVente?: TypeVente) {
    return {
      success: true,
      data: await this.ventesService.listerVentes(typeVente),
    };
  }

  @Get('menages-non-valides')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerMenagesNonValides() {
    return {
      success: true,
      data: await this.ventesService.listerMenagesNonValides(),
    };
  }

  @Get('revendeurs')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerRevendeursExistants() {
    return {
      success: true,
      data: await this.ventesService.listerRevendeursExistants(),
    };
  }

  /**
   * Téléverse les photos d'une vente (5 max, 10 Mo chacune). Les URL
   * renvoyées sont ensuite passées dans `photos_urls` à la création de la vente.
   */
  @Post('photos')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN, RoleName.REVENDEUR)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FilesInterceptor('photos', 5, {
    storage: memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 5 },
    fileFilter: (_request, file, callback) => {
      if (!TYPES_PHOTO_AUTORISES.has(file.mimetype.toLowerCase())) {
        callback(new BadRequestException(
          'Type de photo non autorisé. Formats acceptés : JPEG, PNG et WEBP.',
        ), false);
        return;
      }
      callback(null, true);
    },
  }))
  async televerserPhotos(@UploadedFiles() photos: Express.Multer.File[] | undefined) {
    if (!photos?.length) {
      throw new BadRequestException('Aucune photo reçue (champ « photos »).');
    }
    return {
      success: true,
      data: { urls: await this.ventesService.persisterPhotosVente(photos) },
    };
  }

  @Post('revendeur')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  async creerVenteRevendeur(
    @Body() dto: CreateVenteRevendeurDto,
    @CurrentUser() user: User,
  ) {
    const data = await this.ventesService.creerVenteRevendeur(dto, user.id);
    return {
      success: true,
      message: 'Vente à revendeur validée avec succès.',
      data,
    };
  }

  @Post('menage-agent')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('facture_paiement', {
    storage: memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (!TYPES_FACTURE_AUTORISES.has(file.mimetype.toLowerCase())) {
        callback(new BadRequestException(
          'Type de facture non autorisé. Formats acceptés : PDF, JPEG, PNG et WEBP.',
        ), false);
        return;
      }
      callback(null, true);
    },
  }))
  async creerVenteMenageAgent(
    @Body() dto: CreateVenteMenageAgentDto,
    @UploadedFile() facturePaiement: Express.Multer.File | undefined,
    @CurrentUser() user: User,
  ) {
    const data = await this.ventesService.creerVenteMenageAgent(
      dto,
      user.id,
      facturePaiement,
    );
    return {
      success: true,
      message: 'Vente ménage (Agent terrain) validée avec succès.',
      data,
    };
  }

  @Post('menage-revendeur')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN, RoleName.REVENDEUR)
  @HttpCode(HttpStatus.CREATED)
  async creerVenteMenageRevendeur(
    @Body() dto: CreateVenteMenageRevendeurDto,
    @CurrentUser() user: User,
  ) {
    const data = await this.ventesService.creerVenteMenageRevendeur(
      dto,
      user.id,
    );
    return {
      success: true,
      message: 'Vente ménage (Revendeur) validée avec succès.',
      data,
    };
  }
}
