import { getPasswordResetTemplate } from '../src/modules/mail/template/password-reset.template';
import { testCase } from './test-case';

describe('Module mail', () => {
  testCase('mail', 'échappe les données du courriel dans le modèle de réinitialisation', () => {
    const template = getPasswordResetTemplate({
      name: '<img src=x onerror=alert(1)>',
      email: 'user<&>@example.test',
      resetUrl: 'https://example.test/reset?token=abc&next=home',
    });

    expect(template.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(template.html).toContain('user&lt;&amp;&gt;@example.test');
    expect(template.html).toContain('&amp;next=home');
  });

  testCase('mail', 'refuse les liens de réinitialisation non HTTP', () => {
    expect(() =>
      getPasswordResetTemplate({
        name: 'Agent',
        email: 'agent@example.test',
        resetUrl: 'javascript:alert(1)',
      }),
    ).toThrow('URL de réinitialisation invalide.');
  });
});
