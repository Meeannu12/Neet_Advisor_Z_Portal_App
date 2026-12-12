import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { LoggedRequest } from '../../../common/middleware/request-context.middleware.js';

@Catch()
export class InsightsExceptionFilter implements ExceptionFilter {
    private readonly logger = new Logger('HTTP');

    catch(exception: unknown, host: ArgumentsHost): void {
        if (host.getType() !== 'http') {
            return;
        }

        const ctx = host.switchToHttp();
        const req = ctx.getRequest<LoggedRequest>();
        const res = ctx.getResponse<Response>();

        const isHttp = exception instanceof HttpException;
        const status = isHttp
            ? exception.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR;

        const rawResponse = isHttp ? exception.getResponse() : null;

        let errorBody: {
            error: {
                code: string;
                message: string;
                details: Record<string, unknown> | null;
            };
        };

        if (
            rawResponse &&
            typeof rawResponse === 'object' &&
            'error' in rawResponse &&
            typeof (rawResponse as { error?: unknown }).error === 'object'
        ) {
            errorBody = rawResponse as typeof errorBody;
        } else {
            let message = 'Internal server error';
            let details: Record<string, unknown> | null = null;

            if (typeof rawResponse === 'string') {
                message = rawResponse;
            } else if (rawResponse && typeof rawResponse === 'object' && 'message' in rawResponse) {
                const msg = (rawResponse as { message?: unknown }).message;
                if (Array.isArray(msg)) {
                    message = msg.join('; ');
                    details = { validationErrors: msg };
                } else if (typeof msg === 'string') {
                    message = msg;
                }
            } else if (exception instanceof Error && status < 500) {
                message = exception.message;
            }

            const codeMap: Record<number, string> = {
                400: 'INVALID_QUERY',
                401: 'UNAUTHORIZED',
                403: 'FORBIDDEN',
                404: 'NOT_FOUND',
                500: 'INTERNAL_ERROR',
            };

            errorBody = {
                error: {
                    code: codeMap[status] ?? 'ERROR',
                    message,
                    details,
                },
            };
        }

        const startedAt = req.requestStartTime ?? Date.now();
        const durationMs = Date.now() - startedAt;
        const requestId = req.requestId ?? '-';
        const userId = req.user?.sub ?? 'anonymous';
        const logLine = `[${requestId}] ${req.method} ${req.originalUrl || req.url} ${status} - ${durationMs}ms (user: ${userId}) - ${errorBody.error.code}: ${errorBody.error.message}`;

        if (status >= 500) {
            this.logger.error(
                logLine,
                exception instanceof Error ? exception.stack : undefined,
            );
        } else {
            this.logger.warn(logLine);
        }

        if (!res.headersSent) {
            res.status(status).json(errorBody);
        }
    }
}
