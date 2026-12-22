import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { RolesService } from './roles.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RoleName } from '../../../common/enums';

@Controller('api/v1/roles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Roles(RoleName.SUPERADMIN)
  async findAll() {
    const roles = await this.rolesService.findAll();
    return {
      success: true,
      data: roles.map((role) => ({
        id: role.id,
        nom: role.name,
        libelle: role.label,
        description: role.description,
        est_systeme: role.isSystem,
      })),
    };
  }

  @Get('permissions')
  @Roles(RoleName.SUPERADMIN)
  async findAllPermissions() {
    const permissions = await this.rolesService.findAllPermissions();
    return {
      success: true,
      data: permissions,
    };
  }

  @Get(':id')
  @Roles(RoleName.SUPERADMIN)
  async findById(@Param('id') id: string) {
    const role = await this.rolesService.findById(id);
    return {
      success: true,
      data: {
        id: role.id,
        nom: role.name,
        libelle: role.label,
        description: role.description,
        est_systeme: role.isSystem,
      },
    };
  }
}
