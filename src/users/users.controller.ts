import { Body, Controller, Get, NotFoundException, Patch, Query, Req, Res, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr.js';
import { RolesGuard } from '../common/gaurds/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import type { Request } from 'express';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';
import { DeactivateAccountDto } from './dtos/deactivate-account.dto.js';
import { ConfigService } from '@nestjs/config';
import { UpdateUserDto } from './dtos/update-profile.dto.js';
import { FilterUserReportsDto } from './dtos/filter-user-reports.dto.js';
import { PaginationDto } from '../common/dtos/pagination.dto.js';
import { FilterUserDisputesDto } from './dtos/filter-user-disputes.dto.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    ) {}


  // GET MY PROFILE
  @Get('me')
    async getMyProfile(
        @Req() request: Request,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.getMyProfile(
            user.id,
        );
    }

    // UPDATE MY PROFILE
    @Patch('me')
    async updateMyProfile(
        @Req() request: Request,
        @Body() updateProfileDto: UpdateUserDto,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.updateMyProfile(
            user.id,
            updateProfileDto,
        );
    }

    // DEACTIVATE MY ACCOUNT
    @Patch('me/deactivate')
    async deactivateMyAccount(
        @Req() request: Request,
        @Body() deactivateAccountDto: DeactivateAccountDto,
        @Res({ passthrough: true }) response: any,
    ) {

        const user = request.user as AuthenticatedUser;

        const result =
            await this.usersService.deactivateMyAccount(
                user.id,
                deactivateAccountDto,
            );

        const cookieOptions = {
            httpOnly: true,
            secure:
                this.configService.get<string>('NODE_ENV')
                === 'production',
            sameSite: 'strict' as const,
            path: '/',
        };

        response.clearCookie(
            'access_token',
            cookieOptions,
        );

        response.clearCookie(
            'refresh_token',
            cookieOptions,
        );

        return result;
    }

    // GET MY REPORTS
    @Get('me/reports')
    async getMyReports(
        @Req() request: Request,
        @Query() filterDto: FilterUserReportsDto,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.getMyReports(
            user.id,
            filterDto,
        );
    }

    // GET MY BUSINESSES
    @Get('me/businesses')
    async getMyBusinesses(
        @Req() request: Request,
        @Query() paginationDto: PaginationDto,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.getMyBusinesses(
            user.id,
            paginationDto,
        );
    }

    // GET MY DISPUTES
    @Get('me/disputes')
    async getMyDisputes(
        @Req() request: Request,
        @Query() filterDto: FilterUserDisputesDto,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.getMyDisputes(
            user.id,
            filterDto,
        );
    }

    // GET MY DASHBOARD
    @Get('me/dashboard')
    async getMyDashboard(
        @Req() request: Request,
    ) {

        const user = request.user as AuthenticatedUser;

        return this.usersService.getMyDashboard(
            user.id,
        );
    }

}
