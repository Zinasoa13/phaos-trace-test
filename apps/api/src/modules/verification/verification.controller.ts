import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../identity/users/entities/user.entity';
import { RoleName } from '../../common/enums';
import { FiltresMouvementsQueryDto } from './dto/filtres-mouvements-query.dto';
import { VerificationService } from './verification.service';
import {
  FiltresMouvements,
  StatutVerification,
  TypeMouvementVerification,
} from './verification.types';

const TYPES: TypeMouvementVerification[] = [
  'VENTE',
  'DISTRIBUTION',
  'RETOUR',
  'REBUT',
];

const STATUTS: StatutVerification[] = [
  'vendu',
  'distribue',
  'retourne',
  'rebut',
  'anomalie',
];

function normaliserType(
  valeur?: string,
): TypeMouvementVerification | undefined {
  if (!valeur) return undefined;
  const majuscules = valeur.trim().toUpperCase();
  return TYPES.find((type) => type === majuscules);
}

function normaliserStatut(valeur?: string): StatutVerification | undefined {
  if (!valeur) return undefined;
  const minuscules = valeur.trim().toLowerCase();
  return STATUTS.find((statut) => statut === minuscules);
}

function normaliserBooleen(valeur?: string): boolean {
  if (!valeur) return false;
  return valeur === 'true' || valeur === '1' || valeur === 'oui';
}

function normaliserEntier(valeur?: string): number | undefined {
  if (!valeur) return undefined;
  const nombre = Number.parseInt(valeur, 10);
  return Number.isFinite(nombre) ? nombre : undefined;
}

/**
 * Contrôle de vérification des mouvements produits (Tâche 20.1).
 *
 * Expose tous les mouvements (ventes, distributions, retours, rebuts) avec
 * l'état des anomalies actives qui leur sont liées. Le statut renvoyé est
 * prioritairement celui des anomalies, sinon le statut métier final.
 */
@Controller('api/v1/verification')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get('mouvements')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.MINISTERE,
  )
  async listerMouvements(
    @CurrentUser() user: User,
    @Query() query: FiltresMouvementsQueryDto,
  ) {
    const filtres: FiltresMouvements = {
      type: normaliserType(query.type),
      canal: query.canal,
      region: query.region,
      produit_id: query.produit_id,
      code_qr: query.code_qr,
      statut: normaliserStatut(query.statut),
      anomalies: normaliserBooleen(query.anomalies),
      search: query.search,
      page: normaliserEntier(query.page),
      limit: normaliserEntier(query.limit),
    };

    return {
      success: true,
      data: await this.verificationService.listerMouvements(
        filtres,
        await this.verificationService.mouvementsAutorises(user),
      ),
    };
  }

  @Get('mouvements/:id')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.MINISTERE,
  )
  async obtenirMouvement(@CurrentUser() user: User, @Param('id') id: string) {
    return {
      success: true,
      data: await this.verificationService.obtenirMouvement(
        id,
        await this.verificationService.mouvementsAutorises(user),
      ),
    };
  }
}
