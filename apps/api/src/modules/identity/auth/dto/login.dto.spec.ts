import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

describe('LoginDto', () => {
  it('accepts French username and password properties', async () => {
    const dto = plainToInstance(LoginDto, {
      nom_utilisateur: 'agent.test',
      mot_de_passe: 'mot-de-passe-valide',
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.toHaveLength(0);
  });

  it('rejects former English username and password properties', async () => {
    const dto = plainToInstance(LoginDto, {
      username: 'agent.test',
      password: 'mot-de-passe-valide',
    });

    const erreurs = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(erreurs.map((erreur) => erreur.property)).toEqual(
      expect.arrayContaining(['username', 'password']),
    );
  });
});
