import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { RedisService } from '../../redis/redis.service.js';

export type DependencyState = 'up' | 'down';

export interface DependencyCheckResult {
    status: DependencyState;
    responseTimeMs: number;
    message?: string;
}

export interface LivenessResponse {
    success: true;
    status: 'ok';
    timestamp: string;
    uptimeSeconds: number;
    environment: string;
    version: string;
}

export interface HealthStatusResponse {
    success: boolean;
    status: 'ok' | 'degraded';
    timestamp: string;
    uptimeSeconds: number;
    environment: string;
    version: string;
    checks: {
        database: DependencyCheckResult;
        redis: DependencyCheckResult;
    };
    system: {
        memoryRssMb: number;
        heapUsedMb: number;
        heapTotalMb: number;
    };
}

const CHECK_TIMEOUT_MS = 2500;

@Injectable()
export class HealthService {
    private readonly logger = new Logger(HealthService.name);

    constructor(
        @InjectDataSource()
        private readonly dataSource: DataSource,
        private readonly redisService: RedisService,
        private readonly configService: ConfigService,
    ) {}

    /**
     * Lightweight liveness probe that confirms the NestJS process is responsive.
     */
    getLiveness(): LivenessResponse {
        return {
            success: true,
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Number(process.uptime().toFixed(2)),
            environment:
                this.configService.get<string>('NODE_ENV') || 'development',
            version: process.env.npm_package_version || '0.0.1',
        };
    }

    /**
     * Full health & readiness check across PostgreSQL, Redis, and process memory.
     */
    async getHealthStatus(): Promise<HealthStatusResponse> {
        const [database, redis] = await Promise.all([
            this.runDependencyCheck('Database', () =>
                this.dataSource.query('SELECT 1'),
            ),
            this.runDependencyCheck('Redis', async () => {
                const reply = await this.redisService.ping();
                if (!reply || reply.toUpperCase() !== 'PONG') {
                    throw new Error(`Unexpected Redis ping reply: ${reply}`);
                }
            }),
        ]);

        const isHealthy = database.status === 'up' && redis.status === 'up';
        const mem = process.memoryUsage();
        const toMb = (bytes: number) =>
            Number((bytes / (1024 * 1024)).toFixed(2));

        return {
            success: isHealthy,
            status: isHealthy ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Number(process.uptime().toFixed(2)),
            environment:
                this.configService.get<string>('NODE_ENV') || 'development',
            version: process.env.npm_package_version || '0.0.1',
            checks: {
                database,
                redis,
            },
            system: {
                memoryRssMb: toMb(mem.rss),
                heapUsedMb: toMb(mem.heapUsed),
                heapTotalMb: toMb(mem.heapTotal),
            },
        };
    }

    private async runDependencyCheck(
        name: string,
        probe: () => Promise<unknown>,
    ): Promise<DependencyCheckResult> {
        const startedAt = Date.now();
        try {
            await this.withTimeout(probe(), CHECK_TIMEOUT_MS, `${name} timeout`);
            return {
                status: 'up',
                responseTimeMs: Date.now() - startedAt,
            };
        } catch (error) {
            const detail =
                error instanceof Error ? error.message : String(error);
            this.logger.warn(`${name} health check failed: ${detail}`);
            return {
                status: 'down',
                responseTimeMs: Date.now() - startedAt,
                message: `${name} check failed`,
            };
        }
    }

    private withTimeout<T>(
        promise: Promise<T>,
        timeoutMs: number,
        timeoutMessage: string,
    ): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error(timeoutMessage));
            }, timeoutMs);

            promise
                .then((value) => {
                    clearTimeout(timer);
                    resolve(value);
                })
                .catch((error) => {
                    clearTimeout(timer);
                    reject(error);
                });
        });
    }
}
