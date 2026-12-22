import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserByAdminDto } from './create-user-by-admin.dto';

describe('CreateUserByAdminDto', () => {
  it('accepts the French user-account contract', async () => {
    const dto = plainToInstance(CreateUserByAdminDto, {
      nom_utilisateur: 'agent.test',
      email: 'agent@example.org',
      prenom: 'Agent',
      nom: 'Test',
      id_role: 'c94f6b48-55d0-47fb-9460-8d6804dc4b37',
      telephone: '0340000000',
      id_organisation: 'c94f6b48-55d0-47fb-9460-8d6804dc4b38',
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.toHaveLength(0);
  });

  it('rejects the former English account-property names', async () => {
    const dto = plainToInstance(CreateUserByAdminDto, {
      firstName: 'Agent',
      lastName: 'Test',
      roleId: 'c94f6b48-55d0-47fb-9460-8d6804dc4b37',
      organizationId: 'c94f6b48-55d0-47fb-9460-8d6804dc4b38',
    });

    const erreurs = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(erreurs.map((erreur) => erreur.property)).toEqual(
      expect.arrayContaining(['firstName', 'lastName', 'roleId', 'organizationId']),
    );
  });
});
