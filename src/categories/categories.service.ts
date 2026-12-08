import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BusinessCategory } from './entities/business-category.entity';
import { QueryFailedError, Repository } from 'typeorm';
import { ReportCategory } from './entities/report-category.entity';
import { CreateCategoryDto } from './dtos/create-category.dto';
import { UpdateCategoryDto } from './dtos/update-category.dto';

@Injectable()
export class CategoriesService {

    constructor(
        @InjectRepository(BusinessCategory)
        private readonly businessCategoryRepository:
            Repository<BusinessCategory>,

        @InjectRepository(ReportCategory)
        private readonly reportCategoryRepository:
            Repository<ReportCategory>,
    ) {}

    // CREATE BUSINESS CATEGORY
    async createBusinessCategory( createCategoryDto: CreateCategoryDto,
    ) {

        const name = createCategoryDto.name.trim();

        const existingCategory =
            await this.businessCategoryRepository
                .createQueryBuilder('category')
                .where(
                    'LOWER(category.name) = LOWER(:name)',
                    { name },
                )
                .getOne();

        if (existingCategory) {
            throw new ConflictException(
                'Business category already exists',
            );
        }

        const category =
            this.businessCategoryRepository.create({
                name,
                description:
                    createCategoryDto.description ?? null,
                isActive: true,
            });

        try {

            return await this.businessCategoryRepository
                .save(category);

        } catch (error) {

            this.handleDatabaseError(error);
        }
    }

    // GET ALL ACTIVE BUSINESS CATEGORIES
    async getBusinessCategories() {
        return this.businessCategoryRepository.find({
            where: {
                isActive: true,
            },
            order: {
                name: 'ASC',
            },
        });
    }


    // GET ALL BUSINESS CATEGORIES FOR ADMIN
    async getAllBusinessCategories() {

        return this.businessCategoryRepository.find({
            order: {
                name: 'ASC',
            },
        });
    }


    // GET BUSINESS CATEGORY BY ID
    async getBusinessCategoryById(id: string) {

        const category =
            await this.businessCategoryRepository.findOne({
                where: {
                    id,
                    isActive: true,
                },
            });

        if (!category) {
            throw new NotFoundException(
                'Business category not found',
            );
        }

        return category;
    }

    // UPDATE BUSINESS CATEGORY
    async updateBusinessCategory( id: string, updateCategoryDto: UpdateCategoryDto,
    ) {

        const {
            name,
            description,
            isActive,
        } = updateCategoryDto;

        if (
            name === undefined &&
            description === undefined &&
            isActive === undefined
        ) {
            throw new BadRequestException(
                'No category information provided',
            );
        }

        const category =
            await this.businessCategoryRepository.findOne({
                where: { id },
            });

        if (!category) {
            throw new NotFoundException(
                'Business category not found',
            );
        }

        if (name !== undefined) {

            const existingCategory =
                await this.businessCategoryRepository
                    .createQueryBuilder('category')
                    .where(
                        'LOWER(category.name) = LOWER(:name)',
                        { name: name.trim() },
                    )
                    .andWhere('category.id != :id', {
                        id,
                    })
                    .getOne();

            if (existingCategory) {
                throw new ConflictException(
                    'Business category name already exists',
                );
            }
        }

        try {

            const result =
                await this.businessCategoryRepository.update(
                    id,
                    {
                        ...(name !== undefined && {
                            name: name.trim(),
                        }),

                        ...(description !== undefined && {
                            description,
                        }),

                        ...(isActive !== undefined && {
                            isActive,
                        }),
                    },
                );

            if (!result.affected) {
                throw new NotFoundException(
                    'Business category not found',
                );
            }

        } catch (error) {

            this.handleDatabaseError(error);
        }

        const updatedCategory =
            await this.businessCategoryRepository.findOne({
                where: { id },
            });

        return {
            message: 'Business category updated successfully',
            category: updatedCategory,
        };
    }
    

    //CREATE REPORT CATEGORY
    async createReportCategory(createCategoryDto: CreateCategoryDto,
    ) {
        const name = createCategoryDto.name.trim();

        const existingCategory =
            await this.reportCategoryRepository
                .createQueryBuilder('category')
                .where(
                    'LOWER(category.name) = LOWER(:name)',
                    { name },
                )
                .getOne();

        if (existingCategory) {
            throw new ConflictException(
                'Report category already exists',
            );
        }

        const category =
            this.reportCategoryRepository.create({
                name,
                description:
                    createCategoryDto.description ?? null,
                isActive: true,
            });

        try {

            return await this.reportCategoryRepository
                .save(category);

        } catch (error) {

            this.handleDatabaseError(error);
        }
    }

    // GET ALL ACTIVE REPORT CATEGORIES
    async getReportCategories() {

        return this.reportCategoryRepository.find({
            where: {
                isActive: true,
            },
            order: {
                name: 'ASC',
            },
        });
    }


    // GET ALL REPORT CATEGORIES FOR ADMIN
    async getAllReportCategories() {

        return this.reportCategoryRepository.find({
            order: {
                name: 'ASC',
            },
        });
    }


    // GET REPORT CATEGORY BY ID
    async getReportCategoryById(id: string) {

        const category =
            await this.reportCategoryRepository.findOne({
                where: {
                    id,
                    isActive: true,
                },
            });

        if (!category) {
            throw new NotFoundException(
                'Report category not found',
            );
        }

        return category;
    }

    // UPDATE REPORT CATEGORY
    async updateReportCategory( id: string, updateCategoryDto: UpdateCategoryDto,
    ) {

        const {
            name,
            description,
            isActive,
        } = updateCategoryDto;

        if (
            name === undefined &&
            description === undefined &&
            isActive === undefined
        ) {
            throw new BadRequestException(
                'No category information provided',
            );
        }

        const category =
            await this.reportCategoryRepository.findOne({
                where: { id },
            });

        if (!category) {
            throw new NotFoundException(
                'Report category not found',
            );
        }

        if (name !== undefined) {

            const existingCategory =
                await this.reportCategoryRepository
                    .createQueryBuilder('category')
                    .where(
                        'LOWER(category.name) = LOWER(:name)',
                        { name: name.trim() },
                    )
                    .andWhere('category.id != :id', {
                        id,
                    })
                    .getOne();

            if (existingCategory) {
                throw new ConflictException(
                    'Report category name already exists',
                );
            }
        }

        try {

            const result =
                await this.reportCategoryRepository.update(
                    id,
                    {
                        ...(name !== undefined && {
                            name: name.trim(),
                        }),

                        ...(description !== undefined && {
                            description,
                        }),

                        ...(isActive !== undefined && {
                            isActive,
                        }),
                    },
                );

            if (!result.affected) {
                throw new NotFoundException(
                    'Report category not found',
                );
            }

        } catch (error) {

            this.handleDatabaseError(error);
        }

        const updatedCategory =
            await this.reportCategoryRepository.findOne({
                where: { id },
            });

        return {
            message: 'Report category updated successfully',
            category: updatedCategory,
        };
    }


    private handleDatabaseError(error: unknown): never {

        if (
            error instanceof QueryFailedError &&
            error.driverError?.code === '23505'
        ) {
            throw new ConflictException(
                'Category name already exists',
            );
        }

        throw error;
    }
}
