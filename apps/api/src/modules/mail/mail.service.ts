
import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import {
  getAccountActivationTemplate,
  AccountActivationTemplateData,
} from './template/account-activation.template';

import {
  getPasswordResetTemplate,
  PasswordResetTemplateData,
} from './template/password-reset.template';

/** API d'envoi transactionnel de Brevo (HTTPS, port 443). */
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_DELAI_MS = 15_000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;
  private readonly fromName: string;
  private readonly fromEmail: string;
  /**
   * Clé de l'API Brevo. Quand elle est définie, les e-mails partent par HTTPS
   * plutôt que par SMTP : l'offre gratuite de Render bloque les ports SMTP
   * sortants (25, 465, 587).
   */
  private readonly brevoApiKey: string | null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('MAIL_HOST');
    const port = Number(
      this.configService.get<string>('MAIL_PORT', '587'),
    );
    const user = this.configService.get<string>('MAIL_USER');
    const password = this.configService.get<string>('MAIL_PASSWORD');

    const fromName = this.configService.get<string>(
      'MAIL_FROM_NAME',
      'PHAOS TRACE',
    );

    const fromEmail =
      this.configService.get<string>('MAIL_FROM_EMAIL', 'noreply@phaos.mg');

    this.from = `"${fromName}" <${fromEmail}>`;
    this.fromName = fromName;
    this.fromEmail = fromEmail;
    this.brevoApiKey =
      this.configService.get<string>('BREVO_API_KEY')?.trim() || null;

    if (this.brevoApiKey) {
      this.transporter = null;
      this.logger.log('Envoi des e-mails par l’API HTTPS de Brevo.');
    } else if (host && user && password) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: {
          user,
          pass: password,
        },
      });
    } else {
      this.transporter = null;
      this.logger.warn(
        'Configuration SMTP (MAIL_HOST/MAIL_USER/MAIL_PASSWORD) absente : envoi d’e-mails désactivé.',
      );
    }
  }

  /**
   * Vérifie la connexion au serveur SMTP Brevo.
   */
  async verifyConnection(): Promise<boolean> {
    if (this.brevoApiKey) return true;
    if (!this.transporter) {
      return false;
    }
    try {
      await this.transporter.verify();

      this.logger.log('Connexion SMTP Brevo réussie.');

      return true;
    } catch (error) {
      this.logger.error(
        'Échec de la connexion SMTP Brevo.',
        error instanceof Error ? error.stack : String(error),
      );

      return false;
    }
  }

  /**
   * Envoie un email d'activation de compte.
   */
  async sendAccountActivation(
    data: AccountActivationTemplateData,
  ): Promise<void> {
    const template = getAccountActivationTemplate(data);

    await this.sendMail({
      to: data.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  /**
   * Envoie un email de réinitialisation du mot de passe.
   */
  async sendPasswordReset(
    data: PasswordResetTemplateData,
  ): Promise<void> {
    const template = getPasswordResetTemplate(data);

    await this.sendMail({
      to: data.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  /**
   * Confirme au titulaire du compte que son mot de passe vient d'être modifié
   * (alerte de sécurité si la demande ne vient pas de lui).
   */
  async sendPasswordChanged(data: { name: string; email: string; date: Date }): Promise<void> {
    const escapeHtml = (val: string) =>
      val.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
    const quand = data.date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    const lien = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');

    const subject = 'PHAOS TRACE - Votre mot de passe a été modifié';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <h2 style="color: #174c70;">Mot de passe modifié</h2>
        <p>Bonjour <strong>${escapeHtml(data.name)}</strong>,</p>
        <p>Le mot de passe de votre compte PHAOS TRACE (<strong>${escapeHtml(data.email)}</strong>) a été modifié le ${escapeHtml(quand)}.</p>
        <p>Toutes vos sessions ouvertes ont été fermées : reconnectez-vous avec votre nouveau mot de passe.</p>
        <p><a href="${escapeHtml(lien)}/login" style="display: inline-block; background: #174c70; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none;">Se connecter</a></p>
        <p style="color: #b91c1c;"><strong>Vous n'êtes pas à l'origine de ce changement ?</strong> Utilisez immédiatement « Mot de passe oublié ? » sur la page de connexion et prévenez l'administrateur PHAOS.</p>
      </div>
    `;
    const text = [
      `Bonjour ${data.name},`,
      `Le mot de passe de votre compte PHAOS TRACE (${data.email}) a été modifié le ${quand}.`,
      'Toutes vos sessions ont été fermées : reconnectez-vous avec votre nouveau mot de passe.',
      `Connexion : ${lien}/login`,
      "Vous n'êtes pas à l'origine de ce changement ? Utilisez « Mot de passe oublié ? » et prévenez l'administrateur PHAOS.",
    ].join('\n');

    await this.sendMail({ to: data.email, subject, html, text });
  }

  /**
   * Envoie les accès générés (identifiant + mot de passe) à un compte
   * institutionnel (Ministère / Responsable d'entreprise).
   */
  async sendInstitutionalCredentials(data: {
    name: string;
    email: string;
    username: string;
    password: string;
    roleLabel: string;
    organisationNom: string;
    dolibarrTiersId?: string | null;
    lienConnexion?: string;
  }): Promise<void> {
    const escapeHtml = (val: string) =>
      val.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));

    const lien =
      data.lienConnexion ||
      this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');

    const subject = `PHAOS TRACE — Vos accès ${data.roleLabel} (${data.organisationNom})`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <h2 style="color: #174c70;">Bienvenue sur PHAOS TRACE</h2>
        <p>Bonjour <strong>${escapeHtml(data.name)}</strong>,</p>
        <p>Vos identifiants d'accès pour <strong>${escapeHtml(data.organisationNom)}</strong> (${escapeHtml(data.roleLabel)}) ont été générés :</p>
        <ul>
          <li><strong>Email :</strong> ${escapeHtml(data.email)}</li>
          <li><strong>Nom d'utilisateur :</strong> ${escapeHtml(data.username)}</li>
          <li><strong>Mot de passe temporaire :</strong> <code>${escapeHtml(data.password)}</code></li>
          ${data.dolibarrTiersId ? `<li><strong>Référence Dolibarr :</strong> ${escapeHtml(data.dolibarrTiersId)}</li>` : ''}
        </ul>
        <p><a href="${escapeHtml(lien)}" style="display: inline-block; background: #174c70; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none;">Accéder à la plateforme</a></p>
        <p>Veuillez modifier votre mot de passe lors de votre première connexion.</p>
      </div>
    `;
    const text = [
      `Bonjour ${data.name},`,
      `Vos identifiants PHAOS TRACE pour ${data.organisationNom} (${data.roleLabel}) :`,
      `- Email : ${data.email}`,
      `- Nom d'utilisateur : ${data.username}`,
      `- Mot de passe temporaire : ${data.password}`,
      data.dolibarrTiersId ? `- Référence Dolibarr : ${data.dolibarrTiersId}` : '',
      `- Accès à la plateforme : ${lien}`,
    ]
      .filter(Boolean)
      .join('\n');

    await this.sendMail({
      to: data.email,
      subject,
      html,
      text,
    });
  }

  /**
   * Méthode privée centralisée pour tous les envois.
   */
  private async sendMail(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    if (this.brevoApiKey) {
      await this.sendMailBrevoApi(options);
      return;
    }
    if (!this.transporter) {
      throw new InternalServerErrorException(
        'Configuration e-mail absente (BREVO_API_KEY, ou MAIL_HOST / MAIL_USER / MAIL_PASSWORD).',
      );
    }
    try {
      const result = await this.transporter.sendMail({
        from: this.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      this.logger.log(
        `Email envoyé à ${options.to}. Message ID: ${result.messageId}`,
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Erreur lors de l'envoi du mail à ${options.to}.`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        `Échec SMTP (${detail}).`,
      );
    }
  }

  /** Envoi par l'API transactionnelle de Brevo (HTTPS). */
  private async sendMailBrevoApi(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    try {
      const reponse = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
          'api-key': this.brevoApiKey as string,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: this.fromName, email: this.fromEmail },
          to: [{ email: options.to }],
          subject: options.subject,
          htmlContent: options.html,
          textContent: options.text,
        }),
        signal: AbortSignal.timeout(BREVO_DELAI_MS),
      });
      const corps = (await reponse.json().catch(() => ({}))) as {
        messageId?: string;
        code?: string;
        message?: string;
      };
      if (!reponse.ok) {
        throw new Error(
          `Brevo a répondu ${reponse.status}${corps.code ? ` (${corps.code})` : ''} : ${corps.message ?? 'erreur inconnue'}`,
        );
      }
      this.logger.log(
        `Email envoyé à ${options.to} via l’API Brevo. Message ID: ${corps.messageId ?? '—'}`,
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`Erreur lors de l'envoi du mail à ${options.to} : ${detail}`);
      throw new InternalServerErrorException(`Échec de l’envoi par l’API Brevo (${detail}).`);
    }
  }
}
