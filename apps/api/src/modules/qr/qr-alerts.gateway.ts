import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { AlerteAnomalie } from './entities/alerte-anomalie.entity';

/**
 * Passerelle WebSocket pour la diffusion des alertes critiques en temps réel (Tâche 4.2).
 *
 * Émet les événements vers l'interface Superadmin (canal `/alertes`) :
 *  - `alerte_critique` : déclenchée immédiatement lors d'un doublon de QR code ou blocage.
 *  - `alerte_mise_a_jour` : lors d'un changement de statut (en cours, résolue).
 */
@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/alertes',
})
export class QrAlertsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(QrAlertsGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connecté au canal WebSocket alertes : ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client déconnecté du canal WebSocket alertes : ${client.id}`);
  }

  /**
   * Émet un événement d'alerte critique temps réel à destination du panneau Superadmin.
   */
  emettreAlerte(alerte: AlerteAnomalie): void {
    if (this.server) {
      this.server.emit('alerte_critique', alerte);
      this.logger.warn(
        `[WebSocket] Alerte critique temps réel émise : [${alerte.type_anomalie}] ${alerte.numero_serie || alerte.id} - ${alerte.description}`,
      );
    }
  }

  /**
   * Émet un événement de mise à jour de statut d'alerte.
   */
  emettreAlerteMiseAJour(alerte: AlerteAnomalie): void {
    if (this.server) {
      this.server.emit('alerte_mise_a_jour', alerte);
      this.logger.log(
        `[WebSocket] Mise à jour d'alerte émise : id=${alerte.id}, statut=${alerte.statut}`,
      );
    }
  }

  /**
   * Émet un événement temps réel lorsqu'un QR code produit est activé sur mobile.
   */
  emettreQrActive(payload: {
    qr_id: string;
    code: string;
    produit_id: string;
    numero_serie: string;
    statut_qr: string;
    statut_produit: string;
    date_activation: Date;
  }): void {
    if (this.server) {
      this.server.emit('qr_active', payload);
      this.logger.log(
        `[WebSocket] Activation QR temps réel émise : ${payload.numero_serie} (${payload.code})`,
      );
    }
  }
}
