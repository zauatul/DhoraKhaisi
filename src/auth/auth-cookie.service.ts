import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Response, CookieOptions } from 'express';

@Injectable()
export class AuthCookieService {

    constructor(
        private readonly configService: ConfigService,
    ) {}

    private getCookieOptions(): CookieOptions {

        const isProduction =
            this.configService.get<string>('NODE_ENV')
            === 'production';

        return {
            httpOnly: true,
            secure: isProduction,
            sameSite: 'strict',
            path: '/',
        };
    }

    setAuthCookies(
        response: Response,
        accessToken: string,
        refreshToken: string,
        refreshExpiresAt: Date,
    ) {

        const accessExpiration = Number(
            this.configService.getOrThrow(
                'JWT_ACCESS_EXPIRATION',
            ),
        );

        response.cookie(
            'access_token',
            accessToken,
            {
                ...this.getCookieOptions(),
                maxAge: accessExpiration * 1000,
            },
        );

        response.cookie(
            'refresh_token',
            refreshToken,
            {
                ...this.getCookieOptions(),
                expires: refreshExpiresAt,
            },
        );
    }

    clearAuthCookies(response: Response) {

        response.clearCookie(
            'access_token',
            this.getCookieOptions(),
        );

        response.clearCookie(
            'refresh_token',
            this.getCookieOptions(),
        );
    }
}