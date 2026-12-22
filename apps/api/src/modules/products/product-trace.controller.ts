import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireActiveSubscription } from '../../common/decorators/require-active-subscription.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../identity/users/entities/user.entity';
import { ProductHistoryService } from './product-history.service';

@Controller('api/v1/produits')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireActiveSubscription()
export class ProductTraceController {
  constructor(private readonly productHistoryService: ProductHistoryService) {}

  @Get('tracabilite/:numeroSerie')
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE)
  obtenirTracabiliteParNumeroSerie(
    @Param('numeroSerie') numeroSerie: string,
    @CurrentUser() user: User,
  ) {
    return this.productHistoryService.obtenirHistoriqueParNumeroSerie(
      numeroSerie,
      user,
    );
  }
}
