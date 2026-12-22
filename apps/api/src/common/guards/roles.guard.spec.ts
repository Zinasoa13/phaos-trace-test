import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RoleName } from '../enums';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  function createContext(roleName: string, requiredRoles: string[]): ExecutionContext {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: string) => {
      if (key === ROLES_KEY) return requiredRoles;
      return undefined;
    });
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { role: { name: roleName } } }),
      }),
    } as unknown as ExecutionContext;
  }

  it('autorise AGENT_TERRAIN sur une route AGENT_TERRAIN', () => {
    const ctx = createContext('AGENT_TERRAIN', [RoleName.AGENT_TERRAIN]);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('autorise RESPONSABLE_ENTREPRISE sur une route RESPONSABLE_ENTREPRISE', () => {
    const ctx = createContext('RESPONSABLE_ENTREPRISE', [RoleName.RESPONSABLE_ENTREPRISE]);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('refuse RESPONSABLE_ENTREPRISE sur une route réservée aux mouvements terrain', () => {
    const ctx = createContext(RoleName.RESPONSABLE_ENTREPRISE, [
      RoleName.SUPERADMIN,
      RoleName.RESPONSABLE_PRODUIT,
      RoleName.AGENT_TERRAIN,
    ]);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
