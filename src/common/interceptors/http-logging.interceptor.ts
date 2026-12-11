import {
    CallHandler,
    ExecutionContext,
    Injectable,
    Logger,
    NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Response } from 'express';
import type { LoggedRequest } from '../middleware/request-context.middleware.js';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
    private readonly logger = new Logger('HTTP');

    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
        if (context.getType() !== 'http') {
            return next.handle();
        }

        const http = context.switchToHttp();
        const req = http.getRequest<LoggedRequest>();
        const res = http.getResponse<Response>();
        const startedAt = req.requestStartTime ?? Date.now();
        const requestId = req.requestId ?? '-';
        const method = req.method;
        const url = req.originalUrl || req.url;

        return next.handle().pipe(
            tap(() => {
                const durationMs = Date.now() - startedAt;
                const statusCode = res.statusCode ?? 200;
                const userId = req.user?.sub ?? 'anonymous';

                this.logger.log(
                    `[${requestId}] ${method} ${url} ${statusCode} - ${durationMs}ms (user: ${userId})`,
                );
            }),
        );
    }
}
