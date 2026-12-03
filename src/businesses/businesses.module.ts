import { Module } from '@nestjs/common';
import { BusinessesService } from './businesses.service.js';
import { BusinessesController } from './businesses.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from './entities/business.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Business])],
  controllers: [BusinessesController],
  providers: [BusinessesService],
})
export class BusinessesModule {}
