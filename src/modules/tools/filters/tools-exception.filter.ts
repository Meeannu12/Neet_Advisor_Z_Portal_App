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
export class ToolsExceptionFilter implements ExceptionFilter {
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
                details: Record<string, unknown>;
            };
        };

        if (
            rawResponse &&
            typeof rawResponse === 'object' &&
            'error' in rawResponse &&
            typeof (rawResponse as { error?: unknown }).error === 'object'
        ) {
            const inner = (rawResponse as { error: Record<string, unknown> }).error;
            errorBody = {
                error: {
                    code: typeof inner.code === 'string' ? inner.code : this.mapCode(status),
                    message:
                        typeof inner.message === 'string'
                            ? inner.message
                            : 'Request failed',
                    details:
                        inner.details && typeof inner.details === 'object'
                            ? (inner.details as Record<string, unknown>)
                            : {},
                },
            };
        } else {
            let message = 'Internal server error';
            let details: Record<string, unknown> = {};

            if (typeof rawResponse === 'string') {
                message = rawResponse;
            } else if (
                rawResponse &&
                typeof rawResponse === 'object' &&
                'message' in rawResponse
            ) {
                const msg = (rawResponse as { message?: unknown }).message;
                if (Array.isArray(msg)) {
                    message = msg.join('; ');
                    details = { validationErrors: msg };
                } else if (typeof msg === 'string') {
                    message = msg;
                }
            } else if (exception instanceof Error) {
                message = exception.message;
            }

            errorBody = {
                error: {
                    code: this.mapCode(status),
                    message,
                    details,
                },
            };
        }

        const durationMs = Date.now() - (req.requestStartTime ?? Date.now());
        const requestId = req.requestId ?? '-';
        const userId = req.user?.sub ?? 'anonymous';
        const logLine = `[${requestId}] ${req.method} ${req.originalUrl || req.url} ${status} - ${durationMs}ms (user: ${userId}) - ${errorBody.error.message}`;

        if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
            this.logger.error(
                logLine,
                exception instanceof Error ? exception.stack : undefined,
            );
        } else {
            this.logger.warn(logLine);
        }

        res.status(status).json(errorBody);
    }

    private mapCode(status: number): string {
        switch (status) {
            case HttpStatus.BAD_REQUEST:
                return 'INVALID_SELECTION';
            case HttpStatus.UNAUTHORIZED:
                return 'UNAUTHORIZED';
            case HttpStatus.FORBIDDEN:
                return 'FORBIDDEN';
            case HttpStatus.NOT_FOUND:
                return 'NOT_FOUND';
            case HttpStatus.UNPROCESSABLE_ENTITY:
                return 'UNPROCESSABLE_SELECTION';
            default:
                return 'INTERNAL_ERROR';
        }
    }
}
