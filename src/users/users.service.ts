import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { DataSource, IsNull, QueryFailedError, Repository } from 'typeorm';
import { CreateUserDto } from './dtos/create-user.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { Report } from '../reports/entities/report.entity';
import { Business } from '../businesses/entities/business.entity';
import { Dispute } from '../disputes/entities/dispute.entity';
import { UpdateUserDto } from './dtos/update-profile.dto';
import { DeactivateAccountDto } from './dtos/deactivate-account.dto';
import * as bcrypt from 'bcrypt';
import { RefreshSession } from '../auth/entities/refresh-session.entity';
import { AccountActionToken } from '../auth/entities/account-action-token.entity';
import { FilterUserReportsDto } from './dtos/filter-user-reports.dto';
import { PaginationDto } from '../common/dtos/pagination.dto';
import { FilterUserDisputesDto } from './dtos/filter-user-disputes.dto';
import { ReportStatus } from '../common/enums/report-status.enum';
import { DisputeStatus } from '../common/enums/dispute-status.enum';

@Injectable()
export class UsersService {

    constructor(
        @InjectRepository(User) 
        private readonly userRepository: Repository<User>,

        @InjectRepository(Report)
        private readonly reportRepository: Repository<Report>,

        @InjectRepository(Business)
        private readonly businessRepository: Repository<Business>,

        @InjectRepository(Dispute)
        private readonly disputeRepository: Repository<Dispute>,

        private readonly dataSource: DataSource,
    ) {}

    // FIND USER BY ID
    async findById(id: string)
    {
        return this.userRepository.findOne(
            {
                where: {id: id}
            }
        )
    }

    // FIND USER BY EMAIL
    async findByEmail(email: string) {
        return this.userRepository.findOne({
            where: {
                email: email.trim().toLowerCase(),
            },
        });
    }

    // This method is used to find a user by email and also select the password field which is normally excluded from selection for security reasons. It is useful for authentication purposes where you need to verify the user's password.
    async findByEmailWithPassword(email: string) {
        return this.userRepository
            .createQueryBuilder('user')
            .addSelect('user.password')
            .where('user.email = :email', {
                email: email.trim().toLowerCase(),
            })
            .getOne();
    }


    // CREATE USER
    async createUser(createUserDto: CreateUserDto) {

        const user = this.userRepository.create({
            ...createUserDto,
        });

        try {
            return await this.userRepository.save(user);
        } catch (error) {

            if (
                error instanceof QueryFailedError &&
                error.driverError?.code === '23505'
            ) {
                throw new ConflictException(
                    'An account with this email already exists',
                );
            }

            throw error;
        }
    }


    // GET MY PROFILE
    async getMyProfile(userId: string) {

        const user = await this.findById(userId);

        if (!user || !user.isActive) {
            throw new UnauthorizedException(
                'Account is unavailable',
            );
        }

        return this.getSafeUser(user);
    }


    // UPDATE MY PROFILE
    async updateMyProfile( userId: string, updateUserDto: UpdateUserDto,) {

        if (Object.keys(updateUserDto).length === 0) {
            throw new BadRequestException( 'No profile information provided', );
        }

        const result = await this.userRepository.update(
            {
                id: userId,
                isActive: true,
            },
            updateUserDto,
        );

        if (!result.affected) {
            throw new NotFoundException('Active user not found');
        }

        const updatedUser = await this.findById(userId);

        if (!updatedUser || !updatedUser.isActive) {
            throw new UnauthorizedException('Account is unavailable');
        }

        return {
            message: 'Profile updated successfully',
            user: this.getSafeUser(updatedUser),
        };
    }


