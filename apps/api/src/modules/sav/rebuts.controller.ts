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
import { CreateScrapDto } from './dto/create-scrap.dto';
import { RebutsService } from './rebuts.service';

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
export class RebutsController {
  constructor(private readonly rebutsService: RebutsService) {}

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
        'Accès refusé : canal Rebut SAV réservé à l’Agent terrain simple (PHAOS).',
      );
    }
  }

  @Get('rebuts')
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_PRODUIT, RoleName.AGENT_TERRAIN)
  async listerRebuts() {
    return {
      success: true,
      data: await this.rebutsService.listerRebuts(),
    };
  }

  @Post('rebuts')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FilesInterceptor('photos', MAX_PHOTOS, imageMulterOptions))
  async creerRebut(
    @Body() dto: CreateScrapDto,
    @UploadedFiles() fichiers: Express.Multer.File[],
    @CurrentUser() user: User,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    const data = await this.rebutsService.creerRebut(
      dto,
      fichiers ?? [],
      user.id,
    );
    return {
      success: true,
      message: 'Mise au rebut SAV enregistrée avec succès.',
      data,
    };
  }
}
