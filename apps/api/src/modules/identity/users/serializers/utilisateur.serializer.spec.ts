import { AgentType, OrganizationType, RoleName } from '../../../../common/enums';
import { Organization } from '../../../organizations/entities/organization.entity';
import { Role } from '../../roles/entities/role.entity';
import { User } from '../entities/user.entity';
import { serialiserUtilisateur } from './utilisateur.serializer';

describe('serialiserUtilisateur', () => {
  it('exposes French account properties without entity internals', () => {
    const user = Object.assign(new User(), {
      id: 'user-id',
      username: 'agent.test',
      email: 'agent@example.org',
      firstName: 'Agent',
      lastName: 'Test',
      phoneNumber: '0340000000',
      telephone: '0340000000',
      address: 'Antananarivo',
      subRole: 'Terrain',
      dolibarrTiersId: null,
      isActive: true,
      isSuspended: false,
      agentType: AgentType.INTERNE,
      roleId: 'role-id',
      organizationId: 'organization-id',
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-02T00:00:00.000Z'),
      role: Object.assign(new Role(), {
        id: 'role-id',
        name: RoleName.AGENT_TERRAIN,
        label: 'Agent terrain',
      }),
      organization: Object.assign(new Organization(), {
        id: 'organization-id',
        name: 'PHAOS',
        code: 'PHAOS',
        type: OrganizationType.PHAOS,
      }),
    });

    const resultat = serialiserUtilisateur(user);

    expect(resultat).toMatchObject({
      nom_utilisateur: 'agent.test',
      prenom: 'Agent',
      nom: 'Test',
      telephone: '0340000000',
      id_role: 'role-id',
      id_organisation: 'organization-id',
      est_actif: true,
      role: { id: 'role-id', nom: RoleName.AGENT_TERRAIN },
      organisation: { id: 'organization-id', nom: 'PHAOS' },
    });
    expect(resultat).not.toHaveProperty('firstName');
    expect(resultat).not.toHaveProperty('username');
    expect(resultat).not.toHaveProperty('passwordHash');
  });
});
