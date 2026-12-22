import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionPlanDto } from './dto/create-subscription-plan.dto';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { RenewSubscriptionDto } from './dto/renew-subscription.dto';
import { CreateFeatureDto } from './dto/create-feature.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RoleName, SubscriptionStatus } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';

@Controller('api/v1/subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Post('plans')
  @Roles(RoleName.SUPERADMIN)
  async createPlan(@Body() dto: CreateSubscriptionPlanDto) {
    const plan = await this.subscriptionsService.createPlan(dto);
    return {
      success: true,
      message: 'Forfait créé avec succès.',
      data: plan,
    };
  }

  @Get('plans')
  async findAllPlans() {
    const plans = await this.subscriptionsService.findAllPlans();
    return {
      success: true,
      data: plans,
    };
  }

  @Post('features')
  @Roles(RoleName.SUPERADMIN)
  async createFeature(@Body() dto: CreateFeatureDto) {
    const feature = await this.subscriptionsService.createFeature(dto);
    return {
      success: true,
      message: 'Fonctionnalité créée avec succès.',
      data: feature,
    };
  }

  @Get('features')
  @Roles(RoleName.SUPERADMIN)
  async findAllFeatures() {
    const features = await this.subscriptionsService.findAllFeatures();
    return {
      success: true,
      data: features,
    };
  }

  @Post()
  @Roles(RoleName.SUPERADMIN)
  async createSubscription(
    @Body() dto: CreateSubscriptionDto,
    @CurrentUser() user: User,
  ) {
    const sub = await this.subscriptionsService.createSubscription(dto, user.id);
    return {
      success: true,
      message: 'Abonnement activé avec succès.',
      data: sub,
    };
  }

  @Post(':id/renew')
  @Roles(RoleName.SUPERADMIN)
  async renew(
    @Param('id') id: string,
    @Body() dto: RenewSubscriptionDto,
    @CurrentUser() user: User,
  ) {
    const sub = await this.subscriptionsService.renewSubscription(
      id,
      dto.durationMonths,
      user.id,
    );
    return {
      success: true,
      message: 'Abonnement renouvelé avec succès.',
      data: sub,
    };
  }

  @Patch(':id/status')
  @Roles(RoleName.SUPERADMIN)
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: SubscriptionStatus,
    @CurrentUser() user: User,
  ) {
    const sub = await this.subscriptionsService.updateStatus(id, status, user.id);
    return {
      success: true,
      message: `Statut de l'abonnement mis à jour en "${status}".`,
      data: sub,
    };
  }

  @Get('organization/:orgId')
  async findByOrganization(
    @Param('orgId') orgId: string,
    @CurrentUser() user: User,
  ) {
    if (user.role.name !== RoleName.SUPERADMIN && user.organizationId !== orgId) {
      throw new ForbiddenException(
        "Accès refusé : vous ne pouvez consulter que les abonnements de votre organisation.",
      );
    }
    const subs = await this.subscriptionsService.findByOrganization(orgId);
    return {
      success: true,
      data: subs,
    };
  }
}
