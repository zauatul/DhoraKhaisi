import {
    Controller,
    Get,
    Post,
    Req,
    Body,
    Query,
    Param,
    UseGuards,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Header,
} from '@nestjs/common';

import type { Request } from 'express';

import { VerificationService } from './verification.service.js';

import { ReviewVerificationDto } from './dtos/review-verification.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { RolesGuard } from '../common/gaurds/roles.guard.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PaginationDto } from '../common/dtos/pagination.dto.js';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';

@Controller('moderation/verifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.MODERATOR)
export class VerificationModerationController {

    constructor(
        private readonly verificationService:
            VerificationService,
    ) {}

    // ==========================================
    // GET PENDING VERIFICATIONS
    // ==========================================

    @Get()
    @Header('Cache-Control', 'private, no-store')
    async getPendingVerifications(
        @Req() request: Request,
        @Query() paginationDto: PaginationDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .getPendingVerifications(
                user.id,
                paginationDto,
            );
    }

    // ==========================================
    // APPROVE VERIFICATION
    // ==========================================

    @Post(':id/approve')
    @HttpCode(HttpStatus.OK)
    async approveVerification(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: ReviewVerificationDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .approveVerification(
                id,
                user.id,
                dto,
            );
    }

    // ==========================================
    // REJECT VERIFICATION
    // ==========================================

    @Post(':id/reject')
    @HttpCode(HttpStatus.OK)
    async rejectVerification(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: ReviewVerificationDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .rejectVerification(
                id,
                user.id,
                dto,
            );
    }
}