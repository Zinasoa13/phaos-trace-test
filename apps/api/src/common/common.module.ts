import { Module, Global } from '@nestjs/common';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';
import { ChannelService } from './services/channel.service';
import { ChannelGuard } from './guards/channel.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AuthExceptionFilter } from './filters/auth-exception.filter';
import { UnsupportedMediaTypeFilter } from './filters/unsupported-media-type.filter';

@Global()
@Module({
  providers: [
    JwtAuthGuard,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    ChannelService,
    ChannelGuard,
    {
      provide: APP_GUARD,
      useClass: ChannelGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AuthExceptionFilter,
    },
    {
      provide: APP_FILTER,
      useClass: UnsupportedMediaTypeFilter,
    },
  ],
  exports: [ChannelService, ChannelGuard, JwtAuthGuard],
})
export class CommonModule {}
