import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CHANNELS_KEY } from '../decorators/channel.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ChannelService } from '../services/channel.service';
import { UserChannel } from '../enums/user-channel.enum';

@Injectable()
export class ChannelGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly channelService: ChannelService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    // Bypass for public routes (@Public())
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    // No authenticated user (e.g., login) – let route handle its own checks
    if (!user) {
      return true;
    }

    // Parse and validate x-channel header
    const headerValue = request.headers['x-channel'];
    if (Array.isArray(headerValue)) {
      throw new ForbiddenException('Multiple x-channel headers are not allowed.');
    }
    const channel: UserChannel = this.channelService.parseHeader(
      typeof headerValue === 'string' ? headerValue : undefined,
    );

    // Explicit restriction via @RequireChannels decorator
    const required = this.reflector.getAllAndOverride<UserChannel[]>(
      CHANNELS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required && required.length > 0) {
      if (!required.includes(channel)) {
        throw new ForbiddenException(`Accès refusé : canal ${channel} non autorisé pour cette route.`);
      }
      return true; // decorator overrides default role matrix
    }

    // Enforce default role‑channel matrix
    this.channelService.ensureUserChannel(user, channel);
    return true;
  }
}
