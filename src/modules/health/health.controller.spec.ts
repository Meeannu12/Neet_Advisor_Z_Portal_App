import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
    let controller: HealthController;
    let healthServiceMock: {
        getLiveness: ReturnType<typeof vi.fn>;
        getHealthStatus: ReturnType<typeof vi.fn>;
    };

    beforeEach(async () => {
        healthServiceMock = {
            getLiveness: vi.fn().mockReturnValue({
                success: true,
                status: 'ok',
                timestamp: '2026-12-24T08:00:00.000Z',
                uptimeSeconds: 12.3,
                environment: 'test',
                version: '0.0.1',
            }),
            getHealthStatus: vi.fn().mockResolvedValue({
                success: true,
                status: 'ok',
                timestamp: '2026-12-24T08:00:00.000Z',
                uptimeSeconds: 12.3,
                environment: 'test',
                version: '0.0.1',
                checks: {
                    database: { status: 'up', responseTimeMs: 2 },
                    redis: { status: 'up', responseTimeMs: 1 },
                },
                system: {
                    memoryRssMb: 80,
                    heapUsedMb: 40,
                    heapTotalMb: 60,
                },
            }),
        };

        const module: TestingModule = await Test.createTestingModule({
            controllers: [HealthController],
            providers: [
                {
                    provide: HealthService,
                    useValue: healthServiceMock,
                },
            ],
        }).compile();

        controller = module.get<HealthController>(HealthController);
    });

    it('sets 200 OK on /health and /status when healthy', async () => {
        const res = { status: vi.fn() } as unknown as Response;

        const health = await controller.getHealth(res);
        const status = await controller.getStatus(res);

        expect(health.status).toBe('ok');
        expect(status.status).toBe('ok');
        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    });

    it('sets 503 Service Unavailable when dependencies are degraded', async () => {
        healthServiceMock.getHealthStatus.mockResolvedValueOnce({
            success: false,
            status: 'degraded',
        });
        const res = { status: vi.fn() } as unknown as Response;

        const result = await controller.getReadiness(res);

        expect(result.status).toBe('degraded');
        expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    });

    it('returns liveness status on /health/live', () => {
        const result = controller.getLiveness();
        expect(result.status).toBe('ok');
        expect(healthServiceMock.getLiveness).toHaveBeenCalled();
    });
});
