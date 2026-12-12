import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

describe('InsightsController', () => {
    let controller: InsightsController;
    const mockService = {
        getReport: vi.fn(),
        getFilters: vi.fn(),
        getRecordDetail: vi.fn(),
        importInsights: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        const module: TestingModule = await Test.createTestingModule({
            controllers: [InsightsController],
            providers: [{ provide: InsightsService, useValue: mockService }],
        })
            .overrideGuard(JwtAuthGuard)
            .useValue({ canActivate: () => true })
            .overrideGuard(RolesGuard)
            .useValue({ canActivate: () => true })
            .compile();

        controller = module.get<InsightsController>(InsightsController);
    });

    it('delegates all four report endpoints to InsightsService.getReport', async () => {
        const req = { user: { sub: 'user-1', role: 'user', deviceId: 'dev-1', tokenType: 'access' as const } };
        mockService.getReport.mockResolvedValue({ data: { records: [] } });

        await controller.getAllotments(req as never, { counsellingTypeId: 'ct-1', session: '2026' });
        expect(mockService.getReport).toHaveBeenCalledWith(
            'allotments',
            { counsellingTypeId: 'ct-1', session: '2026' },
            'user-1',
            'user',
            undefined,
        );

        await controller.getClosingRanks(req as never, { counsellingTypeId: 'ct-1', session: 'ALL' });
        expect(mockService.getReport).toHaveBeenCalledWith(
            'closing-ranks',
            { counsellingTypeId: 'ct-1', session: 'ALL' },
            'user-1',
            'user',
            undefined,
        );

        await controller.getSeatMatrix(req as never, { counsellingTypeId: 'ct-1', session: '2026' });
        expect(mockService.getReport).toHaveBeenCalledWith(
            'seat-matrix',
            { counsellingTypeId: 'ct-1', session: '2026' },
            'user-1',
            'user',
            undefined,
        );

        await controller.getFeesStipendBond(req as never, { counsellingTypeId: 'ct-1', session: '2026' });
        expect(mockService.getReport).toHaveBeenCalledWith(
            'fees-stipend-bond',
            { counsellingTypeId: 'ct-1', session: '2026' },
            'user-1',
            'user',
            undefined,
        );
    });

    it('validates report parameter in getRecordDetail', () => {
        const req = { user: { sub: 'user-1', role: 'user', deviceId: 'dev-1', tokenType: 'access' as const } };
        expect(() =>
            controller.getRecordDetail(req as never, 'invalid-report', 'rec-1', {
                counsellingTypeId: 'ct-1',
                session: '2026',
            }),
        ).toThrow(BadRequestException);
    });
});

