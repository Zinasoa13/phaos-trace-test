import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../identity/users/entities/user.entity';
import { AcheteursService } from './acheteurs.service';

@Controller('api/v1/acheteurs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AcheteursController {
  constructor(private readonly acheteursService: AcheteursService) {}

  @Get()
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE)
  async lister(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.acheteursService.lister(user),
    };
  }
}
