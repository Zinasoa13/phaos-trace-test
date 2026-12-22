import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ForbiddenException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateAgentTerrainDto } from './dto/create-agent-terrain.dto';
import { ChangePasswordDto } from '../auth/dto/change-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateMonProfilDto } from './dto/update-mon-profil.dto';
import { CreateMinistereDto } from './dto/create-ministere.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RoleName } from '../../../common/enums';
import { User } from './entities/user.entity';
import { serialiserUtilisateur } from './serializers/utilisateur.serializer';

@Controller('api/v1/users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles(RoleName.SUPERADMIN)
  async create(@Body() dto: CreateUserDto, @CurrentUser() user: User) {
    const result = await this.usersService.create(dto, user.id);
    return {
      success: true,
      message: 'Compte utilisateur créé avec succès.',
      data: {
        utilisateur: serialiserUtilisateur(result.utilisateur),
        motDePasseTemporaire: result.motDePasseTemporaire,
        emailEnvoye: result.emailEnvoye,
        ...(result.erreurEmail ? { erreurEmail: result.erreurEmail } : {}),
      },
    };
  }

  @Post('ministeres')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createMinistere(
    @Body() dto: CreateMinistereDto,
    @CurrentUser() user: User,
  ) {
    const result = await this.usersService.createMinistere(dto, user.id);
    return {
      success: true,
      message: 'Compte Ministère créé avec succès.',
      data: {
        utilisateur: serialiserUtilisateur(result.utilisateur),
        motDePasseTemporaire: result.motDePasseTemporaire,
        emailEnvoye: result.emailEnvoye,
        ...(result.erreurEmail ? { erreurEmail: result.erreurEmail } : {}),
      },
    };
  }

  /**
   * POST /api/v1/users/agents-terrain
   * Création d'un Agent terrain exclusivement en base PostgreSQL PHAOS.
   * Champs attendus : role, nom, prenoms, telephone, code_pin (4 chiffres).
   */
  @Post('agents-terrain')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createAgentTerrain(
    @Body() dto: CreateAgentTerrainDto,
    @CurrentUser() user: User,
  ) {
    const agent = await this.usersService.creerAgentTerrain(dto, user.id);
    return {
      success: true,
      message: 'Agent terrain créé avec succès.',
      data: {
        utilisateur: serialiserUtilisateur(agent),
      },
    };
  }

  /**
   * POST /api/v1/users/institutions/generate-passwords
   * Tâche 2.2C — Génère les mots de passe en masse pour les comptes Ministère
   * et déclenche l'envoi des identifiants par e-mail via MailService.
   */
  @Post('institutions/generate-passwords')
  @Roles(RoleName.SUPERADMIN)
  async generateInstitutionalPasswordsBulk(
    @Body() body: { type?: 'ALL' | 'MINISTERE'; userIds?: string[] },
    @CurrentUser() user: User,
  ) {
    const data = await this.usersService.genererMotsDePasseInstitutionnelsEnMasse(
      body,
      user.id,
    );
    return {
      success: true,
      message: `${data.succes_generation} mot(s) de passe généré(s) (${data.succes_envoi_email} e-mail(s) envoyé(s), ${data.echecs_envoi_email} échec(s)).`,
      data,
    };
  }

  /**
   * PATCH /api/v1/users/me/password
   * Changement du mot de passe depuis la section Profil.
   */
  @Patch('me/password')
  @HttpCode(HttpStatus.OK)
  async changerMotDePasseProfil(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: User,
  ) {
    const result = await this.usersService.changerMotDePasseProfil(user.id, dto);
    return {
      success: true,
      ...result,
    };
  }

  /**
   * PATCH /api/v1/users/me
   * Modification de son propre profil (prénom, nom, email, téléphone).
   */
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  async modifierMonProfil(
    @Body() dto: UpdateMonProfilDto,
    @CurrentUser() user: User,
  ) {
    const result = await this.usersService.modifierMonProfil(user.id, dto);
    return { success: true, ...result };
  }

  @Get()
  async findAll(@Query('id_organisation') idOrganisation: string, @CurrentUser() user: User) {
    if (user.role.name === RoleName.SUPERADMIN) {
      const users = await this.usersService.findAll(idOrganisation);
      return {
        success: true,
        data: users.map(serialiserUtilisateur),
      };
    }

    // Un responsable ne peut voir que les utilisateurs de sa propre organisation
    if (!user.organizationId) {
      return {
        success: true,
        data: [serialiserUtilisateur(user)],
      };
    }

    const users = await this.usersService.findAll(user.organizationId);
    return {
      success: true,
      data: users.map(serialiserUtilisateur),
    };
  }

  @Get(':id')
  async findById(@Param('id') id: string, @CurrentUser() user: User) {
    if (user.role.name !== RoleName.SUPERADMIN && user.id !== id) {
      const targetUser = await this.usersService.findById(id);
      if (targetUser.organizationId !== user.organizationId) {
        throw new ForbiddenException(
          "Accès refusé : vous n'avez pas l'autorisation de consulter ce profil.",
        );
      }
      return {
        success: true,
        data: serialiserUtilisateur(targetUser),
      };
    }

    const targetUser = await this.usersService.findById(id);
    return {
      success: true,
      data: serialiserUtilisateur(targetUser),
    };
  }

  @Put(':id')
  @Roles(RoleName.SUPERADMIN)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: User,
  ) {
    const updated = await this.usersService.update(id, dto, user.id);
    return {
      success: true,
      message: 'Utilisateur mis à jour avec succès.',
      data: serialiserUtilisateur(updated),
    };
  }

  @Patch(':id')
  @Roles(RoleName.SUPERADMIN)
  async patchUpdate(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: User,
  ) {
    const updated = await this.usersService.update(id, dto, user.id);
    return {
      success: true,
      message: 'Utilisateur mis à jour avec succès.',
      data: serialiserUtilisateur(updated),
    };
  }

  @Delete('institutions/imported')
  @Roles(RoleName.SUPERADMIN)
  async deleteImportedInstitutionalAccounts() {
    const data = await this.usersService.supprimerComptesInstitutionnelsImportes();
    return {
      success: true,
      message: `${data.organisations_supprimees} entité(s) institutionnelle(s) supprimée(s).`,
      data,
    };
  }

  @Delete(':id')
  @Roles(RoleName.SUPERADMIN)
  async delete(@Param('id') id: string, @CurrentUser() user: User) {
    await this.usersService.delete(id, user.id);
    return {
      success: true,
      message: 'Compte utilisateur supprimé avec succès.',
    };
  }
}
