import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Business } from './entities/business.entity';
import { Brackets, EntityManager, QueryFailedError, Repository } from 'typeorm';
import { Report } from '../reports/entities/report.entity';
import { CategoriesService } from '../categories/categories.service';
import { DataSource } from 'typeorm';
import { CreateBusinessDto } from './dtos/create-business.dto';
import { User } from '../users/entities/user.entity';
import { BusinessCategory } from '../categories/entities/business-category.entity';
import { BusinessStatus } from '../common/enums/business-status.enum';
import { FilterBusinessDto } from './dtos/filter-business.dto';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { UserRole } from '../common/enums/user-role.enum';
import { ReportVisibility } from '../common/enums/report-visibility.enum';
import { ReportStatus } from '../common/enums/report-status.enum';
import { ReportType } from '../common/enums/report-type.enum';
import { UpdateBusinessDto } from './dtos/update-business.dto';
import { FilterBusinessReportsDto } from './dtos/filter-business-reports.dto';

@Injectable()
export class BusinessesService {

    constructor(
        @InjectRepository(Business)
        private readonly businessRepository:
            Repository<Business>,

        @InjectRepository(Report)
        private readonly reportRepository:
            Repository<Report>,

        private readonly categoriesService:
            CategoriesService,

        private readonly dataSource: DataSource,
    ) {}


    // CREATE BUSINESS
    async createBusiness( userId: string, createBusinessDto: CreateBusinessDto,
    ) {
        const {
            name,
            description,
            categoryId,
            email,
            phoneNumber,
            websiteUrl,
            facebookUrl,
            address,
        } = createBusinessDto;

        const normalizedWebsiteUrl = websiteUrl ? this.normalizeUrl(websiteUrl) : null;

        const normalizedFacebookUrl = facebookUrl ? this.normalizeFacebookUrl(facebookUrl) : null;

        await this.categoriesService.getBusinessCategoryById(categoryId);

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
                        throw new UnauthorizedException( 'Account is unavailable', );
                    }

                    if (!user.isEmailVerified) {
                        throw new ForbiddenException( 'Please verify your email first', );
                    }

                    const category = await this.getActiveCategory(
                            manager,
                            categoryId,
                        );

                    const repository = manager.getRepository(Business);

                    await this.checkDuplicateBusiness(
                        repository,
                        normalizedWebsiteUrl,
                        normalizedFacebookUrl,
                    );

                    const business = repository.create({
                        name: name.trim(),
                        description: description ?? null,
                        category,
                        email: email?.trim().toLowerCase() ?? null,
                        phoneNumber: phoneNumber ?? null,
                        websiteUrl: normalizedWebsiteUrl,
                        facebookUrl: normalizedFacebookUrl,
                        address: address ?? null,

                        submittedBy: user,
                        owner: null,

                        isVerified: false,
                        status: BusinessStatus.PENDING,
                    });

                    const savedBusiness = await repository.save(business);