    // DEACTIVATE MY ACCOUNT
    async deactivateMyAccount( userId: string, deactivateAccountDto: DeactivateAccountDto, ) {

        const { password } = deactivateAccountDto;

        if (Buffer.byteLength(password, 'utf8') > 72) {
            throw new BadRequestException( 'Invalid password', );
        }

        await this.dataSource.transaction(
            async (manager) => {

                const userRepository = manager.getRepository(User);

                const user = await userRepository
                    .createQueryBuilder('user')
                    .addSelect('user.password')
                    .where('user.id = :id', {
                        id: userId,
                    })
                    .setLock('pessimistic_write')
                    .getOne();

                if (!user || !user.isActive) {
                    throw new UnauthorizedException( 'Account is unavailable', );
                }

                const isPasswordMatched = await bcrypt.compare( password, user.password, );

                if (!isPasswordMatched) {
                    throw new BadRequestException( 'Incorrect password', );
                }

                if (
                    user.role === 'ADMIN' ||
                    user.role === 'MODERATOR'
                ) {
                    throw new BadRequestException(
                        'Privileged accounts require administrative review',
                    );
                }

                // jodi kono user business er owner thake thaole direct diactive korte parbe na account

                const ownedBusinesses = await manager.getRepository(Business).count({
                        where: {
                            owner: { id: userId },
                            isVerified: true,
                        },
                    });

                if (ownedBusinesses > 0) {
                    throw new ConflictException( 'Resolve your verified business ownership before deactivating your account',
                    );
                }

                const now = new Date();

                await userRepository.update(
                    userId,
                    {
                        isActive: false,
                    },
                );

                // Revoke all refresh sessions.

                await manager
                    .getRepository(RefreshSession)
                    .update(
                        {
                            userId,
                            revokedAt: IsNull(),
                        },
                        {
                            revokedAt: now,
                        },
                    );

                // Invalidate all unused account tokens.

                await manager
                    .getRepository(AccountActionToken)
                    .update(
                        {
                            userId,
                            usedAt: IsNull(),
                        },
                        {
                            usedAt: now,
                        },
                    );
            },
        );

        return {
            message: 'Account deactivated successfully',
        };
    }


