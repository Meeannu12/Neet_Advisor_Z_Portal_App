import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { firstValueFrom, take } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { NotificationsService } from './notifications.service.js';
import { Notification } from './entities/notification.entity.js';
import { UserNotificationRead } from './entities/user-notification-read.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import {
    NotificationSource,
    NotificationType,
} from './constants/notification.constants.js';

describe('NotificationsService', () => {
    let service: NotificationsService;
    let notificationRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let readRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    beforeEach(async () => {
        notificationRepoMock = {
            findOne: vi.fn(),
            findOneOrFail: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({
                id: 'notif-1',
                createdAt: new Date('2026-12-04T10:00:00.000Z'),
                ...d,
            })),
            createQueryBuilder: vi.fn(),
        };

        readRepoMock = {
            createQueryBuilder: vi.fn(),
        };

        userRepoMock = {
            findOne: vi.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                NotificationsService,
                { provide: getRepositoryToken(Notification), useValue: notificationRepoMock },
                { provide: getRepositoryToken(UserNotificationRead), useValue: readRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                {
                    provide: CoursesService,
                    useValue: {
                        findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'course-ug', name: 'UG' }),
                    },
                },
            ],
        }).compile();

        service = module.get<NotificationsService>(NotificationsService);
    });

    it('creates external notification and deduplicates by externalId', async () => {
        notificationRepoMock.findOne.mockResolvedValueOnce(null);
        notificationRepoMock.findOneOrFail.mockResolvedValueOnce({
            id: 'notif-ext-1',
            source: NotificationSource.EXTERNAL,
            externalId: 'ext-100',
            type: NotificationType.EXTERNAL_ALERT,
            title: 'MCC Schedule Out',
            message: 'Round 1 starts tomorrow',
            course: { name: 'UG' },
            targetState: null,
            actorDeviceId: null,
            metadata: { actionUrl: 'https://mcc.nic.in' },
            createdAt: new Date(),
        });

        const first = await service.createExternalNotification({
            externalId: 'ext-100',
            title: 'MCC Schedule Out',
            message: 'Round 1 starts tomorrow',
            course: 'UG',
            actionUrl: 'https://mcc.nic.in',
        });

        expect(first.created).toBe(true);
        expect(first.notification.externalId).toBe('ext-100');

        // Retry with same externalId returns existing without saving again
        notificationRepoMock.findOne.mockResolvedValueOnce({
            id: 'notif-ext-1',
            source: NotificationSource.EXTERNAL,
            externalId: 'ext-100',
            type: NotificationType.EXTERNAL_ALERT,
            title: 'MCC Schedule Out',
            message: 'Round 1 starts tomorrow',
            course: { name: 'UG' },
            targetState: null,
            actorDeviceId: null,
            metadata: { actionUrl: 'https://mcc.nic.in' },
            createdAt: new Date(),
        });

        const second = await service.createExternalNotification({
            externalId: 'ext-100',
            title: 'MCC Schedule Out',
            message: 'Round 1 starts tomorrow',
        });

        expect(second.created).toBe(false);
        expect(notificationRepoMock.save).toHaveBeenCalledTimes(1);
    });

    it('rejects markAsRead when notification is not visible to user', async () => {
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-b',
            courseId: 'course-ug',
            state: 'Delhi',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        });

        const qb: Record<string, ReturnType<typeof vi.fn>> = {
            leftJoinAndSelect: vi.fn(),
            leftJoin: vi.fn(),
            addSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            getOne: vi.fn().mockResolvedValue(null),
        };
        qb.leftJoinAndSelect.mockReturnValue(qb);
        qb.leftJoin.mockReturnValue(qb);
        qb.addSelect.mockReturnValue(qb);
        qb.where.mockReturnValue(qb);
        qb.andWhere.mockReturnValue(qb);
        notificationRepoMock.createQueryBuilder.mockReturnValueOnce(qb);

        await expect(service.markAsRead('notif-of-user-a', 'user-b')).rejects.toThrow(
            NotFoundException,
        );
    });

    it('filters live SSE stream strictly per targetUserId and broadcast criteria', async () => {
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-a',
            courseId: 'course-ug',
            state: 'Maharashtra',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        });

        const nextEventPromise = firstValueFrom(service.streamForUser('user-a').pipe(take(1)));

        // Allow loadUserOrThrow promise to resolve and subscribe
        await new Promise((r) => setTimeout(r, 10));

        // Emit notification belonging to user-b (should be filtered out for user-a)
        await service.createSystemNotification({
            type: NotificationType.DEVICE_REMOVED,
            title: 'Other user device',
            message: 'Should not leak',
            targetUserId: 'user-b',
        });

        // Emit notification belonging to user-a (should arrive)
        await service.createSystemNotification({
            type: NotificationType.DEVICE_ADDED,
            title: 'Your device added',
            message: 'Logged in on android',
            targetUserId: 'user-a',
        });

        const event = await nextEventPromise;
        expect(event.type).toBe(NotificationType.DEVICE_ADDED);
        expect((event.data as { title: string }).title).toBe('Your device added');
    });

    it('delivers course-scoped VIDEO_ADDED broadcast only to users of that course', async () => {
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-ug',
            courseId: 'course-ug',
            state: 'Maharashtra',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        });

        const nextEventPromise = firstValueFrom(service.streamForUser('user-ug').pipe(take(1)));
        await new Promise((r) => setTimeout(r, 10));

        // PG video broadcast should be skipped for UG user
        await service.createSystemNotification({
            type: NotificationType.VIDEO_ADDED,
            title: 'New video uploaded',
            message: 'PG video',
            targetUserId: null,
            courseId: 'course-pg',
        });

        // UG video broadcast should be delivered
        await service.createSystemNotification({
            type: NotificationType.VIDEO_ADDED,
            title: 'New video uploaded',
            message: 'UG video',
            targetUserId: null,
            courseId: 'course-ug',
        });

        const event = await nextEventPromise;
        expect(event.type).toBe(NotificationType.VIDEO_ADDED);
        expect((event.data as { message: string }).message).toBe('UG video');
    });
});
