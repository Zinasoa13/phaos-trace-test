import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { CreateUsageFollowupDto } from './dto/create-usage-followup.dto';
import { SuiviUsageService } from './suivi-usage.service';
import { TypeBeneficiaireSuivi } from './entities/suivi-usage-sav.entity';

@Controller('api/v1/sav')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SuiviUsageController {
  constructor(private readonly suiviUsageService: SuiviUsageService) {}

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
        'Accès refusé : Suivi d’usage SAV réservé à l’Agent terrain simple (PHAOS).',
      );
    }
  }

  @Get('menages-beneficiaires')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerMenagesBeneficiaires(@CurrentUser() user: User) {
    this.verifierAgentTerrainSimplePhaos(user);
    return {
      success: true,
      data: await this.suiviUsageService.listerMenagesBeneficiaires(),
    };
  }

  /**
   * Ménages ou acheteurs simples dont le foyer peut être suivi, par tranches
   * (`page`, `limit` ≤ 100) avec recherche.
   */
  @Get('beneficiaires-suivi')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  async listerBeneficiairesSuivi(
    @CurrentUser() user: User,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    const typeNormalise =
      (type ?? '').trim().toUpperCase() === TypeBeneficiaireSuivi.ACHETEUR
        ? TypeBeneficiaireSuivi.ACHETEUR
        : TypeBeneficiaireSuivi.MENAGE;
    const entier = (valeur?: string) => {
      const n = Number.parseInt(valeur ?? '', 10);
      return Number.isFinite(n) ? n : undefined;
    };
    return {
      success: true,
      data: await this.suiviUsageService.listerBeneficiairesSuivi({
        type: typeNormalise,
        search: search?.slice(0, 120),
        page: entier(page),
        limit: entier(limit),
      }),
    };
  }

  @Get('suivi-usage')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async listerSuivis(@CurrentUser() user: User) {
    const role =
      typeof user.role === 'string' ? user.role : user.role?.name ?? '';
    // Entreprise : uniquement les suivis des produits de ses lots.
    const entrepriseId =
      role.toUpperCase() === RoleName.RESPONSABLE_ENTREPRISE
        ? user.organizationId ?? '00000000-0000-0000-0000-000000000000'
        : undefined;
    return {
      success: true,
      data: await this.suiviUsageService.listerSuivis(entrepriseId),
    };
  }

  @Get('suivi-usage/ministere')
  @Roles(RoleName.MINISTERE)
  async listerSuivisMinistere(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.suiviUsageService.listerSuivisMinistere(user),
    };
  }

  @Get('suivi-usage/statistiques')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
  )
  async obtenirStatistiques() {
    return {
      success: true,
      data: await this.suiviUsageService.obtenirStatistiques(),
    };
  }

  @Post('suivi-usage')
  @Roles(RoleName.SUPERADMIN, RoleName.AGENT_TERRAIN)
  @HttpCode(HttpStatus.CREATED)
  async creerSuiviUsage(
    @Body() dto: CreateUsageFollowupDto,
    @CurrentUser() user: User,
  ) {
    this.verifierAgentTerrainSimplePhaos(user);
    const data = await this.suiviUsageService.creerSuiviUsage(dto, user.id);
    return {
      success: true,
      message: "Suivi d'usage SAV enregistré avec succès.",
      data,
    };
  }

  @Post('suivi-usage/:id/arbitrer')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async arbitrerSuiviUsage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      decision: 'retour' | 'rebut';
      motif_decision: string;
      entrepot_id?: string;
    },
    @CurrentUser() user: User,
  ) {
    const data = await this.suiviUsageService.arbitrerSuiviUsage(
      id,
      body,
      user.id,
    );
    return {
      success: true,
      message: `Arbitrage SAV (*${body.decision === 'retour' ? 'Retour' : 'Rebut'}) enregistré.`,
      data,
    };
  }
}
