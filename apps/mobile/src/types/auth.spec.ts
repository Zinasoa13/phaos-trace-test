import { normaliserProfilUtilisateur } from './auth';

describe('normaliserProfilUtilisateur', () => {
  it('migrates a cached profile to the French contract and role values', () => {
    const profil = normaliserProfilUtilisateur({
      id: 'user-id',
      username: 'agent.test',
      email: 'agent@example.org',
      firstName: 'Agent',
      lastName: 'Test',
      phoneNumber: '0340000000',
      isActive: true,
      agentType: 'INTERNAL',
      role: { id: 'role-id', name: 'FIELD_AGENT', label: 'Agent terrain' },
      organization: { id: 'organization-id', name: 'PHAOS', type: 'COMPANY' },
    });

    expect(profil).toMatchObject({
      nom_utilisateur: 'agent.test',
      prenom: 'Agent',
      nom: 'Test',
      telephone: '0340000000',
      est_actif: true,
      type_agent: 'INTERNE',
      id_organisation: 'organization-id',
      role: { id: 'role-id', nom: 'AGENT_TERRAIN', libelle: 'Agent terrain' },
      organisation: { id: 'organization-id', nom: 'PHAOS', type: 'ENTREPRISE' },
    });
  });

  it('rejects invalid cached profile data', () => {
    expect(normaliserProfilUtilisateur({ id: 'user-id', email: 'agent@example.org' })).toBeNull();
  });
});
