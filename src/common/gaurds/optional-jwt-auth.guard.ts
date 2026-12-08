import {
    Injectable,
    ExecutionContext,
} from '@nestjs/common';

import { AuthGuard } from '@nestjs/passport';

import type { Request } from 'express';

@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {

    canActivate(context: ExecutionContext) {

        const request = context
            .switchToHttp()
            .getRequest<Request>();

        if (!request.cookies?.access_token) {
            return true;
        }

        return super.canActivate(context);
    }
}