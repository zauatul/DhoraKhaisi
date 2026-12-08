import {
    Controller,
    Get,
    Post,
    Patch,
    Body,
    Param,
    ParseUUIDPipe,
    UseGuards,
} from '@nestjs/common';

import { CategoriesService } from './categories.service.js';

import { CreateCategoryDto } from './dtos/create-category.dto.js';
import { UpdateCategoryDto } from './dtos/update-category.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { RolesGuard } from '../common/gaurds/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';


@Controller('categories')
export class CategoriesController {

    constructor(
        private readonly categoriesService:
            CategoriesService,
    ) {}

    // ==========================================
    // CREATE BUSINESS CATEGORY
    // ==========================================

    @Post('businesses')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async createBusinessCategory(
        @Body() createCategoryDto: CreateCategoryDto,
    ) {

        return this.categoriesService
            .createBusinessCategory(createCategoryDto);
    }

    // ==========================================
    // GET ACTIVE BUSINESS CATEGORIES
    // ==========================================

    @Get('businesses')
    async getBusinessCategories() {

        return this.categoriesService
            .getBusinessCategories();
    }

    // ==========================================
    // GET ALL BUSINESS CATEGORIES FOR ADMIN
    // ==========================================

    @Get('businesses/manage')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async getAllBusinessCategories() {

        return this.categoriesService
            .getAllBusinessCategories();
    }

    // ==========================================
    // GET BUSINESS CATEGORY BY ID
    // ==========================================

    @Get('businesses/:id')
    async getBusinessCategoryById(
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        return this.categoriesService
            .getBusinessCategoryById(id);
    }

    // ==========================================
    // UPDATE BUSINESS CATEGORY
    // ==========================================

    @Patch('businesses/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async updateBusinessCategory(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateCategoryDto: UpdateCategoryDto,
    ) {

        return this.categoriesService
            .updateBusinessCategory(
                id,
                updateCategoryDto,
            );
    }

    // ==========================================
    // CREATE REPORT CATEGORY
    // ==========================================

    @Post('reports')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async createReportCategory(
        @Body() createCategoryDto: CreateCategoryDto,
    ) {

        return this.categoriesService
            .createReportCategory(createCategoryDto);
    }

    // ==========================================
    // GET ACTIVE REPORT CATEGORIES
    // ==========================================

    @Get('reports')
    async getReportCategories() {

        return this.categoriesService
            .getReportCategories();
    }

    // ==========================================
    // GET ALL REPORT CATEGORIES FOR ADMIN
    // ==========================================

    @Get('reports/manage')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async getAllReportCategories() {

        return this.categoriesService
            .getAllReportCategories();
    }

    // ==========================================
    // GET REPORT CATEGORY BY ID
    // ==========================================

    @Get('reports/:id')
    async getReportCategoryById(
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        return this.categoriesService
            .getReportCategoryById(id);
    }

    // ==========================================
    // UPDATE REPORT CATEGORY
    // ==========================================

    @Patch('reports/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async updateReportCategory(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateCategoryDto: UpdateCategoryDto,
    ) {

        return this.categoriesService
            .updateReportCategory(
                id,
                updateCategoryDto,
            );
    }
}