                    return {
                        message: 'Business submitted successfully. Waiting for review',

                        business: this.getSafeBusiness(savedBusiness),
                    };
                },
            );

        } catch (error) {
            this.handleDatabaseError(error);
        }
    }


     // GET ALL PUBLIC BUSINESSES
    async getBusinesses( filterDto: FilterBusinessDto, ) {
        const {
            page = 1,
            limit = 10,
            search,
            categoryId,
            isVerified,
            sortBy = 'createdAt',
            sortOrder = 'DESC',
        } = filterDto;

        const query = this.businessRepository
            .createQueryBuilder('business')
            .leftJoinAndSelect(
                'business.category',
                'category',
            )
            .where('business.status = :status', {
                status: BusinessStatus.APPROVED,
            });

        if (search?.trim()) {

            const searchValue = `%${search.trim()}%`;
            query.andWhere(
                new Brackets((qb) => {

                    qb.where(
                        'business.name ILIKE :search',
                        { search: searchValue },
                    )
                    .orWhere(
                        'business.websiteUrl ILIKE :search',
                        { search: searchValue },
                    )
                    .orWhere(
                        'business.facebookUrl ILIKE :search',
                        { search: searchValue },
                    );
                }),
            );
        }

        if (categoryId) {

            query.andWhere(
                'category.id = :categoryId',
                { categoryId },
            );
        }

        if (isVerified !== undefined) {

            query.andWhere(
                'business.isVerified = :isVerified',
                { isVerified },
            );
        }

        const sortColumn =
            sortBy === 'name'
                ? 'business.name'
                : 'business.createdAt';

        const direction =
            sortOrder === 'ASC' ? 'ASC' : 'DESC';

        query
            .orderBy(sortColumn, direction)
            .addOrderBy('business.id', 'DESC')
            .skip((page - 1) * limit)
            .take(limit);

        const [businesses, total] = await query.getManyAndCount();

        return {
            data: businesses.map((business) =>
                this.getSafeBusiness(business),
            ),

            meta: this.getPaginationMeta(
                page,
                limit,
                total,
            ),
        };
    }


    // GET PUBLIC BUSINESS DETAILS
    async getBusinessById(id: string) {

        const business = await this.findApprovedBusinessById(id);

        return this.getSafeBusiness(business);
    }


    // UPDATE BUSINESS
    // method-এর মূল উদ্দেশ্য শুধু Business-এর information update করা নয়। এটি নিশ্চিত করছে যে সঠিক User, সঠিক permission নিয়ে, Business-এর valid information update করছে এবং update করার ফলে কোনো security বা data consistency issue তৈরি হচ্ছে না।
    async updateBusiness( businessId: string, currentUser: AuthenticatedUser, updateBusinessDto: UpdateBusinessDto, ) {

        const {
            name,
            description,
            categoryId,
            email,
            phoneNumber,
            websiteUrl,
            facebookUrl,
            address,
        } = updateBusinessDto;

        if ( Object.values(updateBusinessDto)
                .every((value) => value === undefined) 
            ) {
            throw new BadRequestException( 'No business information provided', );
        }

        try {
            return await this.dataSource.transaction(
                async (manager) => {
                    const user = await manager
                        .getRepository(User)
                        .findOne({
                            where: { id: currentUser.id, },
                            lock: { mode: 'pessimistic_write', },
                        });

                    if (!user || !user.isActive) {
                        throw new UnauthorizedException( 'Account is unavailable', );
                    }

                    const repository = manager.getRepository(Business);

                    const business = await repository
                        .createQueryBuilder('business')
                        .leftJoinAndSelect(
                            'business.owner',
                            'owner',
                        )
                        .leftJoinAndSelect(
                            'business.category',
                            'category',
                        )
                        .where('business.id = :id', {
                            id: businessId,
                        })
                        .setLock(
                            'pessimistic_write',
                            undefined,
                            ['business'],
                        )
                        .getOne();

                    if (!business) {
                        throw new NotFoundException( 'Business not found', );
                    }

                    const isAdmin = user.role === UserRole.ADMIN;

                    const isOwner =
                        business.isVerified &&
                        business.owner?.id === user.id;

                    if (!isAdmin && !isOwner) {
                        throw new ForbiddenException( 'You cannot update this business', );
                    }

                    if (
                        !isAdmin &&
                        business.status ===
                            BusinessStatus.SUSPENDED
                    ) {
                        throw new ForbiddenException( 'Suspended businesses cannot be updated', );
                    }

                    const newWebsiteUrl =
                        websiteUrl === undefined
                            ? business.websiteUrl
                            : websiteUrl
                                ? this.normalizeUrl(websiteUrl)
                                : null;

                    const newFacebookUrl =
                        facebookUrl === undefined
                            ? business.facebookUrl
                            : facebookUrl
                                ? this.normalizeFacebookUrl(
                                    facebookUrl,
                                )
                                : null;

                    await this.checkDuplicateBusiness(
                        repository,
                        newWebsiteUrl,
                        newFacebookUrl,
                        businessId,
                    );

                    if (categoryId !== undefined) {

                        business.category =
                            await this.getActiveCategory(
                                manager,
                                categoryId,
                            );
                    }

                    const identityChanged =
                        (
                            name !== undefined &&
                            name.trim() !== business.name
                        ) ||
                        newWebsiteUrl !== business.websiteUrl ||
                        newFacebookUrl !== business.facebookUrl;

                    if (name !== undefined) {
                        business.name = name.trim();
                    }

                    if (description !== undefined) {
                        business.description = description;
                    }

                    if (email !== undefined) {
                        business.email = email?.trim().toLowerCase() ?? null;
                    }

                    if (phoneNumber !== undefined) {
                        business.phoneNumber = phoneNumber;
                    }

                    if (address !== undefined) {
                        business.address = address;
                    }

                    business.websiteUrl = newWebsiteUrl;
                    business.facebookUrl = newFacebookUrl;

                    // Updated public information requires
                    // moderation before being published again.

                    if ( business.status !== BusinessStatus.SUSPENDED ) {
                        business.status = BusinessStatus.PENDING;
                    }

                    // Changing a business identity requires
                    // ownership verification again.

                    if (identityChanged) {
                        business.isVerified = false;
                    }

                    const updatedBusiness = await repository.save(business);

                    return {
                        message: 'Business updated successfully. Review required',

                        business: this.getSafeBusiness(updatedBusiness),
                    };
                },
            );

        } catch (error) {

            this.handleDatabaseError(error);
        }
    }


    // GET PUBLIC BUSINESS REPORTS
    // method-এর মূল উদ্দেশ্য হলো একটি নির্দিষ্ট Business-এর বিরুদ্ধে publish করা public reports retrieve করা, যেখানে User filtering, searching, sorting এবং pagination করতে পারবে।
    async getBusinessReports( businessId: string, filterDto: FilterBusinessReportsDto, ) {

        await this.findApprovedBusinessById(businessId);
        const {
            page = 1,
            limit = 10,
            reportType,
            status,
            categoryId,
            search,
        } = filterDto;

        const query =
            this.getPublicReportsQuery(businessId)
                .leftJoinAndSelect(
                    'report.category',
                    'category',
                );

        if (reportType) {

            query.andWhere(
                'report.reportType = :reportType',
                { reportType },
            );
        }

        if (status) {

            query.andWhere(
                'report.status = :reportStatus',
                { reportStatus: status },
            );
        }
        if (categoryId) {

            query.andWhere(
                'category.id = :categoryId',
                { categoryId },
            );
        }

        if (search?.trim()) {

            query.andWhere(
                new Brackets((qb) => {

                    qb.where(
                        'report.publicTitle ILIKE :search',
                        {
                            search: `%${search.trim()}%`,
                        },
                    )
                    .orWhere(
                        'report.publicDescription ILIKE :search',
                        {
                            search: `%${search.trim()}%`,
                        },
                    );
                }),
            );
        }

        query
            .orderBy('report.publishedAt', 'DESC')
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

            category: report.category
                ? {
                    id: report.category.id,
                    name: report.category.name,
                }
                : null,

            publishedAt: report.publishedAt,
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


    // GET PUBLIC BUSINESS STATISTICS
    async getBusinessStatistics( businessId: string, ) {

        await this.findApprovedBusinessById( businessId, );
        return this.calculateBusinessStatistics( businessId, );
    }


    // GET BUSINESS OWNER DASHBOARD
    async getBusinessDashboard( businessId: string, currentUser: AuthenticatedUser,  ) {

        const business = await this.findById( businessId, );

        this.validateBusinessAccess(  business, currentUser, );

        const statistics = await this.calculateBusinessStatistics(
                businessId,
                false,
            );

        return {
            business: {
                ...this.getSafeBusiness(business),
                email: business.email,
                phoneNumber: business.phoneNumber,
                address: business.address,
            },

            statistics,
        };
    }


    // INTERNAL BUSINESS LOOKUP
    async findById(id: string): Promise<Business> {

        const business =
            await this.businessRepository.findOne({
                where: { id },
                relations: {
                    category: true,
                    owner: true,
                    submittedBy: true,
                },
            });

        if (!business) {
            throw new NotFoundException( 'Business not found', );
        }

        return business;
    }


    // FIND BUSINESS FOR REPORT SUBMISSION
    // method-এর উদ্দেশ্য হলো একটি নির্দিষ্ট Business-এর বিরুদ্ধে একজন User Report submit করতে পারবে কি না, সেটি নিশ্চিত করা।
    async findBusinessForReport( businessId: string, userId: string, ): Promise<Business> {

        const business = await this.findById( businessId, );

        const isApproved =
            business.status === BusinessStatus.APPROVED;

        const isPendingSubmission =
            business.status === BusinessStatus.PENDING &&
            business.submittedBy?.id === userId;

        if (!isApproved && !isPendingSubmission) {
            throw new NotFoundException( 'Business is unavailable for report submission',);
        }
        return business;
    }




    // FIND APPROVED BUSINESS
    async findApprovedBusinessById( id: string, ): Promise<Business> {

        const business = await this.businessRepository.findOne({
                where: {
                    id,
                    status: BusinessStatus.APPROVED,
                },
                relations: {
                    category: true,
                },
            });

        if (!business) {
            throw new NotFoundException( 'Business not found', );
        }

        return business;
    }


    // VALIDATE BUSINESS OWNERSHIP
    private validateBusinessAccess( business: Business, currentUser: AuthenticatedUser, ) {

        if (currentUser.role === UserRole.ADMIN) {
            return;
        }

        if (
            !business.isVerified ||
            business.owner?.id !== currentUser.id
        ) {
            throw new ForbiddenException( 'You do not have access to this business', );
        }
    }


    // CHECK DUPLICATE BUSINESS
    private async checkDuplicateBusiness(
        repository: Repository<Business>,
        websiteUrl: string | null,
        facebookUrl: string | null,
        excludeBusinessId?: string,
    ) {

        if (!websiteUrl && !facebookUrl) { return; }

        const query = repository
            .createQueryBuilder('business')
            .where(
                new Brackets((qb) => {

                    if (websiteUrl) {
                        qb.where( 'business.websiteUrl = :websiteUrl', { websiteUrl }, );
                    }
                    if (facebookUrl) {
                        if (websiteUrl) {
                            qb.orWhere( 'business.facebookUrl = :facebookUrl', { facebookUrl }, );
                        } else {
                            qb.where( 'business.facebookUrl = :facebookUrl', { facebookUrl }, );
                        }
                    }
                }),
            );

        if (excludeBusinessId) {
            query.andWhere( 'business.id != :excludeBusinessId', { excludeBusinessId }, );
        }

        const existingBusiness = await query.getOne();

        if (existingBusiness) {
            throw new ConflictException( 'A business with this website or Facebook URL already exists',
            );
        }
    }


    // GET ACTIVE CATEGORY WITH LOCK
    private async getActiveCategory( manager: EntityManager, categoryId: string,
    ): Promise<BusinessCategory> {

        const category = await manager
            .getRepository(BusinessCategory)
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
            throw new NotFoundException( 'Active business category not found', );
        }
        return category;
    }


    // PUBLIC REPORT QUERY
    private getPublicReportsQuery( businessId: string, requireApprovedBusiness = true, ) {

        const query = this.reportRepository
            .createQueryBuilder('report')
            .innerJoin(
                'report.business',
                'business',
            )
            .where('business.id = :businessId', {
                businessId,
            })
            .andWhere(
                'report.visibility = :visibility',
                {
                    visibility: ReportVisibility.PUBLIC,
                },
            )
            .andWhere(
                'report.status IN (:...publicStatuses)',
                {
                    publicStatuses: [
                        ReportStatus.PUBLISHED,
                        ReportStatus.RESOLVED,
                        ReportStatus.DISPUTED,
                    ],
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

        if (requireApprovedBusiness) {

            query.andWhere(
                'business.status = :businessStatus',
                {
                    businessStatus:
                        BusinessStatus.APPROVED,
                },
            );
        }

        return query;
    }


    // CALCULATE BUSINESS STATISTICS
    private async calculateBusinessStatistics( businessId: string, requireApprovedBusiness = true, ) {

        const statistics = await this.getPublicReportsQuery(
                businessId,
                requireApprovedBusiness,
            )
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

        let totalPublicReports = 0;
        let resolvedReports = 0;
        let disputedReports = 0;

        const reportTypes = Object.fromEntries(
            Object.values(ReportType).map(
                (type) => [type, 0],
            ),
        ) as Record<ReportType, number>;

        for (const item of statistics) {

            const count = Number(item.count);

            totalPublicReports += count;

            reportTypes[item.reportType] += count;

            if (
                item.status === ReportStatus.RESOLVED
            ) {
                resolvedReports += count;
            }

            if (
                item.status === ReportStatus.DISPUTED
            ) {
                disputedReports += count;
            }
        }

        const unresolvedReports = totalPublicReports - resolvedReports;

        const resolutionRate = totalPublicReports === 0 ? null : Number(
                    (
                        (resolvedReports /
                            totalPublicReports) * 100
                    ).toFixed(2),
                );

        return {
            totalPublicReports,
            resolvedReports,
            unresolvedReports,
            disputedReports,
            resolutionRate,
            reportTypes,
        };
    }


    // NORMALIZE WEBSITE URL
    private normalizeUrl(value: string): string {

        try {

            const url = new URL(value.trim());

            if ( !['http:', 'https:'].includes( url.protocol, ) ) {
                throw new Error('Invalid protocol');
            }

            if (url.username || url.password) {
                throw new Error('Invalid URL credentials');
            }

            url.hostname = url.hostname.toLowerCase();
            url.hash = '';

            // Remove common tracking parameters.
            for ( const key of Array.from(url.searchParams.keys()) ) {

                if ( key.toLowerCase().startsWith('utm_') ||
                    key.toLowerCase() === 'fbclid' ) {
                    url.searchParams.delete(key);
                }
            }
            url.searchParams.sort();

            // Apply consistent trailing slash handling.
            url.pathname = url.pathname.replace(/\/+$/, '') || '/';

            return url.toString();

        } catch {
            throw new BadRequestException( 'Invalid website URL', );
        }
    }

    // NORMALIZE FACEBOOK URL
    private normalizeFacebookUrl( value: string, ): string {

        const normalizedUrl = this.normalizeUrl(value);

        const url = new URL(normalizedUrl);

        const allowedHosts = [
            'facebook.com',
            'www.facebook.com',
            'm.facebook.com',
        ];

        if (!allowedHosts.includes(url.hostname)) {
            throw new BadRequestException(
                'Invalid Facebook URL',
            );
        }

        url.hostname = 'www.facebook.com';
        url.protocol = 'https:';
        url.port = '';

        if (url.pathname === '/') {
            throw new BadRequestException( 'A specific Facebook business page is required', );
        }

        return url.toString();
    }


    // SAFE BUSINESS RESPONSE
    private getSafeBusiness( business: Business, ) {

        return {
            id: business.id,
            name: business.name,
            description: business.description,
            websiteUrl: business.websiteUrl,
            facebookUrl: business.facebookUrl,
            logo: business.logo,
            isVerified: business.isVerified,
            status: business.status,

            category: business.category
                ? {
                    id: business.category.id,
                    name: business.category.name,
                }
                : null,

            createdAt: business.createdAt,
            updatedAt: business.updatedAt,
        };
    }


    // PAGINATION METADATA
    private getPaginationMeta( page: number, limit: number, total: number, ) {
        return {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        };
    }

    // HANDLE DATABASE ERRORS
    private handleDatabaseError( error: unknown, ): never {
        if (
            error instanceof QueryFailedError &&
            error.driverError?.code === '23505'
        ) {
            throw new ConflictException( 'A business with this identifier already exists', );
        }

        throw error;
    }
}
