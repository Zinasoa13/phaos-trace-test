
export interface AccountActivationTemplateData {
  name: string;
  email: string;
  activationUrl: string;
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
    throw new Error('URL d’activation invalide.');
  }

  return escapeHtml(url.toString());
}

export function getAccountActivationTemplate(
  data: AccountActivationTemplateData,
) {
  const name = escapeHtml(data.name);
  const email = escapeHtml(data.email);
  const activationUrl = validateUrl(data.activationUrl);
  const expiresIn = escapeHtml(data.expiresIn ?? '24 heures');

  const subject = 'Bienvenue sur PHAOS TRACE - Activez votre compte';

  const html = `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Activation de votre compte PHAOS TRACE</title>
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
        Plateforme de suivi et de traçabilité
      </p>
    </div>

    <div style="padding: 35px 30px;">

      <h2 style="color: #174c70;">
        Bienvenue ${name} !
      </h2>

      <p>
        Votre compte utilisateur PHAOS TRACE a été créé
        par un administrateur.
      </p>

      <p>
        Pour commencer à utiliser la plateforme,
        veuillez activer votre compte et définir votre mot de passe.
      </p>

      <div style="
        background-color: #f1f5f9;
        padding: 20px;
        border-radius: 8px;
        margin: 25px 0;
      ">
        <p style="margin: 0 0 12px; font-weight: bold;">
          Vos informations de connexion
        </p>

        <p style="margin: 0;">
          <strong>Identifiant :</strong> ${email}
        </p>
      </div>

      <div style="text-align: center; margin: 30px 0;">
        <a href="${activationUrl}"
          style="
            display: inline-block;
            padding: 15px 28px;
            background-color: #0d9488;
            color: #ffffff;
            text-decoration: none;
            font-weight: bold;
            border-radius: 7px;
          ">
          Activer mon compte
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
        <a href="${activationUrl}" style="color: #0d9488;">
          ${activationUrl}
        </a>
      </p>

      <p>
        Si vous n'attendiez pas cette invitation,
        veuillez contacter l'administrateur de la plateforme.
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
Bienvenue ${data.name} sur PHAOS TRACE !

Votre compte a été créé par un administrateur.

Votre identifiant : ${data.email}

Pour activer votre compte et définir votre mot de passe,
ouvrez le lien suivant :

${data.activationUrl}

Ce lien est valable pendant ${data.expiresIn ?? '24 heures'}
et ne peut être utilisé qu'une seule fois.

© PHAOS TRACE - Cabinet Phaos.
`;

  return {
    subject,
    html,
    text,
  };
}
