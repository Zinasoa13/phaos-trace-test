import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JWT_AUDIENCE, JWT_ISSUER, type JwtPayload } from '../identity/auth/token.service';
import type { Notification } from './entities/notification.entity';

const salleUtilisateur = (utilisateurId: string) => `utilisateur:${utilisateurId}`;
const salleRole = (role: string) => `role:${role.toUpperCase()}`;

/**
 * Canal temps réel `/notifications`.
 *
 * Le client s'authentifie avec son jeton d'accès (`handshake.auth.token`) et
 * rejoint une salle privée : il ne reçoit que ses propres notifications.
 */
@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/notifications',
})
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extraireToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.get<string>(
          'jwt.accessSecret',
          'phaos_access_secret_token_secure_key_2026_trace',
        ),
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!payload?.sub || payload.token_use !== 'access') {
        client.disconnect(true);
        return;
      }
      await client.join(salleUtilisateur(payload.sub));
      if (payload.role) await client.join(salleRole(payload.role));
    } catch {
      client.disconnect(true);
    }
  }

  private extraireToken(client: Socket): string | null {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    if (typeof auth?.token === 'string' && auth.token) return auth.token;
    const entete = client.handshake.headers.authorization;
    if (typeof entete === 'string' && entete.startsWith('Bearer ')) {
      return entete.slice('Bearer '.length);
    }
    return null;
  }

  envoyer(notification: Notification): void {
    if (!this.server) return;
    try {
      this.server
        .to(salleUtilisateur(notification.destinataire_id))
        .emit('notification', notification);
    } catch (erreur) {
      this.logger.error(`Émission WebSocket de la notification impossible : ${String(erreur)}`);
    }
  }

  /** Diffuse un évènement à tous les comptes connectés d'un rôle. */
  diffuserAuRole(role: string, evenement: string, donnees?: unknown): void {
    if (!this.server) return;
    try {
      this.server.to(salleRole(role)).emit(evenement, donnees ?? {});
    } catch (erreur) {
      this.logger.error(`Diffusion WebSocket « ${evenement} » impossible : ${String(erreur)}`);
    }
  }

  /** Synchronise les autres onglets ouverts du même utilisateur. */
  signalerSynchronisation(utilisateurId: string): void {
    if (!this.server) return;
    this.server.to(salleUtilisateur(utilisateurId)).emit('notifications_synchro');
  }
}
