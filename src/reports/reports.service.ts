import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ReportStatus } from '../common/enums/report-status.enum';
import { InjectRepository } from '@nestjs/typeorm';
import { Report } from './entities/report.entity';
import { Brackets, EntityManager, Repository } from 'typeorm';
import { ReportStatusHistory } from './entities/report-status-history.entity';
import { DataSource } from 'typeorm';
import { CreateReportDto } from './dtos/create-report.dto';
import { User } from '../users/entities/user.entity';
import { Business } from '../businesses/entities/business.entity';
import { BusinessStatus } from '../common/enums/business-status.enum';
import { ReportCategory } from '../categories/entities/report-category.entity';
import { ReportVisibility } from '../common/enums/report-visibility.enum';
import { FilterReportDto } from './dtos/filter-report.dto';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { UserRole } from '../common/enums/user-role.enum';
import { UpdateReportDto } from './dtos/update-report.dto';
import { WithdrawReportDto } from './dtos/withdraw-report.dto';
import { ResolveReportDto } from './dtos/resolve-report.dto';
import { ReportType } from '../common/enums/report-type.enum';
import { PublishReportDto } from './dtos/publish-report.dto';

@Injectable()
export class ReportsService {

    private readonly publicStatuses = [
    ReportStatus.PUBLISHED,
    ReportStatus.RESOLVED,
    ReportStatus.DISPUTED,
    ];

    constructor(
        @InjectRepository(Report)
        private readonly reportRepository:
            Repository<Report>,

        @InjectRepository(ReportStatusHistory)
        private readonly historyRepository:
            Repository<ReportStatusHistory>,

        private readonly dataSource: DataSource,
    ) {}



    // CREATE REPORT
    // ==========================================
    async createReport( userId: string, createReportDto: CreateReportDto, ) {

        const {
            title,
            description,
            reportType,
            incidentDate,
            transactionAmount,
            currency,
            paymentMethod,
            businessId,
            categoryId,
        } = createReportDto;

        this.validateIncidentDate(incidentDate);

        return this.dataSource.transaction(
            async (manager) => {

                const user = await this.getActiveUser(
                    manager,
                    userId,
                );

                if (!user.isEmailVerified) {
                    throw new ForbiddenException(
                        'Please verify your email first',
                    );
                }

                const business =
                    await this.getBusinessForReport(
                        manager,
                        businessId,
                        userId,
                    );

                const category =
                    await this.getActiveCategory(
                        manager,
                        categoryId,
                    );

                const repository = manager.getRepository(Report);

                // Prevent identical pending submissions
                // from the same user.

                const duplicate = await repository.findOne({
                    where: {
                        user: { id: userId },
                        business: { id: businessId },
                        title: title.trim(),
                        description: description.trim(),
                        incidentDate,
                        status: ReportStatus.PENDING,
                    },
                });

                if (duplicate) {
                    throw new ConflictException( 'An identical pending report already exists', );
                }

                const report = repository.create({
                    title: title.trim(),
                    description: description.trim(),
                    reportType,
                    incidentDate,

                    transactionAmount:
                        transactionAmount ?? null,

                    currency: currency ?? 'BDT',

                    paymentMethod:
                        paymentMethod ?? null,

                    status: ReportStatus.PENDING,
                    visibility: ReportVisibility.PRIVATE,

                    publicTitle: null,
                    publicDescription: null,

                    user,
                    business,
                    category,
                });

                const savedReport = await repository.save(report);

                // Create initial status history.

                await this.createStatusHistory(
                    manager,
                    savedReport,
                    null,
                    ReportStatus.PENDING,
                    user,
                    'Report submitted',
                );

                return {
                    message:
                        'Report submitted successfully',

                    report:
                        this.getReporterView(savedReport),
                };
            },
        );
    }


