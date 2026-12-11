import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { LoggedRequest } from '../middleware/request-context.middleware.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger('HTTP');

    private extractErrorMessage(exception: unknown, responseBody: unknown): string {
        if (exception instanceof HttpException) {
            if (typeof responseBody === 'string') {
                return responseBody;
            }

            if (responseBody && typeof responseBody === 'object' && 'message' in responseBody) {
                const msg = (responseBody as { message?: unknown }).message;
                if (Array.isArray(msg)) {
                    return msg.join('; ');
                }
                if (typeof msg === 'string') {
                    return msg;
                }
            }
        }

        if (exception instanceof Error) {
            return exception.message;
        }

        return 'Unknown error';
    }

    catch(exception: unknown, host: ArgumentsHost): void {
        if (host.getType() !== 'http') {
            return;
        }

        const ctx = host.switchToHttp();
        const req = ctx.getRequest<LoggedRequest>();
        const res = ctx.getResponse<Response>();

        const isHttpException = exception instanceof HttpException;
        const statusCode = isHttpException
            ? exception.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR;

        const responseBody = isHttpException
            ? exception.getResponse()
            : {
                  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
                  message: 'Internal server error',
              };

        const startedAt = req.requestStartTime ?? Date.now();
        const durationMs = Date.now() - startedAt;
        const requestId = req.requestId ?? '-';
        const method = req.method;
        const url = req.originalUrl || req.url;
        const userId = req.user?.sub ?? 'anonymous';
        const errorMessage = this.extractErrorMessage(exception, responseBody);

        const logLine = `[${requestId}] ${method} ${url} ${statusCode} - ${durationMs}ms (user: ${userId}) - ${errorMessage}`;

        if (statusCode >= 500) {
            const stack = exception instanceof Error ? exception.stack : undefined;
            this.logger.error(logLine, stack);
        } else {
            this.logger.warn(logLine);
        }

        if (res.headersSent) {
            return;
        }

        if (typeof responseBody === 'string') {
            res.status(statusCode).json({
                statusCode,
                message: responseBody,
            });
            return;
        }

        res.status(statusCode).json(responseBody);
    }
}
