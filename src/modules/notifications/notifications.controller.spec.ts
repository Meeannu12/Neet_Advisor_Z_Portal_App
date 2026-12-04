import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ExternalApiKeyGuard } from './guards/external-api-key.guard.js';

describe('NotificationsController & ExternalApiKeyGuard', () => {
    let controller: NotificationsController;
    const mockService = {
        createExternalNotification: vi.fn(),
        createAdminNotification: vi.fn(),
        findForUser: vi.fn(),
        getUnreadCount: vi.fn(),
        streamForUser: vi.fn(),
        markAllAsRead: vi.fn(),
        markAsRead: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        const module: TestingModule = await Test.createTestingModule({
            controllers: [NotificationsController],
            providers: [
                { provide: NotificationsService, useValue: mockService },
                {
                    provide: ConfigService,
                    useValue: { get: vi.fn().mockReturnValue('secret-123') },
                },
                ExternalApiKeyGuard,
            ],
        })
            .overrideGuard(JwtAuthGuard)
            .useValue({ canActivate: () => true })
            .overrideGuard(RolesGuard)
            .useValue({ canActivate: () => true })
            .compile();

        controller = module.get<NotificationsController>(NotificationsController);
    });

    it('delegates external webhook and user notifications endpoints', async () => {
        mockService.createExternalNotification.mockResolvedValueOnce({ created: true });
        mockService.findForUser.mockResolvedValueOnce({ data: [], unreadCount: 0 });
        const req = { user: { sub: 'user-1', role: 'user', deviceId: 'dev-1', tokenType: 'access' as const } };

        expect(
            await controller.createExternal({ title: 'Alert', message: 'Body' }),
        ).toEqual({ created: true });
        expect(await controller.findForUser(req as never, { page: 1, limit: 20 })).toEqual({
            data: [],
            unreadCount: 0,
        });
    });

    it('validates x-api-key header with ExternalApiKeyGuard', () => {
        const guard = new ExternalApiKeyGuard({
            get: vi.fn().mockReturnValue('secret-123'),
        } as unknown as ConfigService);

        const makeCtx = (key?: string) =>
            ({
                switchToHttp: () => ({
                    getRequest: () => ({ headers: key ? { 'x-api-key': key } : {} }),
                }),
            }) as never;

        expect(guard.canActivate(makeCtx('secret-123'))).toBe(true);
        expect(() => guard.canActivate(makeCtx('wrong-key'))).toThrow(UnauthorizedException);
        expect(() => guard.canActivate(makeCtx())).toThrow(UnauthorizedException);
    });
});
