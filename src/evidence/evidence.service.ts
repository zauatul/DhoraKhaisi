import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    ConflictException,
    BadRequestException,
    UnauthorizedException,
    UnsupportedMediaTypeException,
    PayloadTooLargeException,
    Logger,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import {
    Repository,
    DataSource,
    EntityManager,
} from 'typeorm';

import { mkdir, writeFile, unlink, open } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { randomUUID } from 'node:crypto';

import { fileTypeFromBuffer } from 'file-type';

import { Evidence } from './entities/evidence.entity.js';
import { Report } from '../reports/entities/report.entity.js';
import { User } from '../users/entities/user.entity.js';

import { ReportsService } from '../reports/reports.service.js';
import { UploadEvidenceDto } from './dtos/upload-evidence.dto.js';
import { ReportStatus } from '../common/enums/report-status.enum.js';
import { UserRole } from '../common/enums/user-role.enum.js';



@Injectable()
export class EvidenceService {

    private readonly uploadDirectory = resolve(
        'private-storage/evidence',
    );

    private readonly logger = new Logger(EvidenceService.name);

    constructor(
        @InjectRepository(Evidence)
        private readonly evidenceRepository: Repository<Evidence>,

        private readonly reportsService: ReportsService,

        private readonly dataSource: DataSource,
    ) {}

    // ==========================================
    // UPLOAD EVIDENCE
    // ==========================================

    async uploadEvidence(
        reportId: string,
        userId: string,
        file: Express.Multer.File,
        uploadEvidenceDto: UploadEvidenceDto,
    ) {

        if (!file?.buffer?.length) {
            throw new BadRequestException('File is required');
        }

        if (file.buffer.length > 10 * 1024 * 1024) {
            throw new PayloadTooLargeException(
                'File size cannot exceed 10 MB',
            );
        }

        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
        ];

        const fileType = await fileTypeFromBuffer(
            file.buffer,
        ).catch(() => undefined);

        if (!fileType || !allowedTypes.includes(fileType.mime)) {
            throw new UnsupportedMediaTypeException(
                'Unsupported file type',
            );
        }

        const report = await this.reportsService.findById(reportId);

        this.validateModification(report, userId);

        const storageKey = `${randomUUID()}.${fileType.ext}`;

        const filePath = resolve(
            this.uploadDirectory,
            storageKey,
        );

        const originalName = basename(
            file.originalname.replace(/\\/g, '/'),
        )
            .replace(/[\x00-\x1F\x7F]/g, '')
            .trim()
            .slice(0, 255) || 'attachment';

        await mkdir(this.uploadDirectory, {
            recursive: true,
            mode: 0o700,
        });

        await writeFile(filePath, file.buffer, {
            flag: 'wx',
            mode: 0o600,
        });

