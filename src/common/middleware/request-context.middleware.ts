import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export interface LoggedRequest extends Request {
    requestId?: string;
    requestStartTime?: number;
    user?: {
        sub?: string;
        role?: string;
    };
}

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
    use(req: LoggedRequest, res: Response, next: NextFunction): void {
        const incomingId = req.headers['x-request-id'];
        const requestId =
            typeof incomingId === 'string' && incomingId.trim()
                ? incomingId.trim().slice(0, 64)
                : randomUUID().slice(0, 8);

        req.requestId = requestId;
        req.requestStartTime = Date.now();
        res.setHeader('X-Request-Id', requestId);
        next();
    }
}