    // GET MY REPORTS
    async getMyReports( userId: string, filterDto: FilterUserReportsDto, ) {

        const {
            page = 1,
            limit = 10,
            status,
            reportType,
            search,
        } = filterDto;

        const query = this.reportRepository
            .createQueryBuilder('report')
            .innerJoin('report.user', 'reporter')
            .leftJoinAndSelect('report.business', 'business')
            .leftJoinAndSelect('report.category', 'category')
            .where('reporter.id = :userId', {
                userId,
            });

        if (status) {
            query.andWhere('report.status = :status', {
                status,
            });
        }

        if (reportType) {
            query.andWhere(
                'report.reportType = :reportType',
                { reportType },
            );
        }

        if (search?.trim()) {
            query.andWhere(
                '(report.title ILIKE :search OR report.description ILIKE :search)',
                {
                    search: `%${search.trim()}%`,
                },
            );
        }

        query
            .orderBy('report.createdAt', 'DESC')
            .addOrderBy('report.id', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [reports, total] =
            await query.getManyAndCount();

        const data = reports.map((report) => ({
            id: report.id,
            title: report.title,
            description: report.description,
            reportType: report.reportType,
            status: report.status,
            incidentDate: report.incidentDate,
            transactionAmount: report.transactionAmount,
            currency: report.currency,
            paymentMethod: report.paymentMethod,

            business: report.business
                ? {
                    id: report.business.id,
                    name: report.business.name,
                    isVerified: report.business.isVerified,
                }
                : null,

            category: report.category
                ? {
                    id: report.category.id,
                    name: report.category.name,
                }
                : null,

            createdAt: report.createdAt,
            updatedAt: report.updatedAt,
        }));

        return {
            data,
            meta: this.getPaginationMeta(
                page,
                limit,
                total,
            ),
        };
    }


    // GET MY BUSINESSES
     async getMyBusinesses( userId: string, paginationDto: PaginationDto,
    ) {

        const { page = 1, limit = 10, } = paginationDto;

        const [businesses, total] =
            await this.businessRepository.findAndCount({
                where: {
                    owner: { id: userId, },
                },
                relations: { category: true, },
                order: {
                    createdAt: 'DESC',
                    id: 'DESC',
                },
                skip: (page - 1) * limit,
                take: limit,
            });

        const data = businesses.map((business) => ({
            id: business.id,
            name: business.name,
            description: business.description,
            websiteUrl: business.websiteUrl,
            facebookUrl: business.facebookUrl,
            logo: business.logo,
            isVerified: business.isVerified,

            category: business.category
                ? {
                    id: business.category.id,
                    name: business.category.name,
                }
                : null,

            createdAt: business.createdAt,
            updatedAt: business.updatedAt,
        }));

        return {
            data,
            meta: this.getPaginationMeta(
                page,
                limit,
                total,
            ),
        };
    }


    // GET MY DISPUTES
    async getMyDisputes( userId: string, filterDto: FilterUserDisputesDto, ) {

        const {
            page = 1,
            limit = 10,
            status,
        } = filterDto;

        const query = this.disputeRepository
            .createQueryBuilder('dispute')
            .innerJoin('dispute.raisedBy', 'raisedBy')
            .leftJoinAndSelect('dispute.report', 'report')
            .where('raisedBy.id = :userId', { userId, });

        if (status) {
            query.andWhere(
                'dispute.status = :status',
                { status },
            );
        }

        query
            .orderBy('dispute.createdAt', 'DESC')
            .addOrderBy('dispute.id', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [disputes, total] = await query.getManyAndCount();

        const data = disputes.map((dispute) => ({
            id: dispute.id,
            reason: dispute.reason,
            status: dispute.status,
            resolution: dispute.resolution,
            resolvedAt: dispute.resolvedAt,

            report: dispute.report
                ? {
                    id: dispute.report.id,
                    title: dispute.report.title,
                    status: dispute.report.status,
                }
                : null,

            createdAt: dispute.createdAt,
            updatedAt: dispute.updatedAt,
        }));

        return {
            data,
            meta: this.getPaginationMeta(
                page,
                limit,
                total,
            ),
        };
    }


    // GET MY DASHBOARD
    async getMyDashboard(userId: string) {

        const [
            reportStatistics,
            ownedBusinesses,
            activeDisputes,
        ] = await Promise.all([

            this.reportRepository
                .createQueryBuilder('report')
                .innerJoin('report.user', 'reporter')
                .select('report.status', 'status')
                .addSelect('COUNT(*)', 'count')
                .where('reporter.id = :userId', {
                    userId,
                })
                .groupBy('report.status')
                .getRawMany<{
                    status: ReportStatus;
                    count: string;
                }>(),

            this.businessRepository.count({
                where: {
                    owner: {
                        id: userId,
                    },
                },
            }),

            this.disputeRepository
                .createQueryBuilder('dispute')
                .innerJoin('dispute.raisedBy', 'raisedBy')
                .where('raisedBy.id = :userId', {
                    userId,
                })
                .andWhere(
                    'dispute.status IN (:...statuses)',
                    {
                        statuses: [
                            DisputeStatus.PENDING,
                            DisputeStatus.UNDER_REVIEW,
                        ],
                    },
                )
                .getCount(),
        ]);

        const reportCounts =
            new Map<ReportStatus, number>(
                reportStatistics.map((item) => [
                    item.status,
                    Number(item.count),
                ]),
            );

        const totalReports = reportStatistics.reduce(
            (total, item) => total + Number(item.count),
            0,
        );

        return {
            totalReports,

            pendingReports:
                reportCounts.get(ReportStatus.PENDING) ?? 0,

            underReviewReports:
                reportCounts.get(ReportStatus.UNDER_REVIEW) ?? 0,

            publishedReports:
                reportCounts.get(ReportStatus.PUBLISHED) ?? 0,

            resolvedReports:
                reportCounts.get(ReportStatus.RESOLVED) ?? 0,

            rejectedReports:
                reportCounts.get(ReportStatus.REJECTED) ?? 0,

            disputedReports:
                reportCounts.get(ReportStatus.DISPUTED) ?? 0,

            ownedBusinesses,
            activeDisputes,
        };
    }



    // PAGINATION METADATA
    private getPaginationMeta( page: number, limit: number, total: number,) {
        return {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        };
    }

    // SAFE USER RESPONSE
    private getSafeUser(user: User) {

        return {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phoneNumber: user.phoneNumber,
            profileImage: user.profileImage,
            role: user.role,
            isEmailVerified: user.isEmailVerified,
            isActive: user.isActive,
            createdAt: user.createdAt,
        };
    }


}
