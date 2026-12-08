import { Module } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { CategoriesController } from './categories.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessCategory } from './entities/business-category.entity.js';
import { ReportCategory } from './entities/report-category.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([BusinessCategory, ReportCategory])],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
