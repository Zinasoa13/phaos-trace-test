import { decrireCorpsErreurDolibarr } from '../infrastructure/dolibarr-error-response';

describe('decrireCorpsErreurDolibarr', () => {
  it('ne sérialise pas une réponse cyclique contenant une socket', () => {
    const socketLike: Record<string, unknown> = {};
    const parserLike: Record<string, unknown> = { socket: socketLike };
    socketLike.parser = parserLike;

    expect(decrireCorpsErreurDolibarr(socketLike)).toBe(
      'Réponse Dolibarr non textuelle.',
    );
  });

  it('conserve les messages simples de Dolibarr', () => {
    expect(
      decrireCorpsErreurDolibarr({ message: 'Produit introuvable.' }),
    ).toBe('Produit introuvable.');
    expect(
      decrireCorpsErreurDolibarr({
        message: ['Code invalide', 'Référence absente'],
      }),
    ).toBe('Code invalide, Référence absente');
  });
});
