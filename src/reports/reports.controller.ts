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
    HttpCode,
    HttpStatus,
    Header,
} from '@nestjs/common';

import type { Request } from 'express';

import { ReportsService } from './reports.service.js';

import { CreateReportDto } from './dtos/create-report.dto.js';
import { UpdateReportDto } from './dtos/update-report.dto.js';
import { FilterReportDto } from './dtos/filter-report.dto.js';
import { ResolveReportDto } from './dtos/resolve-report.dto.js';
import { WithdrawReportDto } from './dtos/withdraw-report.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';
import { OptionalJwtAuthGuard } from '../common/gaurds/optional-jwt-auth.guard.js';


@Controller('reports')
export class ReportsController {

    constructor(
        private readonly reportsService:
            ReportsService,
    ) {}

    // ==========================================
    // CREATE REPORT
    // ==========================================

    @Post()
    @UseGuards(JwtAuthGuard)
    async createReport(
        @Req() request: Request,
        @Body() createReportDto: CreateReportDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.reportsService.createReport(
            user.id,
            createReportDto,
        );
    }

    // ==========================================
    // GET ALL PUBLIC REPORTS
    // ==========================================

    @Get()
    async getReports(
        @Query() filterDto: FilterReportDto,
    ) {

        return this.reportsService.getReports(
            filterDto,
        );
    }

    // ==========================================
    // GET PUBLIC REPORT STATISTICS
    // ==========================================

    @Get('statistics')
    async getReportStatistics() {

        return this.reportsService
            .getReportStatistics();
    }

    // ==========================================
    // GET REPORT DETAILS
    // ==========================================

    @Get(':id')
    @UseGuards(OptionalJwtAuthGuard)
    @Header('Cache-Control', 'private, no-store')
    async getReportById(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as
                AuthenticatedUser | undefined;

        return this.reportsService.getReportById(
            id,
            user,
        );
    }

    // ==========================================
    // UPDATE REPORT
    // ==========================================

    @Patch(':id')
    @UseGuards(JwtAuthGuard)
    async updateReport(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateReportDto: UpdateReportDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.reportsService.updateReport(
            id,
            user.id,
            updateReportDto,
        );
    }

    // ==========================================
    // WITHDRAW REPORT
    // ==========================================

    @Post(':id/withdraw')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    async withdrawReport(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() withdrawReportDto: WithdrawReportDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.reportsService.withdrawReport(
            id,
            user.id,
            withdrawReportDto,
        );
    }

    // ==========================================
    // GET REPORT STATUS
    // ==========================================

    @Get(':id/status')
    @UseGuards(OptionalJwtAuthGuard)
    @Header('Cache-Control', 'private, no-store')
    async getReportStatus(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as
                AuthenticatedUser | undefined;

        return this.reportsService.getReportStatus(
            id,
            user,
        );
    }

    // ==========================================
    // GET REPORT STATUS HISTORY
    // ==========================================

    @Get(':id/history')
    @UseGuards(JwtAuthGuard)
    @Header('Cache-Control', 'private, no-store')
    async getReportHistory(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.reportsService.getReportHistory(
            id,
            user,
        );
    }

    // ==========================================
    // RESOLVE REPORT
    // ==========================================

    @Post(':id/resolve')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    async resolveReport(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() resolveReportDto: ResolveReportDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.reportsService.resolveReport(
            id,
            user.id,
            resolveReportDto,
        );
    }
}