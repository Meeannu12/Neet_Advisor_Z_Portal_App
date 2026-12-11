import { ArgumentsHost, BadRequestException, Logger } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

describe('AllExceptionsFilter', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    const createHost = (req: Record<string, unknown>, res: Record<string, unknown>) =>
        ({
            getType: () => 'http',
            switchToHttp: () => ({
                getRequest: () => req,
                getResponse: () => res,
            }),
        }) as unknown as ArgumentsHost;

    it('logs 4xx HttpException as warning and preserves Nest response payload', () => {
        const filter = new AllExceptionsFilter();
        const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

        const req = {
            requestId: 'req-400',
            requestStartTime: Date.now() - 5,
            method: 'POST',
            originalUrl: '/api/v1/choice-lists',
            user: { sub: 'user-1' },
        };
        const json = vi.fn();
        const status = vi.fn().mockReturnValue({ json });
        const res = { headersSent: false, status };

        filter.catch(new BadRequestException('Title is required'), createHost(req, res));

        expect(warnSpy).toHaveBeenCalledWith(
            expect.stringMatching(/^\[req-400\] POST \/api\/v1\/choice-lists 400 - \d+ms \(user: user-1\) - Title is required$/),
        );
        expect(status).toHaveBeenCalledWith(400);
        expect(json).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400, message: 'Title is required' }),
        );
    });

    it('logs 5xx unexpected errors with stack trace and returns 500 JSON', () => {
        const filter = new AllExceptionsFilter();
        const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

        const req = {
            requestId: 'req-500',
            requestStartTime: Date.now() - 8,
            method: 'GET',
            originalUrl: '/api/v1/colleges',
        };
        const json = vi.fn();
        const status = vi.fn().mockReturnValue({ json });
        const res = { headersSent: false, status };

        const err = new Error('DB connection lost');
        filter.catch(err, createHost(req, res));

        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringMatching(/^\[req-500\] GET \/api\/v1\/colleges 500 - \d+ms \(user: anonymous\) - DB connection lost$/),
            err.stack,
        );
        expect(status).toHaveBeenCalledWith(500);
        expect(json).toHaveBeenCalledWith({
            statusCode: 500,
            message: 'Internal server error',
        });
    });
});
