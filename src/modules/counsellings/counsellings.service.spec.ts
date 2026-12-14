import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { CounsellingsService } from './counsellings.service.js';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { CounsellingEvent } from './entities/counselling-event.entity.js';
import { CounsellingAnnouncement } from './entities/counselling-announcement.entity.js';
import { UserCounsellingNotificationPreference } from './entities/user-counselling-notification-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Video } from '../videos/entities/video.entity.js';
import { User } from '../users/entities/user.entity.js';

describe('CounsellingsService', () => {
    let service: CounsellingsService;
    let ctRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let eventRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let announcementRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let notifPrefRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let videoRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    const ctAiq = {
        id: '44444444-4444-4444-8444-444444444444',
        name: 'All India Counseling - PG Medical',
        slug: 'all-india-counseling-pg-medical',
        counsellingCategory: 'all_india',
        region: 'Central',
        iconUrl: null,
        websiteUrl: 'https://mcc.nic.in/pg-medical-counselling/',
        registrationUrl: 'https://mcc.nic.in/pg-medical-counselling/',
        prospectusUrl: null,
        isActive: true,
    };

    beforeEach(async () => {
        ctRepoMock = {
            find: vi.fn().mockResolvedValue([ctAiq]),
            findOne: vi.fn().mockResolvedValue(ctAiq),
        };
        eventRepoMock = {
            find: vi.fn().mockResolvedValue([
                {
                    id: 'ev-1',
                    title: 'Round 1 Choice Filling',
                    description: 'Lock choices before deadline',
                    startAt: new Date('2026-08-01T10:00:00.000Z'),
                    endAt: new Date('2026-08-05T17:00:00.000Z'),
                    status: 'upcoming',
                    eventType: 'choice_filling',
                    roundLabel: 'Round 1',
                    officialUrl: 'https://mcc.nic.in',
                },
            ]),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'ev-1', ...d })),
        };
        announcementRepoMock = {
            find: vi.fn().mockResolvedValue([
                {
                    id: 'ann-1',
                    title: 'Schedule Released',
                    summary: 'MCC Round 1 notification',
                    category: 'Schedule',
                    publishedAt: new Date('2026-07-28T09:00:00.000Z'),
                    officialUrl: 'https://mcc.nic.in/notice',
                },
            ]),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'ann-1', ...d })),
        };
        notifPrefRepoMock = {
            findOne: vi.fn().mockResolvedValue(null),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => d),
        };
        seatRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                andWhere: vi.fn().mockReturnThis(),
                distinct: vi.fn().mockReturnThis(),
                getRawMany: vi.fn().mockResolvedValue([
                    { quotaName: 'AIQ' },
                    { quotaName: 'DNB Post MBBS' },
                ]),
            }),
        };
        videoRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue({
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                andWhere: vi.fn().mockReturnThis(),
                orderBy: vi.fn().mockReturnThis(),
                take: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue([]),
            }),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', courseId: 'course-pg' }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CounsellingsService,
                { provide: getRepositoryToken(CounsellingType), useValue: ctRepoMock },
                { provide: getRepositoryToken(CounsellingEvent), useValue: eventRepoMock },
                {
                    provide: getRepositoryToken(CounsellingAnnouncement),
                    useValue: announcementRepoMock,
                },
                {
                    provide: getRepositoryToken(UserCounsellingNotificationPreference),
                    useValue: notifPrefRepoMock,
                },
                { provide: getRepositoryToken(CollegeSeat), useValue: seatRepoMock },
                { provide: getRepositoryToken(Video), useValue: videoRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
            ],
        }).compile();

        service = module.get<CounsellingsService>(CounsellingsService);
    });

    it('returns counsellings directory, profile previews, and quotas', async () => {
        const list = await service.findAll({ search: 'All India', counsellingType: ['all_india'] });
        expect(list.total).toBe(1);
        expect(list.data[0]).toMatchObject({
            id: ctAiq.id,
            displayName: 'All India Counseling - PG Medical',
            region: { id: 'central', name: 'Central' },
            counsellingType: { id: 'all_india', name: 'All India' },
        });

        const profile = await service.findOne(ctAiq.id, 'user-1', 'user');
        expect(profile.links.websiteUrl).toBe('https://mcc.nic.in/pg-medical-counselling/');
        expect(profile.previews.timeline).toHaveLength(1);
        expect(profile.previews.announcements).toHaveLength(1);

        const quotas = await service.findQuotas(ctAiq.id, 'user-1', 'user');
        expect(quotas.data).toEqual([
            { id: 'quota_aiq', name: 'AIQ' },
            { id: 'quota_dnb_post_mbbs', name: 'DNB Post MBBS' },
        ]);
    });

    it('reads and updates user counselling notification preferences', async () => {
        const saved = await service.updateNotificationPreferences(ctAiq.id, 'user-1', {
            announcements: false,
            videos: true,
        });

        expect(saved).toEqual({
            nerdUpdates: true,
            announcements: false,
            eventReminders: true,
            videos: true,
        });
    });
});
