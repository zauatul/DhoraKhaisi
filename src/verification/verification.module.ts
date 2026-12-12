import { Module } from '@nestjs/common';
import { VerificationService } from './verification.service.js';
import { VerificationController } from './verification.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessVerification } from './entities/business-verification.entity.js';
import { VerificationModerationController } from './verification-moderation.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([BusinessVerification])],
  controllers: [VerificationController,  VerificationModerationController,],
  providers: [VerificationService],
  exports: [
        VerificationService,
    ],
})
export class VerificationModule {}
