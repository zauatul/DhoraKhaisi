import {
    Controller,
    Post,
    Get,
    Delete,
    Req,
    Body,
    Param,
    Header,
    ParseUUIDPipe,
    UploadedFile,
    UseGuards,
    UseInterceptors,
    StreamableFile,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { memoryStorage } from 'multer';

import type { Request } from 'express';

import { EvidenceService } from './evidence.service.js';

import { UploadEvidenceDto } from './dtos/upload-evidence.dto.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';


@Controller('reports/:reportId/evidence')
@UseGuards(JwtAuthGuard)
export class EvidenceController {

    constructor(
        private readonly evidenceService: EvidenceService,
    ) {}

    // ==========================================
    // UPLOAD EVIDENCE
    // ==========================================

    @Post()
    @UseInterceptors(
        FileInterceptor('file', {
            storage: memoryStorage(),
            limits: {
                fileSize: 10 * 1024 * 1024,
                files: 1,
                fields: 1,
                fieldSize: 1024,
            },
        }),
    )
    async uploadEvidence(
        @Req() request: Request,
        @Param('reportId', ParseUUIDPipe) reportId: string,
        @UploadedFile() file: Express.Multer.File,
        @Body() uploadEvidenceDto: UploadEvidenceDto,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.evidenceService.uploadEvidence(
            reportId,
            user.id,
            file,
            uploadEvidenceDto,
        );
    }

    // ==========================================
    // GET REPORT EVIDENCE
    // ==========================================

    @Get()
    @Header('Cache-Control', 'private, no-store')
    async getReportEvidence(
        @Req() request: Request,
        @Param('reportId', ParseUUIDPipe) reportId: string,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.evidenceService.getReportEvidence(
            reportId,
            user.id,
        );
    }

    // ==========================================
    // DOWNLOAD EVIDENCE
    // ==========================================

    @Get(':id/download')
    @Header('Cache-Control', 'private, no-store')
    @Header('X-Content-Type-Options', 'nosniff')
    async downloadEvidence(
        @Req() request: Request,
        @Param('reportId', ParseUUIDPipe) reportId: string,
        @Param('id', ParseUUIDPipe) evidenceId: string,
    ) {

        const user = request.user as AuthenticatedUser;

        const result = await this.evidenceService.downloadEvidence(
            reportId,
            evidenceId,
            user.id,
        );

        const fileName = encodeURIComponent(
            result.fileName.toLowerCase(),
        ).replace(
            /['()*]/g,
            char => '%' + char.charCodeAt(0).toString(16),
        );

        return new StreamableFile(result.stream, {
            type: 'application/octet-stream',
            disposition: `attachment; filename*=UTF-8''${fileName}`,
            length: result.fileSize,
        });
    }

    // ==========================================
    // DELETE EVIDENCE
    // ==========================================

    @Delete(':id')
    async deleteEvidence(
        @Req() request: Request,
        @Param('reportId', ParseUUIDPipe) reportId: string,
        @Param('id', ParseUUIDPipe) evidenceId: string,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.evidenceService.deleteEvidence(
            reportId,
            evidenceId,
            user.id,
        );
    }
}