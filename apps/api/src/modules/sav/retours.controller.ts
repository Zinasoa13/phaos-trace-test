import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AgentType, RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import { CreateReturnDto } from './dto/create-return.dto';
import { RetoursService } from './retours.service';

const MAX_PHOTOS = 10;
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

const imageMulterOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES, files: MAX_PHOTOS },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (file.mimetype?.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(
        new BadRequestException('Seules les images sont acceptées.'),
        false,
      );
    }
  },
};

@Controller('api/v1/sav')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RetoursController {
  constructor(private readonly retoursService: RetoursService) {}

  private verifierAgentTerrainSimplePhaos(user: User): void {
    const roleName =
      typeof user.role === 'string' ? user.role : user.role?.name ?? '';
    if (roleName === RoleName.SUPERADMIN) return;

    const subRole = (user.subRole || '').trim().toUpperCase();
    if (
      roleName !== RoleName.AGENT_TERRAIN ||
      (user.agentType !== AgentType.INTERNE && subRole !== 'PHAOS')
    ) {
      throw new ForbiddenException(
        'Accès refusé : canal Retour SAV réservé à l’Agent terrain simple (PHAOS).',
      );
    }
  }

  @Get('entreprises-entrepots')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerEntreprisesAvecEntrepots() {
    return {
      success: true,
      data: await this.retoursService.listerEntreprisesAvecEntrepots(),
    };
  }

  @Get('retours')
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_PRODUIT, RoleName.AGENT_TERRAIN)
  async listerRetours() {
    return {
      success: true,
      data: await this.retoursService.listerRetours(),
    };
  }

  @Post('retours')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FilesInterceptor('photos', MAX_PHOTOS, imageMulterOptions))
  async creerRetour(
    @Body() dto: CreateReturnDto,
    @UploadedFiles() fichiers: Express.Multer.File[],
    @CurrentUser() user: User,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    const data = await this.retoursService.creerRetour(
      dto,
      fichiers ?? [],
      user.id,
    );
    return {
      success: true,
      message: 'Retour produit SAV enregistré avec succès.',
      data,
    };
  }
}
