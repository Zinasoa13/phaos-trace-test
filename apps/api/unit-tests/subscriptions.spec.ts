import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service';
import { SubscriptionStatus } from '../src/common/enums';
import { testCase } from './test-case';

describe('Module subscriptions', () => {
  testCase('subscriptions', 'vérifie l’accès à une fonctionnalité du forfait actif', async () => {
    const subscriptionRepository = {
      findOne: jest.fn().mockResolvedValue({
        status: SubscriptionStatus.ACTIF,
        plan: {
          planFeatures: [
            { isEnabled: true, feature: { code: 'stock:read' } },
            { isEnabled: false, feature: { code: 'transfers:write' } },
          ],
        },
      }),
    };
    const service = new SubscriptionsService(
      subscriptionRepository as never,
      null!,
      null!,
      null!,
      null!,
    );

    await expect(service.hasActiveFeature('org-1', 'stock:read')).resolves.toBe(true);
    await expect(service.hasActiveFeature('org-1', 'transfers:write')).resolves.toBe(false);
  });
});