     // GET ALL PUBLIC REPORTS
    // ==========================================
    async getReports(filterDto: FilterReportDto) {

        const {
            page = 1,
            limit = 10,
            search,
            businessId,
            categoryId,
            reportType,
            status,
            startDate,
            endDate,
            sortBy = 'publishedAt',
            sortOrder = 'DESC',
        } = filterDto;

        if (
            startDate &&
            endDate &&
            startDate > endDate
        ) {
            throw new BadRequestException( 'startDate cannot be after endDate', );
        }

        const query = this.getPublicReportsQuery()
            .leftJoinAndSelect(
                'report.category',
                'category',
            )
            .addSelect('business');

        if (businessId) {
            query.andWhere(
                'business.id = :businessId',
                { businessId },
            );
        }

        if (categoryId) {
            query.andWhere(
                'category.id = :categoryId',
                { categoryId },
            );
        }

        if (reportType) {
            query.andWhere(
                'report.reportType = :reportType',
                { reportType },
            );
        }

        if (status) {
            query.andWhere(
                'report.status = :status',
                { status },
            );
        }

        if (startDate) {
            query.andWhere(
                'report.incidentDate >= :startDate',
                { startDate },
            );
        }

        if (endDate) {
            query.andWhere(
                'report.incidentDate <= :endDate',
                { endDate },
            );
        }

        if (search?.trim()) {
            const searchValue =
                `%${search.trim()}%`;

            query.andWhere(
                new Brackets((qb) => {

                    qb.where(
                        'report.publicTitle ILIKE :search',
                        { search: searchValue },
                    )
                    .orWhere(
                        'report.publicDescription ILIKE :search',
                        { search: searchValue },
                    )
                    .orWhere(
                        'business.name ILIKE :search',
                        { search: searchValue },
                    );
                }),
            );
        }

        const sortColumn =
            sortBy === 'incidentDate'
                ? 'report.incidentDate'
                : 'report.publishedAt';

        const direction =
            sortOrder === 'ASC'
                ? 'ASC'
                : 'DESC';

        query
            .orderBy(sortColumn, direction)
            .addOrderBy('report.id', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [reports, total] =
            await query.getManyAndCount();

        return {
            data: reports.map((report) =>
                this.getPublicReportView(report),
            ),

            meta: this.getPaginationMeta(
                page,
                limit,
                total,
            ),
        };
    }


    // GET REPORT BY ID
    // ==========================================
    async getReportById( reportId: string, currentUser?: AuthenticatedUser,
    ) {
        const report = await this.findById(reportId);

        const isReporter =
            currentUser?.id === report.user.id;

        if (isReporter) {
            return this.getReporterView(report);
        }

        if (this.isModerator(currentUser)) {
            return this.getModeratorView(report);
        }

        if (!this.isPublicReport(report)) {
            throw new NotFoundException(
                'Report not found',
            );
        }

        return this.getPublicReportView(report);
    }


    // UPDATE REPORT
    async updateReport(
        reportId: string,
        userId: string,
        updateReportDto: UpdateReportDto,
    ) {

        if (
            Object.values(updateReportDto)
                .every((value) => value === undefined)
        ) {
            throw new BadRequestException(
                'No report information provided',
            );
        }

        const {
            title,
            description,
            reportType,
            incidentDate,
            transactionAmount,
            currency,
            paymentMethod,
            categoryId,
        } = updateReportDto;

        if (incidentDate !== undefined) {
            this.validateIncidentDate(incidentDate);
        }

        // Currency is optional, but cannot be null.
        // CreateReportDto uses IsOptional().

        if (currency === null) {
            throw new BadRequestException(
                'Currency cannot be null',
            );
        }

        return this.dataSource.transaction(
            async (manager) => {

                await this.getActiveUser(
                    manager,
                    userId,
                );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateReportOwnership(
                    report,
                    userId,
                );

                if (
                    report.status !==
                        ReportStatus.PENDING
                ) {
                    throw new ConflictException(
                        'Only pending reports can be updated',
                    );
                }

                if (categoryId !== undefined) {

                    report.category =
                        await this.getActiveCategory(
                            manager,
                            categoryId,
                        );
                }

                if (title !== undefined) {
                    report.title = title.trim();
                }

                if (description !== undefined) {
                    report.description =
                        description.trim();
                }

                if (reportType !== undefined) {
                    report.reportType = reportType;
                }

                if (incidentDate !== undefined) {
                    report.incidentDate = incidentDate;
                }

                if (transactionAmount !== undefined) {
                    report.transactionAmount =
                        transactionAmount;
                }

                if (currency !== undefined) {
                    report.currency = currency;
                }

                if (paymentMethod !== undefined) {
                    report.paymentMethod =
                        paymentMethod;
                }

                const updatedReport =
                    await manager
                        .getRepository(Report)
                        .save(report);

                return {
                    message:
                        'Report updated successfully',

                    report:
                        this.getReporterView(updatedReport),
                };
            },
        );
    }


    // WITHDRAW REPORT
    // ==========================================

    async withdrawReport(
        reportId: string,
        userId: string,
        withdrawReportDto: WithdrawReportDto,
    ) {

        return this.dataSource.transaction(
            async (manager) => {

                const user = await this.getActiveUser(
                    manager,
                    userId,
                );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateReportOwnership(
                    report,
                    userId,
                );

                if (
                    report.status ===
                        ReportStatus.WITHDRAWN
                ) {
                    throw new ConflictException(
                        'Report has already been withdrawn',
                    );
                }

                if (
                    report.status ===
                        ReportStatus.DISPUTED
                ) {
                    throw new ConflictException(
                        'An active dispute must be resolved first',
                    );
                }

                if (report.withdrawalRequestedAt) {
                    throw new ConflictException(
                        'Withdrawal has already been requested',
                    );
                }

                report.withdrawalRequestedAt =
                    new Date();

                report.withdrawalReason =
                    withdrawReportDto.reason.trim();

                // Pending reports can be withdrawn
                // immediately by their reporter.

                if (
                    report.status ===
                        ReportStatus.PENDING
                ) {

                    report.visibility =
                        ReportVisibility.HIDDEN;

                    report.withdrawnAt = new Date();

                    await this.changeReportStatus(
                        manager,
                        report,
                        ReportStatus.WITHDRAWN,
                        user,
                        'Report withdrawn by reporter',
                    );

                    return {
                        message:
                            'Report withdrawn successfully',

                        reportId: report.id,
                        status: report.status,

                        withdrawalPending: false,
                    };
                }

                // Reviewed reports require moderation.

                await manager
                    .getRepository(Report)
                    .save(report);

                return {
                    message:
                        'Withdrawal request submitted for review',

                    reportId: report.id,
                    status: report.status,

                    withdrawalPending: true,

                    withdrawalRequestedAt:
                        report.withdrawalRequestedAt,
                };
            },
        );
    }


    // GET REPORT STATUS
    async getReportStatus(
        reportId: string,
        currentUser?: AuthenticatedUser,
    ) {

        const report =
            await this.findById(reportId);

        const isReporter =
            currentUser?.id === report.user.id;

        const isModerator =
            this.isModerator(currentUser);

        if (
            !isReporter &&
            !isModerator &&
            !this.isPublicReport(report)
        ) {
            throw new NotFoundException(
                'Report not found',
            );
        }

        return {
            id: report.id,
            status: report.status,
            publishedAt: report.publishedAt,
            resolvedAt: report.resolvedAt,

            ...((isReporter || isModerator) && {
                visibility: report.visibility,

                withdrawalPending:
                    !!report.withdrawalRequestedAt &&
                    !report.withdrawnAt,

                withdrawalRequestedAt:
                    report.withdrawalRequestedAt,

                withdrawnAt: report.withdrawnAt,

                updatedAt: report.updatedAt,
            }),
        };
    }


    // GET REPORT STATUS HISTORY
    async getReportHistory(
        reportId: string,
        currentUser: AuthenticatedUser,
    ) {

        const report =
            await this.findById(reportId);

        const isReporter =
            report.user.id === currentUser.id;

        const isModerator =
            this.isModerator(currentUser);

        if (!isReporter && !isModerator) {
            throw new NotFoundException(
                'Report not found',
            );
        }

        const histories =
            await this.historyRepository.find({
                where: {
                    report: { id: reportId },
                },

                relations: {
                    changedBy: true,
                },

                order: {
                    createdAt: 'ASC',
                    id: 'ASC',
                },
            });

        return histories.map((history) => ({
            id: history.id,

            previousStatus:
                history.previousStatus,

            newStatus:
                history.newStatus,

            // Internal moderation remarks are
            // not exposed to ordinary users.

            ...(isModerator && {
                remarks: history.remarks,

                changedBy:
                    history.changedBy
                        ? {
                            id: history.changedBy.id,
                            role: history.changedBy.role,
                        }
                        : null,
            }),

            createdAt: history.createdAt,
        }));
    }


    // RESOLVE REPORT
    async resolveReport(
        reportId: string,
        userId: string,
        resolveReportDto: ResolveReportDto,
    ) {

        return this.dataSource.transaction(
            async (manager) => {

                const user = await this.getActiveUser(
                    manager,
                    userId,
                );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateReportOwnership(
                    report,
                    userId,
                );

                if (
                    report.status !==
                        ReportStatus.PUBLISHED
                ) {
                    throw new ConflictException(
                        'Only published reports can be resolved',
                    );
                }

                if (report.withdrawalRequestedAt) {
                    throw new ConflictException(
                        'A withdrawal request is pending',
                    );
                }

                report.resolvedAt = new Date();

                // Visibility remains unchanged.

                await this.changeReportStatus(
                    manager,
                    report,
                    ReportStatus.RESOLVED,
                    user,

                    resolveReportDto.remarks?.trim() ||
                        'Reporter confirmed resolution',
                );

                return {
                    message:
                        'Report resolved successfully',

                    reportId: report.id,
                    status: report.status,
                    resolvedAt: report.resolvedAt,
                };
            },
        );
    }


     // GET PUBLIC REPORT STATISTICS
    async getReportStatistics() {

        const rows =
            await this.getPublicReportsQuery()
                .select('report.status', 'status')
                .addSelect(
                    'report.reportType',
                    'reportType',
                )
                .addSelect('COUNT(*)', 'count')
                .groupBy('report.status')
                .addGroupBy('report.reportType')
                .getRawMany<{
                    status: ReportStatus;
                    reportType: ReportType;
                    count: string;
                }>();

        const reportTypes = Object.fromEntries(
            Object.values(ReportType).map(
                (type) => [type, 0],
            ),
        ) as Record<ReportType, number>;

        let totalPublicReports = 0;
        let publishedReports = 0;
        let resolvedReports = 0;
        let disputedReports = 0;

        for (const row of rows) {

            const count = Number(row.count);

            totalPublicReports += count;

            reportTypes[row.reportType] += count;

            if (
                row.status === ReportStatus.PUBLISHED
            ) {
                publishedReports += count;
            }

            if (
                row.status === ReportStatus.RESOLVED
            ) {
                resolvedReports += count;
            }

            if (
                row.status === ReportStatus.DISPUTED
            ) {
                disputedReports += count;
            }
        }

        return {
            totalPublicReports,
            publishedReports,
            resolvedReports,
            disputedReports,

            unresolvedReports:
                totalPublicReports - resolvedReports,

            resolutionRate:
                totalPublicReports === 0
                    ? null
                    : Number(
                        (
                            resolvedReports /
                            totalPublicReports * 100
                        ).toFixed(2),
                    ),

            reportTypes,
        };
    }



     // INTERNAL: START REPORT REVIEW
    async startReview(
        reportId: string,
        moderatorId: string,
    ) {

        return this.dataSource.transaction(
            async (manager) => {

                const moderator =
                    await this.getActiveUser(
                        manager,
                        moderatorId,
                    );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateModeratorAccess(
                    moderator,
                    report,
                );

                if (
                    report.status !==
                        ReportStatus.PENDING
                ) {
                    throw new ConflictException(
                        'Only pending reports can enter review',
                    );
                }

                report.reviewedBy = moderator;

                await this.changeReportStatus(
                    manager,
                    report,
                    ReportStatus.UNDER_REVIEW,
                    moderator,
                    'Report review started',
                );

                return {
                    message:
                        'Report review started',

                    reportId: report.id,
                    status: report.status,
                };
            },
        );
    }


    // INTERNAL: PUBLISH REPORT
    async publishReport(
        reportId: string,
        moderatorId: string,
        publishReportDto: PublishReportDto,
    ) {

        return this.dataSource.transaction(
            async (manager) => {

                const moderator =
                    await this.getActiveUser(
                        manager,
                        moderatorId,
                    );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateModeratorAccess(
                    moderator,
                    report,
                );

                if (
                    report.status !==
                        ReportStatus.UNDER_REVIEW
                ) {
                    throw new ConflictException(
                        'Report must be under review',
                    );
                }

                if (report.withdrawalRequestedAt) {
                    throw new ConflictException(
                        'A withdrawal request is pending',
                    );
                }

                // Validate the business's current
                // status while holding a read lock.

                const business = await manager
                    .getRepository(Business)
                    .findOne({
                        where: {
                            id: report.business.id,
                        },
                        lock: {
                            mode: 'pessimistic_read',
                        },
                    });

                if (
                    !business ||
                    business.status !==
                        BusinessStatus.APPROVED
                ) {
                    throw new ConflictException(
                        'Business listing must be approved first',
                    );
                }

                if (
                    !publishReportDto.publicTitle.trim() ||
                    !publishReportDto.publicDescription.trim()
                ) {
                    throw new BadRequestException(
                        'Public report content is required',
                    );
                }

                report.publicTitle =
                    publishReportDto.publicTitle.trim();

                report.publicDescription =
                    publishReportDto.publicDescription.trim();

                report.visibility =
                    ReportVisibility.PUBLIC;

                report.reviewedBy = moderator;
                report.reviewedAt = new Date();

                report.publishedAt =
                    report.publishedAt ?? new Date();

                await this.changeReportStatus(
                    manager,
                    report,
                    ReportStatus.PUBLISHED,
                    moderator,

                    publishReportDto.remarks?.trim() ||
                        'Report approved for publication',
                );

                return {
                    message:
                        'Report published successfully',

                    reportId: report.id,
                    status: report.status,
                    visibility: report.visibility,
                    publishedAt: report.publishedAt,
                };
            },
        );
    }


    // INTERNAL: REJECT REPORT
    async rejectReport(
        reportId: string,
        moderatorId: string,
        remarks: string,
    ) {

        if (
            !remarks?.trim() ||
            remarks.trim().length > 1000
        ) {
            throw new BadRequestException(
                'A valid rejection reason is required',
            );
        }

        return this.dataSource.transaction(
            async (manager) => {

                const moderator =
                    await this.getActiveUser(
                        manager,
                        moderatorId,
                    );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateModeratorAccess(
                    moderator,
                    report,
                );

                if (
                    report.status !==
                        ReportStatus.UNDER_REVIEW
                ) {
                    throw new ConflictException(
                        'Report must be under review',
                    );
                }

                if (report.withdrawalRequestedAt) {
                    throw new ConflictException(
                        'A withdrawal request is pending',
                    );
                }

                report.visibility =
                    ReportVisibility.PRIVATE;

                report.reviewedBy = moderator;
                report.reviewedAt = new Date();

                await this.changeReportStatus(
                    manager,
                    report,
                    ReportStatus.REJECTED,
                    moderator,
                    remarks.trim(),
                );

                return {
                    message:
                        'Report rejected successfully',

                    reportId: report.id,
                    status: report.status,
                };
            },
        );
    }


    // INTERNAL: REVIEW WITHDRAWAL REQUEST
    async reviewWithdrawal(
        reportId: string,
        moderatorId: string,
        approved: boolean,
        remarks: string,
    ) {

        if (
            !remarks?.trim() ||
            remarks.trim().length > 1000
        ) {
            throw new BadRequestException(
                'A valid review reason is required',
            );
        }

        return this.dataSource.transaction(
            async (manager) => {

                const moderator =
                    await this.getActiveUser(
                        manager,
                        moderatorId,
                    );

                const report =
                    await this.getLockedReport(
                        manager,
                        reportId,
                    );

                this.validateModeratorAccess(
                    moderator,
                    report,
                );

                if (
                    !report.withdrawalRequestedAt ||
                    report.withdrawnAt
                ) {
                    throw new ConflictException(
                        'No pending withdrawal request',
                    );
                }

                if (
                    report.status ===
                        ReportStatus.DISPUTED
                ) {
                    throw new ConflictException(
                        'Resolve the active dispute first',
                    );
                }

                if (approved) {

                    report.withdrawnAt = new Date();

                    report.visibility =
                        ReportVisibility.HIDDEN;

                    await this.changeReportStatus(
                        manager,
                        report,
                        ReportStatus.WITHDRAWN,
                        moderator,
                        remarks.trim(),
                    );

                    return {
                        message:
                            'Withdrawal approved',

                        reportId: report.id,
                        status: report.status,
                    };
                }

                // Preserve the existing report status.

                report.withdrawalRequestedAt = null;
                report.withdrawalReason = null;

                await manager
                    .getRepository(Report)
                    .save(report);

                return {
                    message:
                        'Withdrawal request rejected',

                    reportId: report.id,
                    status: report.status,
                };
            },
        );
    }





    // INTERNAL: GET LOCKED REPORT
    async getLockedReport(
        manager: EntityManager,
        reportId: string,
    ): Promise<Report> {

        const report = await manager
            .getRepository(Report)
            .createQueryBuilder('report')
            .innerJoinAndSelect(
                'report.user',
                'reporter',
            )
            .innerJoinAndSelect(
                'report.business',
                'business',
            )
            .leftJoinAndSelect(
                'business.owner',
                'owner',
            )
            .innerJoinAndSelect(
                'report.category',
                'category',
            )
            .leftJoinAndSelect(
                'report.reviewedBy',
                'reviewer',
            )
            .where('report.id = :reportId', {
                reportId,
            })
            .setLock(
                'pessimistic_write',
                undefined,
                ['report'],
            )
            .getOne();

        if (!report) {
            throw new NotFoundException(
                'Report not found',
            );
        }

        return report;
    }

    // INTERNAL: FIND REPORT BY ID
    // ==========================================
    async findById( reportId: string, ): Promise<Report> {

        const report =
            await this.reportRepository.findOne({
                where: {
                    id: reportId,
                },

                relations: {
                    user: true,
                    business: {
                        owner: true,
                    },
                    category: true,
                    reviewedBy: true,
                },
            });

        if (!report) {
            throw new NotFoundException(
                'Report not found',
            );
        }

        return report;
    }


    // INTERNAL: CHANGE REPORT STATUS
    async changeReportStatus(
        manager: EntityManager,
        report: Report,
        newStatus: ReportStatus,
        changedBy: User,
        remarks: string | null = null,
    ) {

        const allowedTransitions:
            Record<ReportStatus, ReportStatus[]> = {

            [ReportStatus.PENDING]: [
                ReportStatus.UNDER_REVIEW,
                ReportStatus.WITHDRAWN,
            ],

            [ReportStatus.UNDER_REVIEW]: [
                ReportStatus.PUBLISHED,
                ReportStatus.REJECTED,
                ReportStatus.WITHDRAWN,
            ],

            [ReportStatus.PUBLISHED]: [
                ReportStatus.RESOLVED,
                ReportStatus.DISPUTED,
                ReportStatus.WITHDRAWN,
            ],

            [ReportStatus.REJECTED]: [
                ReportStatus.DISPUTED,
                ReportStatus.WITHDRAWN,
            ],

            [ReportStatus.RESOLVED]: [
                ReportStatus.DISPUTED,
                ReportStatus.WITHDRAWN,
            ],

            [ReportStatus.DISPUTED]: [
                ReportStatus.PUBLISHED,
                ReportStatus.REJECTED,
                ReportStatus.RESOLVED,
            ],

            [ReportStatus.WITHDRAWN]: [],
        };

        const previousStatus = report.status;

        if (
            !allowedTransitions[previousStatus]
                .includes(newStatus)
        ) {
            throw new ConflictException(
                `Invalid transition from ${previousStatus} to ${newStatus}`,
            );
        }

        report.status = newStatus;

        await manager
            .getRepository(Report)
            .save(report);

        await this.createStatusHistory(
            manager,
            report,
            previousStatus,
            newStatus,
            changedBy,
            remarks,
        );

        return report;
    }


    // VALIDATE REPORT OWNERSHIP
    private validateReportOwnership(
        report: Report,
        userId: string,
    ) {

        if (report.user.id !== userId) {
            throw new ForbiddenException(
                'You do not own this report',
            );
        }
    }

    
    // CHECK MODERATOR ROLE
    // ==========================================
    private isModerator( currentUser?: AuthenticatedUser,
    ): boolean {

        return !!currentUser && [
            UserRole.MODERATOR,
            UserRole.ADMIN,
        ].includes(currentUser.role);
    }


    // MODERATOR RESPONSE
    // ==========================================
    private getModeratorView(report: Report) {

        return {
            ...this.getReporterView(report),

            reporter: {
                id: report.user.id,
                firstName: report.user.firstName,
                lastName: report.user.lastName,
                isEmailVerified: report.user.isEmailVerified,
            },

            reviewer: report.reviewedBy
                ? {
                    id: report.reviewedBy.id,
                    firstName:
                        report.reviewedBy.firstName,

                    lastName:
                        report.reviewedBy.lastName,
                }
                : null,
        };
    }


    // PUBLIC REPORT RESPONSE
    // ==========================================
    private getPublicReportView(
        report: Report,
    ) {

        return {
            id: report.id,

            title: report.publicTitle,
            description: report.publicDescription,

            reportType: report.reportType,
            status: report.status,

            incidentDate: report.incidentDate,

            business: {
                id: report.business.id,
                name: report.business.name,
                isVerified:
                    report.business.isVerified,
            },

            category: {
                id: report.category.id,
                name: report.category.name,
            },

            publishedAt: report.publishedAt,
            resolvedAt: report.resolvedAt,
        };
    }


    // CHECK PUBLIC REPORT ACCESSIBILITY
    // ==========================================
    private isPublicReport( report: Report,
    ): boolean {

        return (
            report.visibility === ReportVisibility.PUBLIC &&

            this.publicStatuses.includes( report.status, ) &&

            report.business.status === BusinessStatus.APPROVED &&

            !!report.publishedAt &&

            !!report.publicTitle &&

            !!report.publicDescription
        );
    }



    // PUBLIC REPORT QUERY
    // ==========================================
    private getPublicReportsQuery() {

        return this.reportRepository
            .createQueryBuilder('report')
            .innerJoin(
                'report.business',
                'business',
            )
            .where(
                'report.visibility = :visibility',
                {
                    visibility:
                        ReportVisibility.PUBLIC,
                },
            )
            .andWhere(
                'report.status IN (:...publicStatuses)',
                {
                    publicStatuses:
                        this.publicStatuses,
                },
            )
            .andWhere(
                'business.status = :businessStatus',
                {
                    businessStatus:
                        BusinessStatus.APPROVED,
                },
            )
            .andWhere(
                'report.publishedAt IS NOT NULL',
            )
            .andWhere(
                'report.publicTitle IS NOT NULL',
            )
            .andWhere(
                'report.publicDescription IS NOT NULL',
            );
    }



    // REPORTER RESPONSE
    // ==========================================
    // method-এর মূল উদ্দেশ্য হলো যে User Report submit করেছে, তাকে তার নিজের Report-এর প্রয়োজনীয় information একটি structured এবং controlled format-এ return করা।
    private getReporterView( report: Report, ) {
        return {
            id: report.id,

            title: report.title,
            description: report.description,

            publicTitle: report.publicTitle,
            publicDescription:
                report.publicDescription,

            reportType: report.reportType,
            status: report.status,
            visibility: report.visibility,

            incidentDate: report.incidentDate,

            transactionAmount: report.transactionAmount,

            currency: report.currency,
            paymentMethod: report.paymentMethod,

            business: {
                id: report.business.id,
                name: report.business.name,
                status: report.business.status,
                isVerified: report.business.isVerified,
            },

            category: {
                id: report.category.id,
                name: report.category.name,
            },

            withdrawalRequestedAt: report.withdrawalRequestedAt,

            withdrawalReason: report.withdrawalReason,

            withdrawnAt: report.withdrawnAt,

            reviewedAt: report.reviewedAt,

            publishedAt: report.publishedAt,

            resolvedAt: report.resolvedAt,

            createdAt: report.createdAt,
            updatedAt: report.updatedAt,
        };
    }


    // CREATE STATUS HISTORY
    private async createStatusHistory(
        manager: EntityManager,
        report: Report,
        previousStatus: ReportStatus | null,
        newStatus: ReportStatus,
        changedBy: User | null,
        remarks: string | null,
    ) {

        const repository =
            manager.getRepository(
                ReportStatusHistory,
            );

        const history = repository.create({
            report,
            previousStatus,
            newStatus,
            changedBy,
            remarks,
        });

        return repository.save(history);
    }


    // GET ACTIVE REPORT CATEGORY
    // ==========================================
    private async getActiveCategory( manager: EntityManager, categoryId: string, ): Promise<ReportCategory> {

        const category = await manager
            .getRepository(ReportCategory)
            .findOne({
                where: {
                    id: categoryId,
                    isActive: true,
                },

                lock: {
                    mode: 'pessimistic_read',
                },
            });

        if (!category) {
            throw new NotFoundException( 'Active report category not found', );
        }

        return category;
    }


    // GET BUSINESS FOR REPORT SUBMISSION
    // ==========================================
    private async getBusinessForReport( manager: EntityManager, businessId: string, userId: string, ): Promise<Business> {

        const business = await manager
            .getRepository(Business)
            .createQueryBuilder('business')
            .leftJoinAndSelect(
                'business.submittedBy',
                'submitter',
            )
            .where('business.id = :businessId', {
                businessId,
            })
            .setLock(
                'pessimistic_read',
                undefined,
                ['business'],
            )
            .getOne();

        if (!business) {
            throw new NotFoundException(
                'Business not found',
            );
        }

        // const isApproved =
        //     business.status === BusinessStatus.APPROVED;

        // const isOwnPendingSubmission =
        //     business.status === BusinessStatus.PENDING && business.submittedBy?.id === userId;

        // if (
        //     !isApproved &&
        //     !isOwnPendingSubmission
        // ) {
        //     throw new NotFoundException(
        //         'Business is unavailable for report submission',
        //     );
        // }

        const isAvailableForReport =
            business.status === BusinessStatus.APPROVED ||
            business.status === BusinessStatus.PENDING;

        if (!isAvailableForReport) {
            throw new NotFoundException(
                'Business is unavailable for report submission',
            );
        }


        return business;
    }



    // GET ACTIVE USER WITH LOCK
    // ==========================================
    private async getActiveUser( manager: EntityManager, userId: string, ): Promise<User> {

        const user = await manager
            .getRepository(User)
            .findOne({
                where: {
                    id: userId,
                },
                lock: {
                    mode: 'pessimistic_write',
                },
            });

        if (!user || !user.isActive) {
            throw new UnauthorizedException( 'Account is unavailable', );
        }

        return user;
    }


    // VALIDATE MODERATOR ACCESS
    // ==========================================
    private validateModeratorAccess(
        moderator: User,
        report: Report,
    ) {

        if (
            ![UserRole.MODERATOR, UserRole.ADMIN]
                .includes(moderator.role)
        ) {
            throw new ForbiddenException(
                'Moderator permission required',
            );
        }

        if (
            report.user.id === moderator.id ||
            report.business.owner?.id === moderator.id
        ) {
            throw new ForbiddenException(
                'You cannot moderate your own case',
            );
        }

        if (
            report.reviewedBy &&
            report.reviewedBy.id !== moderator.id &&
            moderator.role !== UserRole.ADMIN
        ) {
            throw new ConflictException(
                'This report is assigned to another reviewer',
            );
        }
    }


    // VALIDATE INCIDENT DATE
    // ==========================================
    //method-এর মূল উদ্দেশ্য হলো User যেন ভবিষ্যতের কোনো তারিখকে ঘটনার তারিখ (Incident Date) হিসেবে submit করতে না পারে।
    private validateIncidentDate( incidentDate: string, ) {

        // DhoraKhaisi operates initially in Bangladesh.

        const today = new Intl.DateTimeFormat(
            'en-CA',
            {
                timeZone: 'Asia/Dhaka',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            },
        ).formatToParts(new Date());

        const getPart = (type: string) =>
            today.find(
                (part) => part.type === type,
            )?.value;

        const currentDate =
            `${getPart('year')}-${getPart('month')}-${getPart('day')}`;

        if (incidentDate > currentDate) {
            throw new BadRequestException(
                'Incident date cannot be in the future',
            );
        }
    }


    // PAGINATION METADATA
    // ==========================================
    private getPaginationMeta(
        page: number,
        limit: number,
        total: number,
    ) {

        return {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        };
    }

}
