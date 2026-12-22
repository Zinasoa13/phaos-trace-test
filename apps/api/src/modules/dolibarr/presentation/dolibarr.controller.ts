import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpException,
  HttpStatus,
  Query,
  Optional,
} from '@nestjs/common';
import { IsNotEmpty, IsString, IsOptional, IsObject } from 'class-validator';
import { TiersDolibarrService } from '../application/tiers-dolibarr.service';
import { CreateTiersDto } from '../domain/dolibarr-gateway.interface';
import { DolibarrService } from '../dolibarr/dolibarr.service';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RoleName } from '../../../common/enums';
import { RequireActiveSubscription } from '../../../common/decorators/require-active-subscription.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { User } from '../../identity/users/entities/user.entity';

export class SynchroniserTiersDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom ou raison sociale du tiers est obligatoire.' })
  nom: string;

  @IsString()
  @IsNotEmpty({ message: 'Le type de client est obligatoire (ex: client, entreprise, fournisseur, prospect).' })
  type_client: string;

  @IsObject()
  @IsOptional()
  details?: Partial<CreateTiersDto>;
}

@Controller('api/v1/dolibarr')
export class DolibarrController {
  constructor(
    private readonly tiersDolibarrService: TiersDolibarrService,
    @Optional() private readonly dolibarrService?: DolibarrService,
  ) {}

  @Get('products/lookup')
  @RequireActiveSubscription()
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async consulterFicheProduit(
    @Query('q') q?: string,
    @Query('code') code?: string,
    @Query('numero_serie') numeroSerie?: string,
    @CurrentUser() user?: User,
  ) {
    const terme = (q || code || numeroSerie || '').trim();
    if (!terme) {
      throw new HttpException(
        'Le paramètre q, code ou numero_serie est requis.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!this.dolibarrService) {
      throw new HttpException('Service Dolibarr indisponible.', HttpStatus.SERVICE_UNAVAILABLE);
    }
    const data = await this.dolibarrService.recupererFicheProduitParCodeOuSerie(terme, user);
    return {
      success: true,
      data,
    };
  }

  @Post('tiers/sync')
  @Roles(RoleName.SUPERADMIN)
  async synchroniserTiers(@Body() body: SynchroniserTiersDto) {
    try {
      const id_tiers = await this.tiersDolibarrService.synchroniserTiers(
        body.nom,
        body.type_client,
        body.details,
      );

      return {
        success: true,
        message: 'Tiers synchronisé avec succès auprès de Dolibarr.',
        id_tiers,
      };
    } catch (error: any) {
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Échec de la synchronisation du tiers.',
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  @Get('tiers/:id')
  async getTiers(@Param('id') id: string) {
    try {
      const tiers = await this.tiersDolibarrService.getTiers(id);
      return {
        success: true,
        data: tiers,
      };
    } catch (error: any) {
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Tiers introuvable.',
        },
        error.response?.status || HttpStatus.NOT_FOUND,
      );
    }
  }

  @Get('tiers')
  async rechercherTiers(@Query('nom') nom: string) {
    if (!nom) {
      throw new HttpException('Le paramètre nom est requis.', HttpStatus.BAD_REQUEST);
    }
    const results = await this.tiersDolibarrService.rechercherTiers(nom);
    return {
      success: true,
      total: results.length,
      data: results,
    };
  }
}
