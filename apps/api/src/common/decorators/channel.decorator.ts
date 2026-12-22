import { SetMetadata } from '@nestjs/common';
import { UserChannel } from '../enums/user-channel.enum';

export const CHANNELS_KEY = 'required_channels';
/**
 * Decorateur permettant de spécifier les canaux autorisés pour une route.
 * Exemple : @RequireChannels(UserChannel.MOBILE)
 */
export const RequireChannels = (...channels: UserChannel[]) =>
  SetMetadata(CHANNELS_KEY, channels);
