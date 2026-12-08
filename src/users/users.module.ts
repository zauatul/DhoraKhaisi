import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UsersController } from './users.controller.js';
import { User } from './entities/user.entity.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Report } from '../reports/entities/report.entity.js';
import { Business } from '../businesses/entities/business.entity.js';
import { Dispute } from '../disputes/entities/dispute.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, Report, Business, Dispute])],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