        try {

            return await this.dataSource.transaction(
                async (manager) => {

                    await this.getActiveUser(manager, userId);

                    const lockedReport =
                        await this.reportsService.getLockedReport(
                            manager,
                            reportId,
                        );

                    this.validateModification(
                        lockedReport,
                        userId,
                    );

                    const repository =
                        manager.getRepository(Evidence);

                    const count = await repository.count({
                        where: {
                            report: { id: reportId },
                        },
                    });

                    if (count >= 10) {
                        throw new ConflictException(
                            'Maximum 10 evidence files are allowed',
                        );
                    }

                    const evidence = repository.create({
                        fileUrl: storageKey,
                        fileName: originalName,
                        fileType: fileType.mime,
                        fileSize: file.buffer.length,
                        evidenceType: uploadEvidenceDto.evidenceType,
                        report: lockedReport,
                    });

                    const savedEvidence =
                        await repository.save(evidence);

                    return {
                        message: 'Evidence uploaded successfully',
                        evidence: this.getSafeEvidence(savedEvidence),
                    };
                },
            );

        } catch (error) {

            await unlink(filePath).catch(() => {
                this.logger.error('Evidence file cleanup failed');
            });

            throw error;
        }
    }

    // ==========================================
    // GET REPORT EVIDENCE
    // ==========================================

    async getReportEvidence(
        reportId: string,
        userId: string,
    ) {

        const report =
            await this.reportsService.findById(reportId);

        await this.validateAccess(report, userId);

        const evidences = await this.evidenceRepository.find({
            where: {
                report: { id: reportId },
            },
            order: {
                createdAt: 'DESC',
                id: 'DESC',
            },
        });

        return evidences.map(
            evidence => this.getSafeEvidence(evidence),
        );
    }

    // ==========================================
    // DOWNLOAD EVIDENCE
    // ==========================================

    async downloadEvidence(
        reportId: string,
        evidenceId: string,
        userId: string,
    ) {

        const report =
            await this.reportsService.findById(reportId);

        await this.validateAccess(report, userId);

        const evidence = await this.findEvidence(
            this.evidenceRepository,
            reportId,
            evidenceId,
        );

        const filePath = this.getFilePath(evidence.fileUrl);

        const fileHandle = await open(filePath, 'r').catch(
            (error: NodeJS.ErrnoException) => {

                if (error.code === 'ENOENT') {
                    throw new NotFoundException('File not found');
                }

                throw error;
            },
        );

        try {

            const stats = await fileHandle.stat();

            if (!stats.isFile()) {
                throw new NotFoundException('File not found');
            }

            return {
                stream: fileHandle.createReadStream({
                    autoClose: true,
                }),
                fileSize: stats.size,
                fileName: evidence.fileName,
                fileType: evidence.fileType,
            };

        } catch (error) {

            await fileHandle.close();

            throw error;
        }
    }

    // ==========================================
    // DELETE EVIDENCE
    // ==========================================

    async deleteEvidence(
        reportId: string,
        evidenceId: string,
        userId: string,
    ) {

        const filePath = await this.dataSource.transaction(
            async (manager) => {

                await this.getActiveUser(manager, userId);

                const report =
                    await this.reportsService.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateModification(report, userId);

                const repository = manager.getRepository(Evidence);

                const evidence = await this.findEvidence(
                    repository,
                    reportId,
                    evidenceId,
                );

                const path = this.getFilePath(evidence.fileUrl);

                await repository.delete(evidence.id);

                return path;
            },
        );

        await unlink(filePath).catch(
            (error: NodeJS.ErrnoException) => {

                if (error.code !== 'ENOENT') {
                    this.logger.error('Evidence file deletion failed');
                }
            },
        );

        return {
            message: 'Evidence deleted successfully',
        };
    }

    // ==========================================
    // FIND EVIDENCE
    // ==========================================

    private async findEvidence(
        repository: Repository<Evidence>,
        reportId: string,
        evidenceId: string,
    ) {

        const evidence = await repository
            .createQueryBuilder('evidence')
            .addSelect('evidence.fileUrl')
            .innerJoin('evidence.report', 'report')
            .where('evidence.id = :evidenceId', {
                evidenceId,
            })
            .andWhere('report.id = :reportId', {
                reportId,
            })
            .getOne();

        if (!evidence) {
            throw new NotFoundException('Evidence not found');
        }

        return evidence;
    }

    // ==========================================
    // VALIDATE UPLOAD AND DELETE PERMISSION
    // ==========================================

    private validateModification(
        report: Report,
        userId: string,
    ) {

        if (report.user.id !== userId) {
            throw new ForbiddenException(
                'You do not own this report',
            );
        }

        if (report.status !== ReportStatus.PENDING) {
            throw new ConflictException(
                'Only pending reports can modify evidence',
            );
        }
    }

    // ==========================================
    // VALIDATE READ PERMISSION
    // ==========================================

    private async validateAccess(
        report: Report,
        userId: string,
    ) {

        const user = await this.dataSource
            .getRepository(User)
            .findOne({
                where: { id: userId },
            });

        if (!user || !user.isActive) {
            throw new UnauthorizedException(
                'Account is unavailable',
            );
        }

        if (report.user.id === userId) {
            return;
        }

        if (report.business.owner?.id === userId) {
            throw new NotFoundException('Report not found');
        }

        const isAdmin = user.role === UserRole.ADMIN;

        const isAssignedModerator =
            user.role === UserRole.MODERATOR &&
            report.reviewedBy?.id === userId;

        if (!isAdmin && !isAssignedModerator) {
            throw new NotFoundException('Report not found');
        }
    }

    // ==========================================
    // GET ACTIVE USER
    // ==========================================

    private async getActiveUser(
        manager: EntityManager,
        userId: string,
    ) {

        const user = await manager.getRepository(User).findOne({
            where: { id: userId },
            lock: {
                mode: 'pessimistic_write',
            },
        });

        if (!user || !user.isActive) {
            throw new UnauthorizedException(
                'Account is unavailable',
            );
        }

        return user;
    }

    // ==========================================
    // GET PRIVATE FILE PATH
    // ==========================================

    private getFilePath(storageKey: string) {

        if (!/^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/i.test(storageKey)) {
            throw new BadRequestException('Invalid storage key');
        }

        return resolve(this.uploadDirectory, storageKey);
    }

    // ==========================================
    // SAFE EVIDENCE RESPONSE
    // ==========================================

    private getSafeEvidence(evidence: Evidence) {

        return {
            id: evidence.id,
            fileName: evidence.fileName,
            fileType: evidence.fileType,
            fileSize: evidence.fileSize,
            evidenceType: evidence.evidenceType,
            createdAt: evidence.createdAt,
        };
    }
}