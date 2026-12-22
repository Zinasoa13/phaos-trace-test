import { Controller, Get, Query } from '@nestjs/common';
import { RequireActiveSubscription } from '../../common/decorators/require-active-subscription.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../identity/users/entities/user.entity';
import { StockService } from './stock.service';

@Controller('api/v1/stock')
@RequireActiveSubscription()
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Get()
  async obtenirStock(
    @CurrentUser() user: User,
    @Query('organizationId') organizationId?: string,
  ) {
    const data = await this.stockService.obtenirStockEntreprise(user, organizationId);
    return {
      success: true,
      data,
    };
  }
}
