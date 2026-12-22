import { AuditAction } from '../src/common/enums';
import { AuditService } from '../src/modules/audit/audit.service';
import { testCase } from './test-case';

describe('Module audit', () => {
  testCase('audit', 'enregistre un événement d’audit avec son contexte', async () => {
    const entree = {
      userId: 'user-1',
      action: AuditAction.LOGIN_SUCCESS,
      entity: 'User',
      entityId: 'user-1',
      organizationId: 'org-1',
      details: { canal: 'web' },
    };
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'audit-1', ...value })),
    };
    const service = new AuditService(repository as never);

    const resultat = await service.log(entree);

    expect(repository.create).toHaveBeenCalledWith(entree);
    expect(resultat).toMatchObject({ id: 'audit-1', ...entree });
  });
});
