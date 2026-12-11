import { ExecutionContext, Logger } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { HttpLoggingInterceptor } from './http-logging.interceptor.js';
import { RequestContextMiddleware } from '../middleware/request-context.middleware.js';

describe('RequestContextMiddleware & HttpLoggingInterceptor', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('attaches requestId and X-Request-Id header in RequestContextMiddleware', () => {
        const middleware = new RequestContextMiddleware();
        const req: Record<string, unknown> = { headers: {} };
        const res = { setHeader: vi.fn() };
        const next = vi.fn();

        middleware.use(req as never, res as never, next);

        expect(typeof req.requestId).toBe('string');
        expect((req.requestId as string).length).toBeGreaterThan(0);
        expect(typeof req.requestStartTime).toBe('number');
        expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', req.requestId);
        expect(next).toHaveBeenCalledTimes(1);

        const reqWithHeader: Record<string, unknown> = { headers: { 'x-request-id': 'req-abc-123' } };
        middleware.use(reqWithHeader as never, res as never, next);
        expect(reqWithHeader.requestId).toBe('req-abc-123');
    });

    it('logs completed HTTP requests with status, duration, and userId', async () => {
        const interceptor = new HttpLoggingInterceptor();
        const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

        const req = {
            requestId: 'req-123',
            requestStartTime: Date.now() - 12,
            method: 'GET',
            originalUrl: '/api/v1/courses',
            url: '/api/v1/courses',
            user: { sub: 'user-42' },
        };
        const res = { statusCode: 200 };

        const context = {
            getType: () => 'http',
            switchToHttp: () => ({
                getRequest: () => req,
                getResponse: () => res,
            }),
        } as unknown as ExecutionContext;

        await lastValueFrom(interceptor.intercept(context, { handle: () => of({ ok: true }) }));

        expect(logSpy).toHaveBeenCalledWith(
            expect.stringMatching(/^\[req-123\] GET \/api\/v1\/courses 200 - \d+ms \(user: user-42\)$/),
        );
    });
});
