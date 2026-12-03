import { Module } from '@nestjs/common';
import { VerificationService } from './verification.service.js';
import { VerificationController } from './verification.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessVerification } from './entities/business-verification.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([BusinessVerification])],
  controllers: [VerificationController],
  providers: [VerificationService],
})
export class VerificationModule {}
