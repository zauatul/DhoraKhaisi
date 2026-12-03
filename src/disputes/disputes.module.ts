import { Module } from '@nestjs/common';
import { DisputesService } from './disputes.service.js';
import { DisputesController } from './disputes.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Dispute } from './entities/dispute.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Dispute])],
  controllers: [DisputesController],
  providers: [DisputesService],
})
export class DisputesModule {}
