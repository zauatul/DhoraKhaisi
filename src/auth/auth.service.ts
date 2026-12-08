import {
    Injectable,
    UnauthorizedException,
    ConflictException,
    BadRequestException,
    Logger,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';

import {
    Repository,
    DataSource,
    EntityManager,
    IsNull,
} from 'typeorm';

import * as bcrypt from 'bcrypt';

import {
    randomBytes,
    createHash,
    randomUUID,
} from 'node:crypto';

import { UsersService } from '../users/users.service.js';
import { User } from '../users/entities/user.entity.js';

import { RefreshSession } from './entities/refresh-session.entity.js';
import { AccountActionToken } from './entities/account-action-token.entity.js';



import { AuthMailService } from './auth-mail.service.js';
import { RegisterDto } from './dtos/register.dto.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { AccountTokenType } from '../common/enums/account-token-type.enum.js';
import { LoginDto } from './dtos/login.dto.js';
import { ResetPasswordDto } from './dtos/reset-password.dto.js';
import { ChangePasswordDto } from './dtos/change-password.dto.js';
import { JwtPayload } from '../common/interfaces/jwt-payload.interface.js';


@Injectable()
export class AuthService {

    private readonly logger = new Logger(
        AuthService.name,
    );

    constructor(
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
        private readonly dataSource: DataSource,
        private readonly authMailService: AuthMailService,

        @InjectRepository(RefreshSession)
        private readonly sessionRepository: Repository<RefreshSession>,

        @InjectRepository(AccountActionToken)
        private readonly actionTokenRepository: Repository<AccountActionToken>,
    ) {}


    // REGISTER
    async register(registerDto: RegisterDto){

        const email = registerDto.email.trim().toLowerCase();

        const existingUser = await this.usersService.findByEmail(email);

        if(existingUser){
            throw new ConflictException('An account with this email already exists');
        }

        const hashedPassword = await this.hashPassword(registerDto.password);

        const user = await this.usersService.createUser({
            ...registerDto,
            password: hashedPassword
        })

        await this.sendAccountToken(user, AccountTokenType.EMAIL_VERIFICATION);

        return {
            message: 'Registration successful. Please verify your email.',
            user: this.getSafeUser(user),
        };
    }


    //lOGIN
    async login(loginDto: LoginDto){
        const user =
            await this.usersService.findByEmailWithPassword(
                loginDto.email,
            );

        if (
            !user ||
            !user.isActive ||
            Buffer.byteLength(loginDto.password, 'utf8') > 72
        ) {
            throw new UnauthorizedException(
                'Invalid email or password',
            );
        }

        const isPasswordMatched = await bcrypt.compare(
            loginDto.password,
            user.password,
        );

        if (!isPasswordMatched) {
            throw new UnauthorizedException(
                'Invalid email or password',
            );
        }


        return this.dataSource.transaction(
            async (manager) => {
                const currentUser = await manager
                    .getRepository(User)
                    .createQueryBuilder('user')
                    .addSelect('user.password')
                    .where('user.id = :id', {
                        id: user.id,
                    })
                    .setLock('pessimistic_write')
                    .getOne();

                if (
                    !currentUser ||
                    !currentUser.isActive ||
                    currentUser.password !== user.password
                ) {
                    throw new UnauthorizedException(
                        'Please log in again',
                    );
                }

                const sessionRepository = manager.getRepository(RefreshSession);

                const refreshToken = this.generateRandomToken();

                const refreshExpiration = Number(
                    this.configService.getOrThrow(
                        'JWT_REFRESH_EXPIRATION',
                    ),
                );

                const session = sessionRepository.create({
                    id: randomUUID(),
                    userId: currentUser.id,
                    tokenHash: this.hashToken(refreshToken),

                    expiresAt: new Date(
                        Date.now() +
                        refreshExpiration * 1000,
                    ),

                    revokedAt: null,
                });

                await sessionRepository.save(session);

                return{
                    accessToken: await this.generateAccessToken(currentUser, session.id),
                    refreshToken,
                    refreshExpirationAt: session.expiresAt,
                    user: this.getSafeUser(currentUser),
                }


            }
        )
    }


    // method-এর মূল objective হলো User-এর Access Token expire হয়ে গেলে পুনরায় login না করিয়ে একটি নতুন Access Token এবং Refresh Token generate করা, existing login session বজায় রেখে
    async refresh(refreshToken: string | undefined){
        if (!refreshToken) {
            throw new UnauthorizedException(
                'Refresh token is missing',
            );
        }

        const tokenHash = this.hashToken(refreshToken);

        const existingSession =
            await this.sessionRepository.findOne({
                where: { tokenHash },
            });

        if (!existingSession) {
            throw new UnauthorizedException(
                'Invalid refresh token',
            );
        }

        return this.dataSource.transaction(
            async (manager) => {
                const user = await manager
                    .getRepository(User)
                    .findOne({
                        where: {
                            id: existingSession.userId,
                        },
                        lock: {
                            mode: 'pessimistic_write',
                        },
                    });

                if (!user || !user.isActive) {
                    throw new UnauthorizedException(
                        'Account is unavailable',
                    );
                }

                const sessionRepository =
                    manager.getRepository(RefreshSession);

                const session =
                    await sessionRepository.findOne({
                        where: {
                            id: existingSession.id,
                            tokenHash,
                        },
                        lock: {
                            mode: 'pessimistic_write',
                        },
                    });

                if (
                    !session ||
                    session.revokedAt ||
                    session.expiresAt.getTime() <= Date.now()
                ) {
                    throw new UnauthorizedException(
                        'Invalid or expired refresh token',
                    );
                }

                const newRefreshToken =
                    this.generateRandomToken();

                session.tokenHash =
                    this.hashToken(newRefreshToken);

                await sessionRepository.save(session);

                return {
                    accessToken: await this.generateAccessToken(
                        user,
                        session.id,
                    ),
                    refreshToken: newRefreshToken,
                    refreshExpiresAt: session.expiresAt,
                    user: this.getSafeUser(user),
                };
            },
        );
    }


    // LOGOUT
    async logout(refreshToken: string | undefined) {

        if (refreshToken) {

            await this.sessionRepository.update(
                {
                    tokenHash: this.hashToken(refreshToken),
                    revokedAt: IsNull(),
                },
                {
                    revokedAt: new Date(),
                },
            );
        }

        return {
            message: 'Logout successful',
        };
    }



    // VERIFY EMAIL
    async verifyEmail(token: string){

        await this.consumeAccountToken(
            token, 
            AccountTokenType.EMAIL_VERIFICATION,

            async (manager, user) => {
                await manager.getRepository(User).update(
                    user.id,
                    {
                        isEmailVerified: true,
                    },
                );
            },
        );
        return {
            message: 'Email verified successfully',
        };
    }

     // RESEND VERIFICATION EMAIL
    async resendVerificationEmail(email: string) {

        const user = await this.usersService.findByEmail(email);

        if (
            user &&
            user.isActive &&
            !user.isEmailVerified
        ) {
            await this.sendAccountToken(
                user,
                AccountTokenType.EMAIL_VERIFICATION,
            );
        }

        return {
            message:
                'If an eligible account exists, a verification email will be sent.',
        };
    }

    
    // FORGOT PASSWORD
    async forgotPassword(email: string) {

        const user =
            await this.usersService.findByEmail(email);

        if (user && user.isActive && user.isEmailVerified) {

            await this.sendAccountToken(
                user,
                AccountTokenType.PASSWORD_RESET,
            );
        }

        return {
            message:
                'If an eligible account exists, a password reset email will be sent.',
        };
    }


    //RESET PASSWORD
    async resetPassword(resetPasswordDto: ResetPasswordDto){
        const hashedPassword = await this.hashPassword(resetPasswordDto.newPassword);

        await this.consumeAccountToken(
            resetPasswordDto.token,
            AccountTokenType.PASSWORD_RESET,

            async (manager, user) => {
                await manager.getRepository(User).update(
                    user.id,
                    {
                        password: hashedPassword,
                    },
                );

                await this.revokeAllSessions(
                    manager,
                    user.id,
                );

                await this.invalidatePasswordResetTokens(
                    manager,
                    user.id,
                );
            }
        )
    }


    async changePassword( userId: string, changePasswordDto:  ChangePasswordDto, ) {

        const hashedPassword = await this.hashPassword( changePasswordDto.newPassword, );

        await this.dataSource.transaction(
            async (manager) => {

                const user = await manager
                    .getRepository(User)
                    .createQueryBuilder('user')
                    .addSelect('user.password')
                    .where('user.id = :id', {
                        id: userId,
                    })
                    .setLock('pessimistic_write')
                    .getOne();

                if (!user || !user.isActive) {
                    throw new UnauthorizedException(
                        'Account is unavailable',
                    );
                }

                if ( Buffer.byteLength( changePasswordDto.currentPassword, 'utf8', ) > 72 ) {
                    throw new BadRequestException( 'Invalid current password', );
                }

                const isPasswordMatched =
                    await bcrypt.compare(
                        changePasswordDto.currentPassword,
                        user.password,
                    );

                if (!isPasswordMatched) {
                    throw new BadRequestException(
                        'Current password is incorrect',
                    );
                }

                await manager.getRepository(User).update(
                    userId,
                    {
                        password: hashedPassword,
                    },
                );

                await this.revokeAllSessions(
                    manager,
                    userId,
                );

                await this.invalidatePasswordResetTokens(
                    manager,
                    userId,
                );
            },
        );

        return {
            message:
                'Password changed successfully. Please log in again.',
        };
    }



    // method-এর মূল objective হলো Email Verification অথবা Password Reset Token validate করা, token-এর উদ্দেশ্য অনুযায়ী account-related action execute করা এবং token-টি ব্যবহৃত হিসেবে চিহ্নিত করা, যাতে একই token দ্বিতীয়বার ব্যবহার করা না যায়। এখানে consume বলতে বোঝানো হচ্ছে একটি token ব্যবহার করে তার নির্ধারিত কাজ সম্পন্ন করা এবং পরবর্তী ব্যবহারের জন্য সেটিকে invalid করে দেওয়া।
    private async consumeAccountToken(
        token: string, 
        type: AccountTokenType, 
        action: (
            manager: EntityManager, 
            user: User,
        ) => Promise<void>){
    
        const tokenHash = this.hashToken(token);

        const existingToken = await this.actionTokenRepository.findOne({
                where: {
                    tokenHash,
                    type,
                },
            });

        if (!existingToken) {
            throw new BadRequestException(
                'Invalid or expired token',
            );
        }

        await this.dataSource.transaction(
            async (manager) => {

                const user = await manager
                    .getRepository(User)
                    .findOne({
                        where: {
                            id: existingToken.userId,
                        },
                        lock: {
                            mode: 'pessimistic_write',
                        },
                    });

                const repository =
                    manager.getRepository(AccountActionToken);

                const actionToken =
                    await repository.findOne({
                        where: {
                            id: existingToken.id,
                            tokenHash,
                            type,
                        },
                        lock: {
                            mode: 'pessimistic_write',
                        },
                    });

                if (
                    !user ||
                    !user.isActive ||
                    !actionToken ||
                    actionToken.usedAt ||
                    actionToken.expiresAt.getTime() <= Date.now()
                ) {
                    throw new BadRequestException(
                        'Invalid or expired token',
                    );
                }

                await action(manager, user);

                actionToken.usedAt = new Date();// invalidating the token (cause ei line tkhn e execute hobe jkhn verification complete hoyeche then ei line execute kora mane token use kora hoye gese r use kora jabe na)

                await repository.save(actionToken);
            },
        );
            

    }

    // REVOKE USER ALL SESSIONS(mane single akta user seesion revoke kora)
    private async revokeAllSessions(
        manager: EntityManager,
        userId: string,
    ) {

        await manager.getRepository(RefreshSession).update(
            {
                userId,
                revokedAt: IsNull(),
            },
            {
                revokedAt: new Date(),
            },
        );
    }


    // INVALIDATE PASSWORD RESET TOKENS
    private async invalidatePasswordResetTokens(
        manager: EntityManager,
        userId: string,
    ) {

        await manager.getRepository(AccountActionToken).update(
            {
                userId,
                type: AccountTokenType.PASSWORD_RESET,
                usedAt: IsNull(),
            },
            {
                usedAt: new Date(),
            },
        );
    }



    // GENERATE ACCESS TOKEN(JWT token)
    private async generateAccessToken(user: User, sessionId: string){
        const payload: JwtPayload = {
            sub: user.id,
            email: user.email,
            role: user.role,
            sid: sessionId,
        };

        return this.jwtService.signAsync(payload);
    }

    // SAFE USER RESPONSE (without password)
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
            createdAt: user.createdAt,
        };
    }


    // method-এর মূল কাজ হলো Email Verification অথবা Password Reset-এর জন্য একটি temporary token generate করা, database-এ store করা এবং User-এর email-এ পাঠানো।
    private async sendAccountToken(user: User, type: AccountTokenType){

        const token = this.generateRandomToken();

        const expiration = type === AccountTokenType.EMAIL_VERIFICATION ? 86400 : 900;

        const tokenCreated = await this.dataSource.transaction(
            async (manager) => {
                const currentUser = await manager.getRepository(User).findOne({
                    where: {id: user.id},
                    lock: {
                        mode: 'pessimistic_write'
                    },
                });

                if(!currentUser?.isActive){
                    return false;
                }

                if (
                        type === AccountTokenType.EMAIL_VERIFICATION &&
                        currentUser.isEmailVerified
                ) {
                    return false;
                }

                if (
                    type === AccountTokenType.PASSWORD_RESET &&
                    !currentUser.isEmailVerified
                ) {
                    return false;
                }

                const repository = manager.getRepository(AccountActionToken);

                // Invalidate previous unused tokens
                await repository.update(
                    {
                        userId: user.id,
                        type,
                        usedAt: IsNull(),
                    },
                    {
                        usedAt: new Date(),
                    },
                );

                const actionToken = repository.create({
                    userId: user.id,
                    tokenHash: this.hashToken(token),
                    type,

                    expiresAt: new Date(
                        Date.now() + expiration * 1000,
                    ),

                    usedAt: null,
                });

                await repository.save(actionToken);

                return true;
            },
        );

        if(!tokenCreated){
            return;
        }

        try {

            if (
                type === AccountTokenType.EMAIL_VERIFICATION
            ) {
                await this.authMailService.sendVerificationEmail(
                    user.email,
                    token,
                );
            } else {
                await this.authMailService.sendPasswordResetEmail(
                    user.email,
                    token,
                );
            }

        } catch {

            // Never log passwords or raw tokens.
            this.logger.error(
                `Failed to deliver account email of type ${type}`,
            );
        }
    }

    //HASH TOKEN
    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    // GENERATE RANDOM TOKEN
    private generateRandomToken(): string{
        return randomBytes(32).toString('hex');
    }


    // HASH PASSWORD
    private async hashPassword(password: string): Promise<string>{
        
        if(password.length < 12 || Buffer.byteLength(password, 'utf8') > 72){
            throw new BadRequestException(
                'Password must contain at least 12 characters and at most 72 UTF-8 bytes',
            );
        }

        const hashingStrength = Number(this.configService.get('BCRYPT_SALT_ROUNDS','12',));

        return bcrypt.hash(password, hashingStrength);
    }

    
}