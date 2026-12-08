import {
    Controller,
    Get,
    Post,
    Patch,
    Body,
    Param,
    Query,
    Req,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';

import type { Request } from 'express';

import { BusinessesService } from './businesses.service.js';

import { CreateBusinessDto } from './dtos/create-business.dto.js';
import { UpdateBusinessDto } from './dtos/update-business.dto.js';
import { FilterBusinessDto } from './dtos/filter-business.dto.js';
import { FilterBusinessReportsDto } from './dtos/filter-business-reports.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';
import { RolesGuard } from '../common/gaurds/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';


@Controller('businesses')
export class BusinessesController {

    constructor(
        private readonly businessesService:
            BusinessesService,
    ) {}

    // ==========================================
    // CREATE BUSINESS
    // ==========================================

    @Post()
    @UseGuards(JwtAuthGuard)
    async createBusiness(
        @Req() request: Request,
        @Body() createBusinessDto: CreateBusinessDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.businessesService.createBusiness(
            user.id,
            createBusinessDto,
        );
    }

    // ==========================================
    // GET ALL BUSINESSES
    // ==========================================

    @Get()
    async getBusinesses(
        @Query() filterDto: FilterBusinessDto,
    ) {

        return this.businessesService.getBusinesses(
            filterDto,
        );
    }

    // ==========================================
    // GET BUSINESS DETAILS
    // ==========================================

    @Get(':id')
    async getBusinessById(
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        return this.businessesService.getBusinessById(
            id,
        );
    }

    // ==========================================
    // UPDATE BUSINESS
    // ==========================================

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(
        UserRole.BUSINESS_OWNER,
        UserRole.ADMIN,
    )
    async updateBusiness(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateBusinessDto: UpdateBusinessDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.businessesService.updateBusiness(
            id,
            user,
            updateBusinessDto,
        );
    }

    // ==========================================
    // GET BUSINESS REPORTS
    // ==========================================

    @Get(':id/reports')
    async getBusinessReports(
        @Param('id', ParseUUIDPipe) id: string,
        @Query() filterDto: FilterBusinessReportsDto,
    ) {

        return this.businessesService
            .getBusinessReports(
                id,
                filterDto,
            );
    }

    // ==========================================
    // GET BUSINESS STATISTICS
    // ==========================================

    @Get(':id/statistics')
    async getBusinessStatistics(
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        return this.businessesService
            .getBusinessStatistics(id);
    }

    // ==========================================
    // GET BUSINESS DASHBOARD
    // ==========================================

    @Get(':id/dashboard')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(
        UserRole.BUSINESS_OWNER,
        UserRole.ADMIN,
    )
    async getBusinessDashboard(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.businessesService
            .getBusinessDashboard(
                id,
                user,
            );
    }
}