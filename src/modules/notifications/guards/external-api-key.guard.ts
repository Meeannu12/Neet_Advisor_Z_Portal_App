import {
    CanActivate,
    ExecutionContext,
    Injectable,
    ServiceUnavailableException,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

@Injectable()
export class ExternalApiKeyGuard implements CanActivate {
    constructor(private readonly configService: ConfigService) {}

    canActivate(context: ExecutionContext): boolean {
        const expectedKey = this.configService.get<string>(
            'EXTERNAL_NOTIFICATION_API_KEY',
        );

        if (!expectedKey || !expectedKey.trim()) {
            throw new ServiceUnavailableException(
                'External notification API key is not configured',
            );
        }

        const request = context.switchToHttp().getRequest<Request>();
        const headerVal = request.headers['x-api-key'];
        const providedKey = Array.isArray(headerVal) ? headerVal[0] : headerVal;

        if (!providedKey) {
            throw new UnauthorizedException('x-api-key header is required');
        }

        const expectedBuf = Buffer.from(expectedKey.trim(), 'utf8');
        const providedBuf = Buffer.from(providedKey.trim(), 'utf8');

        if (
            expectedBuf.length !== providedBuf.length ||
            !timingSafeEqual(expectedBuf, providedBuf)
        ) {
            throw new UnauthorizedException('Invalid external API key');
        }

        return true;
    }
}
