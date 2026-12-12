import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    ConflictException,
    UnauthorizedException,
    BadRequestException,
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

import {
    mkdir,
    writeFile,
    unlink,
    open,
} from 'node:fs/promises';

import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

import { fileTypeFromBuffer } from 'file-type';

import { BusinessVerification } from './entities/business-verification.entity.js';
import { Business } from '../businesses/entities/business.entity.js';
import { User } from '../users/entities/user.entity.js';

import { CreateVerificationDto } from './dtos/create-verification.dto.js';
import { ReviewVerificationDto } from './dtos/review-verification.dto.js';
import { VerificationStatus } from '../common/enums/verification-status.enum.js';
import { PaginationDto } from '../common/dtos/pagination.dto.js';
import { BusinessStatus } from '../common/enums/business-status.enum.js';
import { UserRole } from '../common/enums/user-role.enum.js';



@Injectable()
export class VerificationService {

    private readonly uploadDirectory = resolve( 'private-storage/verifications', );

    private readonly logger = new Logger(VerificationService.name);

    constructor(
        @InjectRepository(BusinessVerification)
        private readonly verificationRepository:
            Repository<BusinessVerification>,

        private readonly dataSource: DataSource,
    ) {}

    // ==========================================
    // SUBMIT VERIFICATION REQUEST
    // ==========================================

    async createVerification(
        businessId: string,
        userId: string,
        file: Express.Multer.File,
        dto: CreateVerificationDto,
    ) {

        if (!file?.buffer?.length) {
            throw new BadRequestException( 'Verification document is required', );
        }

        if (file.buffer.length > 10 * 1024 * 1024) {
            throw new PayloadTooLargeException( 'File size cannot exceed 10 MB', );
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

        if (
            !fileType ||
            !allowedTypes.includes(fileType.mime)
        ) {
            throw new UnsupportedMediaTypeException(
                'Unsupported document format',
            );
        }

        const storageKey =
            `${randomUUID()}.${fileType.ext}`;

        const filePath = resolve(
            this.uploadDirectory,
            storageKey,
        );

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

                    const user = await manager
                        .getRepository(User)
                        .findOne({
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

                    if (!user.isEmailVerified) {
                        throw new ForbiddenException(
                            'Please verify your email first',
                        );
                    }

                    const business =
                        await this.getLockedBusiness(
                            manager,
                            businessId,
                        );

                    this.validateBusinessClaim(
                        business,
                        userId,
                    );

                    const repository =
                        manager.getRepository(
                            BusinessVerification,
                        );

                    const existingRequest =
                        await repository.findOne({
                            where: {
                                business: {
                                    id: businessId,
                                },
                                requestedBy: {
                                    id: userId,
                                },
                                status:
                                    VerificationStatus.PENDING,
                            },
                        });

                    if (existingRequest) {
                        throw new ConflictException(
                            'You already have a pending verification request',
                        );
                    }

                    const verification =
                        repository.create({
                            business,
                            requestedBy: user,
                            documentUrl: storageKey,
                            description:
                                dto.description?.trim() || null,
                            status:
                                VerificationStatus.PENDING,
                        });

                    const savedVerification =
                        await repository.save(
                            verification,
                        );

                    return {
                        message:
                            'Verification request submitted successfully',

                        verification:
                            this.getSafeVerification(
                                savedVerification,
                            ),
                    };
                },
            );

        } catch (error) {

            await unlink(filePath).catch(() => {
                this.logger.error(
                    'Verification document cleanup failed',
                );
            });

            throw error;
        }
    }

    // ==========================================
    // GET MY VERIFICATION REQUESTS
    // ==========================================

