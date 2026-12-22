import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AgentType, RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import { CreateReplacementDto } from './dto/create-replacement.dto';
import { RemplacementsService } from './remplacements.service';

@Controller('api/v1/sav/remplacements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RemplacementsController {
  constructor(private readonly remplacementsService: RemplacementsService) {}

  /** Même périmètre que le suivi d'usage : agent terrain simple PHAOS. */
  private verifierAgentTerrainSimplePhaos(user: User): void {
    const roleName =
      typeof user.role === 'string' ? user.role : (user.role?.name ?? '');
    if (roleName === RoleName.SUPERADMIN) return;
    const subRole = (user.subRole || '').trim().toUpperCase();
    if (
      roleName !== RoleName.AGENT_TERRAIN ||
      (user.agentType !== AgentType.INTERNE && subRole !== 'PHAOS')
    ) {
      throw new ForbiddenException(
        'Accès refusé : remplacement SAV réservé à l’Agent terrain simple (PHAOS).',
      );
    }
  }

  @Get()
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_PRODUIT)
  async lister() {
    return {
      success: true,
      data: await this.remplacementsService.listerRemplacements(),
    };
  }

  /**
   * Règle métier : seuls les produits enregistrés au rebut (et pas encore
   * remplacés) peuvent être remplacés. Liste avec le foyer concerné.
   */
  @Get('rebuts-a-remplacer')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerRebutsARemplacer(
    @CurrentUser() user: User,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    return {
      success: true,
      data: await this.remplacementsService.listerRebutsARemplacer({
        search,
        limit: limit ? Number(limit) : undefined,
      }),
    };
  }

  @Get('produits-disponibles')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerProduitsDisponibles(
    @CurrentUser() user: User,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    return {
      success: true,
      data: await this.remplacementsService.listerProduitsDisponibles({
        search,
        limit: limit ? Number(limit) : undefined,
      }),
    };
  }

  @Post()
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  async creer(@Body() dto: CreateReplacementDto, @CurrentUser() user: User) {
    this.verifierAgentTerrainSimplePhaos(user);
    const data = await this.remplacementsService.creerRemplacement(
      dto,
      user.id,
    );
    return {
      success: true,
      message: data.sous_garantie
        ? 'Produit remplacé sous garantie.'
        : 'Produit remplacé hors garantie : prix enregistré.',
      data,
    };
  }
}
