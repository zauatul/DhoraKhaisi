import { Module } from '@nestjs/common';
import { ResponsesService } from './responses.service.js';
import { ResponsesController } from './responses.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessResponse } from './entities/business-response.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([BusinessResponse])],
  controllers: [ResponsesController],
  providers: [ResponsesService],
})
export class ResponsesModule {}
