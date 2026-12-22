import { Injectable, ForbiddenException } from '@nestjs/common';
import { UserChannel } from '../enums/user-channel.enum';
import { RoleName } from '../enums';
import { User } from '../../modules/identity/users/entities/user.entity';

@Injectable()
export class ChannelService {
  /**
   * Parse and normalise the `x-channel` header.
   * Throws ForbiddenException if missing or invalid.
   */
  parseHeader(value: string | undefined): UserChannel {
    if (!value) {
      throw new ForbiddenException('Header x-channel manquant.');
    }
    const normalized = value.trim().toUpperCase();
    if (normalized === UserChannel.WEB) return UserChannel.WEB;
    if (normalized === UserChannel.MOBILE) return UserChannel.MOBILE;
    throw new ForbiddenException('Valeur de x-channel invalide.');
  }

  /** Default channel matrix per role (as defined in the specification). */
  isChannelAllowedForRole(role: RoleName | string, channel: UserChannel): boolean {
    const normalized = String(role || '').trim().toUpperCase();
    switch (normalized) {
      case RoleName.AGENT_TERRAIN:
      case RoleName.REVENDEUR:
      case RoleName.RESPONSABLE_PRODUIT:
        return channel === UserChannel.MOBILE;
      case RoleName.RESPONSABLE_ENTREPRISE:
        return channel === UserChannel.WEB || channel === UserChannel.MOBILE;
      case RoleName.SUPERADMIN:
      case RoleName.MINISTERE:
        return channel === UserChannel.WEB;
      default:
        return false;
    }
  }

  /** Verify that a given user may access the supplied channel. */
  ensureUserChannel(user: User, channel: UserChannel) {
    if (!this.isChannelAllowedForRole(user.role.name, channel)) {
      throw new ForbiddenException(
        `Accès refusé : le rôle ${user.role.name} n'est pas autorisé sur le canal ${channel}.`,
      );
    }
  }
}