    async getMyVerifications(
        userId: string,
        paginationDto: PaginationDto,
    ) {

        await this.getActiveUser(userId);

        const {
            page = 1,
            limit = 10,
        } = paginationDto;

        const [verifications, total] =
            await this.verificationRepository.findAndCount({
                where: {
                    requestedBy: {
                        id: userId,
                    },
                },

                relations: {
                    business: true,
                    requestedBy: true,
                },

                order: {
                    createdAt: 'DESC',
                    id: 'DESC',
                },

                skip: (page - 1) * limit,
                take: limit,
            });

        return {
            data: verifications.map(verification =>
                this.getSafeVerification(verification),
            ),

            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ==========================================
    // GET VERIFICATION DETAILS
    // ==========================================

    async getVerificationById(
        verificationId: string,
        userId: string,
    ) {

        const verification =
            await this.findVerification(verificationId);

        await this.validateAccess(
            verification,
            userId,
        );

        return this.getSafeVerification(verification);
    }

    // ==========================================
    // DOWNLOAD VERIFICATION DOCUMENT
    // ==========================================

    async downloadDocument(
        verificationId: string,
        userId: string,
    ) {

        const verification =
            await this.verificationRepository
                .createQueryBuilder('verification')
                .addSelect('verification.documentUrl')
                .innerJoinAndSelect(
                    'verification.requestedBy',
                    'applicant',
                )
                .innerJoinAndSelect(
                    'verification.business',
                    'business',
                )
                .leftJoinAndSelect(
                    'business.owner',
                    'owner',
                )
                .where('verification.id = :id', {
                    id: verificationId,
                })
                .getOne();

        if (!verification) {
            throw new NotFoundException(
                'Verification request not found',
            );
        }

        await this.validateAccess(
            verification,
            userId,
        );

        const storageKey = verification.documentUrl;

        if (
            !/^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/i
                .test(storageKey)
        ) {
            throw new BadRequestException(
                'Invalid document storage key',
            );
        }

        const filePath = resolve(
            this.uploadDirectory,
            storageKey,
        );

        const fileHandle = await open(
            filePath,
            'r',
        ).catch((error: NodeJS.ErrnoException) => {

            if (error.code === 'ENOENT') {
                throw new NotFoundException(
                    'Verification document not found',
                );
            }

            throw error;
        });

        try {

            const stats = await fileHandle.stat();

            if (!stats.isFile()) {
                throw new NotFoundException(
                    'Verification document not found',
                );
            }

            return {
                stream: fileHandle.createReadStream({
                    autoClose: true,
                }),

                fileSize: stats.size,
                fileName: `verification-${storageKey}`,
            };

        } catch (error) {

            await fileHandle.close();

            throw error;
        }
    }

    // ==========================================
    // GET PENDING VERIFICATIONS FOR MODERATION
    // ==========================================

    async getPendingVerifications(
        moderatorId: string,
        paginationDto: PaginationDto,
    ) {

        const moderator =
            await this.getActiveUser(moderatorId);

        this.validateModeratorRole(moderator);

        const {
            page = 1,
            limit = 10,
        } = paginationDto;

        const query =
            this.verificationRepository
                .createQueryBuilder('verification')
                .innerJoinAndSelect(
                    'verification.business',
                    'business',
                )
                .innerJoinAndSelect(
                    'verification.requestedBy',
                    'applicant',
                )
                .leftJoinAndSelect(
                    'business.owner',
                    'owner',
                )
                .where(
                    'verification.status = :status',
                    {
                        status: VerificationStatus.PENDING,
                    },
                )
                .andWhere(
                    'applicant.id != :moderatorId',
                    { moderatorId },
                )
                .andWhere(
                    '(owner.id IS NULL OR owner.id != :moderatorId)',
                    { moderatorId },
                )
                .orderBy(
                    'verification.createdAt',
                    'ASC',
                )
                .addOrderBy(
                    'verification.id',
                    'ASC',
                )
                .skip((page - 1) * limit)
                .take(limit);

        const [verifications, total] =
            await query.getManyAndCount();

        return {
            data: verifications.map(verification =>
                this.getSafeVerification(verification),
            ),

            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ==========================================
    // APPROVE VERIFICATION
    // ==========================================

    async approveVerification(
        verificationId: string,
        moderatorId: string,
        dto: ReviewVerificationDto,
    ) {

        return this.reviewVerification(
            verificationId,
            moderatorId,
            VerificationStatus.APPROVED,
            dto.reviewNote,
        );
    }

    // ==========================================
    // REJECT VERIFICATION
    // ==========================================

    async rejectVerification(
        verificationId: string,
        moderatorId: string,
        dto: ReviewVerificationDto,
    ) {

        return this.reviewVerification(
            verificationId,
            moderatorId,
            VerificationStatus.REJECTED,
            dto.reviewNote,
        );
    }

    // ==========================================
    // REVIEW VERIFICATION
    // ==========================================

    private async reviewVerification(
        verificationId: string,
        moderatorId: string,
        decision: VerificationStatus.APPROVED |
            VerificationStatus.REJECTED,
        reviewNote: string,
    ) {

        const existingVerification =
            await this.findVerification(
                verificationId,
            );

        const applicantId =
            existingVerification.requestedBy.id;

        const businessId =
            existingVerification.business.id;

        if (applicantId === moderatorId) {
            throw new ForbiddenException(
                'You cannot review your own verification request',
            );
        }

        return this.dataSource.transaction(
            async (manager) => {

                const userRepository =
                    manager.getRepository(User);

                // Lock both users in a consistent order.

                const users = await userRepository
                    .createQueryBuilder('user')
                    .where('user.id IN (:...ids)', {
                        ids: [applicantId, moderatorId],
                    })
                    .orderBy('user.id', 'ASC')
                    .setLock('pessimistic_write')
                    .getMany();

                const moderator = users.find(
                    user => user.id === moderatorId,
                );

                const applicant = users.find(
                    user => user.id === applicantId,
                );

                if (!moderator || !moderator.isActive) {
                    throw new UnauthorizedException(
                        'Account is unavailable',
                    );
                }

                this.validateModeratorRole(moderator);

                const business =
                    await this.getLockedBusiness(
                        manager,
                        businessId,
                    );

                if (
                    business.owner?.id === moderatorId
                ) {
                    throw new ForbiddenException(
                        'You cannot review claims against your own business',
                    );
                }

                const repository =
                    manager.getRepository(
                        BusinessVerification,
                    );

                const verification = await repository
                    .createQueryBuilder('verification')
                    .innerJoinAndSelect(
                        'verification.business',
                        'business',
                    )
                    .innerJoinAndSelect(
                        'verification.requestedBy',
                        'applicant',
                    )
                    .where('verification.id = :id', {
                        id: verificationId,
                    })
                    .setLock(
                        'pessimistic_write',
                        undefined,
                        ['verification'],
                    )
                    .getOne();

                if (!verification) {
                    throw new NotFoundException(
                        'Verification request not found',
                    );
                }

                if (
                    verification.status !==
                        VerificationStatus.PENDING
                ) {
                    throw new ConflictException(
                        'Verification request has already been reviewed',
                    );
                }

                if (
                    verification.business.id !== businessId ||
                    verification.requestedBy.id !== applicantId
                ) {
                    throw new ConflictException(
                        'Verification request has changed',
                    );
                }

                const now = new Date();

                if (
                    decision ===
                        VerificationStatus.APPROVED
                ) {

                    if (
                        !applicant ||
                        !applicant.isActive ||
                        !applicant.isEmailVerified
                    ) {
                        throw new ConflictException(
                            'Applicant account is unavailable or unverified',
                        );
                    }

                    this.validateBusinessClaim(
                        business,
                        applicantId,
                    );

                    // Assign verified business ownership.

                    business.owner = applicant;
                    business.isVerified = true;

                    await manager
                        .getRepository(Business)
                        .save(business);

                    // Promote normal users only.
                    // Do not overwrite privileged roles.

                    if (
                        applicant.role === UserRole.USER
                    ) {
                        applicant.role =
                            UserRole.BUSINESS_OWNER;

                        await userRepository.update(
                            applicant.id,
                            {
                                role:
                                    UserRole.BUSINESS_OWNER,
                            },
                        );
                    }

                    // Reject other pending claims
                    // for the same business.

                    await repository
                        .createQueryBuilder()
                        .update(BusinessVerification)
                        .set({
                            status: VerificationStatus.REJECTED,

                            reviewNote: 'Another ownership request has been approved',

                            reviewedBy: moderator,
                            reviewedAt: now,
                        })
                        .where(
                            '"businessId" = :businessId',
                            { businessId },
                        )
                        .andWhere(
                            'status = :status',
                            {
                                status:
                                    VerificationStatus.PENDING,
                            },
                        )
                        .andWhere(
                            'id != :verificationId',
                            { verificationId },
                        )
                        .execute();
                }

                verification.status = decision;
                verification.reviewNote = reviewNote;
                verification.reviewedAt = now;
                verification.reviewedBy = moderator;

                verification.business = business;

                await repository.save(verification);

                return {
                    message:
                        decision === VerificationStatus.APPROVED
                            ? 'Verification approved successfully'
                            : 'Verification rejected successfully',

                    verification:
                        this.getSafeVerification(
                            verification,
                        ),
                };
            },
        );
    }

    // ==========================================
    // FIND VERIFICATION
    // ==========================================

    private async findVerification(id: string) {

        const verification =
            await this.verificationRepository.findOne({
                where: { id },

                relations: {
                    requestedBy: true,
                    business: {
                        owner: true,
                    },
                },
            });

        if (!verification) {
            throw new NotFoundException(
                'Verification request not found',
            );
        }

        return verification;
    }

    // ==========================================
    // GET LOCKED BUSINESS
    // ==========================================

    private async getLockedBusiness(
        manager: EntityManager,
        businessId: string,
    ) {

        const business = await manager
            .getRepository(Business)
            .createQueryBuilder('business')
            .leftJoinAndSelect(
                'business.owner',
                'owner',
            )
            .where('business.id = :businessId', {
                businessId,
            })
            .setLock(
                'pessimistic_write',
                undefined,
                ['business'],
            )
            .getOne();

        if (!business) {
            throw new NotFoundException(
                'Business not found',
            );
        }

        return business;
    }

    // ==========================================
    // VALIDATE BUSINESS CLAIM
    // ==========================================

    private validateBusinessClaim(
        business: Business,
        userId: string,
    ) {

        const isAvailable =
            business.status === BusinessStatus.APPROVED ||
            business.status === BusinessStatus.PENDING;

        if (!isAvailable) {
            throw new ConflictException(
                'Business is unavailable for verification',
            );
        }

        if (business.isVerified) {
            throw new ConflictException(
                'Business ownership is already verified',
            );
        }

        if (
            business.owner &&
            business.owner.id !== userId
        ) {
            throw new ConflictException(
                'Business already has an assigned owner',
            );
        }
    }

    // ==========================================
    // VALIDATE PRIVATE ACCESS
    // ==========================================

    private async validateAccess(
        verification: BusinessVerification,
        userId: string,
    ) {

        const user = await this.getActiveUser(userId);

        if (
            verification.requestedBy.id === user.id
        ) {
            return;
        }

        if (
            verification.business.owner?.id === user.id
        ) {
            throw new NotFoundException(
                'Verification request not found',
            );
        }

        if (
            user.role === UserRole.ADMIN ||
            user.role === UserRole.MODERATOR
        ) {
            return;
        }

        throw new NotFoundException(
            'Verification request not found',
        );
    }

    // ==========================================
    // VALIDATE MODERATOR ROLE
    // ==========================================

    private validateModeratorRole(user: User) {

        if (
            user.role !== UserRole.ADMIN &&
            user.role !== UserRole.MODERATOR
        ) {
            throw new ForbiddenException(
                'Moderator permission required',
            );
        }
    }

    // ==========================================
    // GET ACTIVE USER
    // ==========================================

    private async getActiveUser(userId: string) {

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

        return user;
    }

    // ==========================================
    // SAFE VERIFICATION RESPONSE
    // ==========================================

    private getSafeVerification(
        verification: BusinessVerification,
    ) {

        return {
            id: verification.id,

            description: verification.description,
            status: verification.status,
            reviewNote: verification.reviewNote,
            reviewedAt: verification.reviewedAt,
            reviewedById: verification.reviewedBy,

            business: {
                id: verification.business.id,
                name: verification.business.name,
                isVerified:
                    verification.business.isVerified,
            },

            requestedById:
                verification.requestedBy.id,

            createdAt: verification.createdAt,
        };
    }
}