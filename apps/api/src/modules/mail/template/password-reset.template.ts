
export interface PasswordResetTemplateData {
  name: string;
  email: string;
  resetUrl: string;
  expiresIn?: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };

    return entities[character];
  });
}

function validateUrl(value: string): string {
  const url = new URL(value);

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('URL de réinitialisation invalide.');
  }

  return escapeHtml(url.toString());
}

export function getPasswordResetTemplate(
  data: PasswordResetTemplateData,
) {
  const name = escapeHtml(data.name);
  const email = escapeHtml(data.email);
  const resetUrl = validateUrl(data.resetUrl);
  const expiresIn = escapeHtml(data.expiresIn ?? '30 minutes');

  const subject = 'PHAOS TRACE - Réinitialisation de votre mot de passe';

  const html = `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Réinitialisation du mot de passe</title>
</head>

<body style="
  margin: 0;
  padding: 30px 15px;
  background-color: #f4f7fb;
  font-family: Arial, Helvetica, sans-serif;
  color: #334155;
">

  <div style="
    max-width: 600px;
    margin: 0 auto;
    background-color: #ffffff;
    border-radius: 12px;
    overflow: hidden;
  ">

    <div style="
      padding: 30px;
      background-color: #174c70;
      text-align: center;
      color: #ffffff;
    ">
      <h1 style="margin: 0; font-size: 25px;">
        PHAOS TRACE
      </h1>

      <p style="margin: 10px 0 0; color: #dbeafe;">
        Sécurité de votre compte
      </p>
    </div>

    <div style="padding: 35px 30px;">

      <h2 style="color: #174c70;">
        Bonjour ${name},
      </h2>

      <p>
        Nous avons reçu une demande de réinitialisation
        du mot de passe associé à votre compte PHAOS TRACE.
      </p>

      <div style="
        background-color: #f1f5f9;
        padding: 20px;
        border-radius: 8px;
        margin: 25px 0;
      ">
        <p style="margin: 0;">
          <strong>Identifiant :</strong> ${email}
        </p>
      </div>

      <p>
        Cliquez sur le bouton ci-dessous pour créer
        directement votre nouveau mot de passe.
        Vous serez ensuite invité à vous reconnecter.
      </p>

      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}"
          style="
            display: inline-block;
            padding: 15px 28px;
            background-color: #0d9488;
            color: #ffffff;
            text-decoration: none;
            font-weight: bold;
            border-radius: 7px;
          ">
          Créer mon nouveau mot de passe
        </a>
      </div>

      <p style="font-size: 13px; color: #64748b;">
        Ce lien est valable pendant ${expiresIn}
        et ne peut être utilisé qu'une seule fois.
      </p>

      <p style="font-size: 13px; color: #64748b;">
        Si le bouton ne fonctionne pas, copiez ce lien
        dans votre navigateur :
      </p>

      <p style="font-size: 12px; word-break: break-all;">
        <a href="${resetUrl}" style="color: #0d9488;">
          ${resetUrl}
        </a>
      </p>

      <p>
        Si vous n'avez pas demandé cette réinitialisation,
        ignorez simplement cet e-mail.
        Votre mot de passe actuel restera inchangé.
      </p>

    </div>

    <div style="
      padding: 20px;
      background-color: #f8fafc;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
    ">
      <p>© PHAOS TRACE - Cabinet Phaos</p>
      <p>Ceci est un message automatique. Merci de ne pas répondre.</p>
    </div>

  </div>

</body>
</html>
`;

  const text = `
Bonjour ${data.name},

Nous avons reçu une demande de réinitialisation du mot de passe
de votre compte PHAOS TRACE.

Identifiant : ${data.email}

Pour créer votre nouveau mot de passe, ouvrez ce lien :

${data.resetUrl}

Ce lien est valable pendant ${data.expiresIn ?? '30 minutes'}
et ne peut être utilisé qu'une seule fois.

Si vous n'avez pas demandé cette réinitialisation,
ignorez cet e-mail.

© PHAOS TRACE - Cabinet Phaos.
`;

  return {
    subject,
    html,
    text,
  };
}
