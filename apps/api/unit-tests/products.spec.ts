import { ForbiddenException } from '@nestjs/common';
import { RoleName } from '../src/common/enums';
import { verifierAccesProduit } from '../src/modules/products/product-access';
import { testCase } from './test-case';

describe('Module products', () => {
  testCase('products', 'autorise un agent de l’entreprise propriétaire du produit', () => {
    expect(() =>
      verifierAccesProduit(
        { role: RoleName.RESPONSABLE_ENTREPRISE, organizationId: 'org-1' },
        'org-1',
      ),
    ).not.toThrow();
  });

  testCase('products', 'bloque l’accès d’une autre entreprise et autorise le superadmin', () => {
    expect(() =>
      verifierAccesProduit(
        { role: RoleName.RESPONSABLE_ENTREPRISE, organizationId: 'org-2' },
        'org-1',
      ),
    ).toThrow(ForbiddenException);
    expect(() =>
      verifierAccesProduit({ role: RoleName.SUPERADMIN }, 'org-1'),
    ).not.toThrow();
  });
});
