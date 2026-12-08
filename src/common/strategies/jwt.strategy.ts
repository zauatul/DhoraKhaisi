import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { UsersService } from "../../users/users.service";
import { InjectRepository } from "@nestjs/typeorm";
import { RefreshSession } from "../../auth/entities/refresh-session.entity";
import { Repository } from "typeorm";
import { JwtPayload } from "../interfaces/jwt-payload.interface";
import { AuthenticatedUser } from "../interfaces/authenticated-user.interface";


@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {

    constructor(
        configService: ConfigService,
        private readonly userService: UsersService,

        @InjectRepository(RefreshSession)
        private readonly refreshSessionRepository: Repository<RefreshSession>

    ) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                (request) => {
                    return request?.cookies?.access_token ?? null;
                }
            ]),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('JWT_SECRET')!,
            algorithms: ['HS256'],
        });
    }

    async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
        
        if(!payload.sub || !payload.sid) { //sid sessionId
            throw new UnauthorizedException('Invalid token payload');
        }

        const user = await this.userService.findById(payload.sub);

        if(!user || !user.isActive) {
            throw new UnauthorizedException('Account is unavailable or inactive');

        }

        const session = await this.refreshSessionRepository.findOne({
            where: {
                id: payload.sid,
                userId: payload.sub,
            }
        });    
        
        if (
            !session ||
            session.revokedAt ||
            session.expiresAt.getTime() <= Date.now()
        ) {
            throw new UnauthorizedException(
                'Session expired or revoked',
            );
        }

        return {
            id: user.id,
            email: user.email,
            role: user.role,
            sessionId: session.id,
            isEmailVerified: user.isEmailVerified,
        }
    }
            
    
}