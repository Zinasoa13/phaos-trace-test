import { OrganizationsService } from '../src/modules/organizations/organizations.service';
import { OrganizationType } from '../src/common/enums';
import { testCase } from './test-case';

describe('Module organizations', () => {
  testCase('organizations', 'liste les organisations en les triant par date', async () => {
    const organisation = {
      id: 'org-1',
      name: 'PHAOS',
      type: OrganizationType.ENTREPRISE,
    };
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([organisation]),
    };
    const service = new OrganizationsService(
      { createQueryBuilder: jest.fn(() => queryBuilder) } as never,
      null!,
      null!,
      null!,
      null!,
      null!,
      null!,
      null!,
      null!,
    );

    const result = await service.findAll(OrganizationType.ENTREPRISE);

    expect(queryBuilder.where).toHaveBeenCalledWith('org.type = :type', {
      type: OrganizationType.ENTREPRISE,
    });
    expect(result).toEqual([organisation]);
  });
});
