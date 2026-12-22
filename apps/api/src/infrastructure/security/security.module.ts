import { Module, Global } from '@nestjs/common';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordHashService } from './password-hash.service';
import { PasswordGeneratorService } from './password-generator.service';

@Global()
@Module({
  providers: [
    PasswordHasherService,
    PasswordHashService,
    PasswordGeneratorService,
  ],
  exports: [
    PasswordHasherService,
    PasswordHashService,
    PasswordGeneratorService,
  ],
})
export class SecurityModule {}