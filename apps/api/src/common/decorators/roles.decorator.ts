import { SetMetadata } from '@nestjs/common';
import { RoleName } from '../enums';

export const ROLES_KEY = 'roles';
export const SUB_ROLES_KEY = 'sub_roles';

/**
 * Décorateur @Roles(...) attachant les rôles autorisés via Reflector.
 */
export const Roles = (...roles: (RoleName | string)[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Décorateur @SubRoles(...) attachant les sous-rôles autorisés via Reflector.
 */
export const SubRoles = (...subRoles: string[]) => SetMetadata(SUB_ROLES_KEY, subRoles);
