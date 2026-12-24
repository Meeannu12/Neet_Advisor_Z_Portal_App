import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService } from './health.service.js';

@Controller()
export class HealthController {
    constructor(private readonly healthService: HealthService) {}

    /**
     * Public: Full server health & dependency status (GET /api/v1/health)
     */
    @Get('health')
    async getHealth(@Res({ passthrough: true }) res?: Response) {
        return this.handleReadinessCheck(res);
    }

    /**
     * Public: Alias for server status check (GET /api/v1/status)
     */
    @Get('status')
    async getStatus(@Res({ passthrough: true }) res?: Response) {
        return this.handleReadinessCheck(res);
    }

    /**
     * Public: Lightweight liveness probe (GET /api/v1/health/live)
     */
    @Get('health/live')
    getLiveness() {
        return this.healthService.getLiveness();
    }

    /**
     * Public: Dependency readiness probe (GET /api/v1/health/ready)
     */
    @Get('health/ready')
    async getReadiness(@Res({ passthrough: true }) res?: Response) {
        return this.handleReadinessCheck(res);
    }

    private async handleReadinessCheck(res?: Response) {
        const result = await this.healthService.getHealthStatus();
        res?.status(
            result.success ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE,
        );
        return result;
    }
}
