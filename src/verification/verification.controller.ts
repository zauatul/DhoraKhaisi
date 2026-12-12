import {
    Controller,
    Post,
    Get,
    Req,
    Body,
    Query,
    Param,
    UploadedFile,
    UseGuards,
    UseInterceptors,
    ParseUUIDPipe,
    StreamableFile,
    Header,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { memoryStorage } from 'multer';

import type { Request } from 'express';

import { VerificationService } from './verification.service.js';

import { CreateVerificationDto } from './dtos/create-verification.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';
import { PaginationDto } from '../common/dtos/pagination.dto.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class VerificationController {

    constructor(
        private readonly verificationService:
            VerificationService,
    ) {}

    // ==========================================
    // SUBMIT VERIFICATION REQUEST
    // ==========================================

    @Post('businesses/:businessId/verifications')
    @UseInterceptors(
        FileInterceptor('document', {
            storage: memoryStorage(),

            limits: {
                fileSize: 10 * 1024 * 1024,
                files: 1,
                fields: 1,
                fieldSize: 8192,
            },
        }),
    )
    async createVerification(
        @Req() request: Request,

        @Param('businessId', ParseUUIDPipe)
        businessId: string,

        @UploadedFile()
        file: Express.Multer.File,

        @Body()
        dto: CreateVerificationDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .createVerification(
                businessId,
                user.id,
                file,
                dto,
            );
    }

    // ==========================================
    // GET MY VERIFICATIONS
    // ==========================================

    @Get('verifications/me')
    @Header('Cache-Control', 'private, no-store')
    async getMyVerifications(
        @Req() request: Request,
        @Query() paginationDto: PaginationDto,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .getMyVerifications(
                user.id,
                paginationDto,
            );
    }

    // ==========================================
    // GET VERIFICATION DETAILS
    // ==========================================

    @Get('verifications/:id')
    @Header('Cache-Control', 'private, no-store')
    async getVerificationById(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as AuthenticatedUser;

        return this.verificationService
            .getVerificationById(
                id,
                user.id,
            );
    }

    // ==========================================
    // DOWNLOAD DOCUMENT
    // ==========================================

    @Get('verifications/:id/document')
    @Header('Cache-Control', 'private, no-store')
    @Header('X-Content-Type-Options', 'nosniff')
    async downloadDocument(
        @Req() request: Request,
        @Param('id', ParseUUIDPipe) id: string,
    ) {

        const user =
            request.user as AuthenticatedUser;

        const result =
            await this.verificationService
                .downloadDocument(
                    id,
                    user.id,
                );

        return new StreamableFile(
            result.stream,
            {
                type: 'application/octet-stream',

                disposition:
                    `attachment; filename="${result.fileName}"`,

                length: result.fileSize,
            },
        );
    }
}