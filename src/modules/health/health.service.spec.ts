import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getDataSourceToken } from '@nestjs/typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { HealthService } from './health.service.js';
import { RedisService } from '../../redis/redis.service.js';

describe('HealthService', () => {
    let service: HealthService;
    let dataSourceMock: { query: ReturnType<typeof vi.fn> };
    let redisServiceMock: { ping: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        dataSourceMock = {
            query: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
        };
        redisServiceMock = {
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthService,
                {
                    provide: getDataSourceToken(),
                    useValue: dataSourceMock,
                },
                {
                    provide: RedisService,
                    useValue: redisServiceMock,
                },
                {
                    provide: ConfigService,
                    useValue: {
                        get: vi.fn().mockReturnValue('test'),
                    },
                },
            ],
        }).compile();

        service = module.get<HealthService>(HealthService);
    });

    it('returns lightweight liveness payload', () => {
        const result = service.getLiveness();

        expect(result.success).toBe(true);
        expect(result.status).toBe('ok');
        expect(result.environment).toBe('test');
        expect(typeof result.uptimeSeconds).toBe('number');
        expect(result.timestamp).toBeTruthy();
    });

    it('returns ok status when both PostgreSQL and Redis checks succeed', async () => {
        const result = await service.getHealthStatus();

        expect(dataSourceMock.query).toHaveBeenCalledWith('SELECT 1');
        expect(redisServiceMock.ping).toHaveBeenCalled();
        expect(result.success).toBe(true);
        expect(result.status).toBe('ok');
        expect(result.checks.database.status).toBe('up');
        expect(result.checks.redis.status).toBe('up');
        expect(result.system.memoryRssMb).toBeGreaterThan(0);
    });

    it('returns degraded status when database or redis check fails without throwing', async () => {
        dataSourceMock.query.mockRejectedValueOnce(new Error('ECONNREFUSED'));

        const result = await service.getHealthStatus();

        expect(result.success).toBe(false);
        expect(result.status).toBe('degraded');
        expect(result.checks.database.status).toBe('down');
        expect(result.checks.database.message).toBe('Database check failed');
        expect(result.checks.redis.status).toBe('up');
    });
});
