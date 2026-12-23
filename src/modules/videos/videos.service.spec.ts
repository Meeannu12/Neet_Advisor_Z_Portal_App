import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { VideosService } from './videos.service.js';
import { CreateVideoDto } from './dto/create-video.dto.js';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Video } from './entities/video.entity.js';
import { SavedVideo } from './entities/saved-video.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { LanguagesService } from '../languages/languages.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CloudinaryService } from '../storage/cloudinary.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../notifications/constants/notification.constants.js';
import { describe, beforeEach, it, expect, vi } from 'vitest';

describe('VideosService', () => {
    let service: VideosService;
    let videoRepositoryMock: {
        create: ReturnType<typeof vi.fn>;
        save: ReturnType<typeof vi.fn>;
        find: ReturnType<typeof vi.fn>;
        findOne: ReturnType<typeof vi.fn>;
        findOneOrFail: ReturnType<typeof vi.fn>;
        remove: ReturnType<typeof vi.fn>;
        query: ReturnType<typeof vi.fn>;
        createQueryBuilder: ReturnType<typeof vi.fn>;
    };
    let userRepositoryMock: {
        findOne: ReturnType<typeof vi.fn>;
    };
    let savedVideoRepositoryMock: {
        find: ReturnType<typeof vi.fn>;
        findOne: ReturnType<typeof vi.fn>;
        create: ReturnType<typeof vi.fn>;
        save: ReturnType<typeof vi.fn>;
        delete: ReturnType<typeof vi.fn>;
        createQueryBuilder: ReturnType<typeof vi.fn>;
    };

    let coursesServiceMock: {
        findExistingOrThrow: ReturnType<typeof vi.fn>;
        findAll: ReturnType<typeof vi.fn>;
    };
    let languagesServiceMock: {
        findExistingOrThrow: ReturnType<typeof vi.fn>;
        findAll: ReturnType<typeof vi.fn>;
    };
    let sessionsServiceMock: {
        findExistingOrThrow: ReturnType<typeof vi.fn>;
        findAll: ReturnType<typeof vi.fn>;
    };
    let categoriesServiceMock: {
        findExistingOrThrow: ReturnType<typeof vi.fn>;
        findAll: ReturnType<typeof vi.fn>;
    };
    let counsellingTypesServiceMock: {
        findExistingOrThrow: ReturnType<typeof vi.fn>;
        findAll: ReturnType<typeof vi.fn>;
    };
    let notificationsServiceMock: {
        createSystemNotification: ReturnType<typeof vi.fn>;
    };
    let storageServiceMock: {
        generatePresignedUploadUrl: ReturnType<typeof vi.fn>;
        deleteFile: ReturnType<typeof vi.fn>;
    };
    let cloudinaryServiceMock: {
        isCloudinaryUrl: ReturnType<typeof vi.fn>;
        deleteByUrl: ReturnType<typeof vi.fn>;
    };

    beforeEach(async () => {
        videoRepositoryMock = {
            create: vi.fn((data) => data),
            save: vi.fn(async (data) => ({ id: 'vid-new', ...data })),
            find: vi.fn(),
            findOne: vi.fn(),
            findOneOrFail: vi.fn(),
            remove: vi.fn(),
            query: vi.fn(),
            createQueryBuilder: vi.fn(),
        };
        userRepositoryMock = {
            findOne: vi.fn(),
        };
        savedVideoRepositoryMock = {
            find: vi.fn().mockResolvedValue([]),
            findOne: vi.fn().mockResolvedValue(null),
            create: vi.fn((data) => data),
            save: vi.fn(async (data) => ({ id: 'saved-1', ...data })),
            delete: vi.fn().mockResolvedValue({ affected: 1 }),
            createQueryBuilder: vi.fn(),
        };
        coursesServiceMock = {
            findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'course-1', name: 'UG' }),
            findAll: vi.fn().mockResolvedValue([{ name: 'UG', isActive: true }]),
        };
        languagesServiceMock = {
            findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'lang-1', name: 'Hindi' }),
            findAll: vi.fn().mockResolvedValue([{ name: 'Hindi', isActive: true }]),
        };
        sessionsServiceMock = {
            findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'session-1', name: '2025-26' }),
            findAll: vi.fn().mockResolvedValue([{ name: '2025-26', isActive: true }]),
        };
        categoriesServiceMock = {
            findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'cat-1', name: 'Cutoff' }),
            findAll: vi.fn().mockResolvedValue([{ name: 'Cutoff', slug: 'cutoff', isActive: true }]),
        };
        counsellingTypesServiceMock = {
            findExistingOrThrow: vi.fn().mockResolvedValue({ id: 'ct-1', name: 'AIQ' }),
            findAll: vi.fn().mockResolvedValue([{ name: 'AIQ', slug: 'aiq', isActive: true }]),
        };
        notificationsServiceMock = {
            createSystemNotification: vi.fn().mockResolvedValue({ id: 'notif-vid-1' }),
        };
        storageServiceMock = {
            generatePresignedUploadUrl: vi.fn(),
            deleteFile: vi.fn().mockResolvedValue(undefined),
        };
        cloudinaryServiceMock = {
            isCloudinaryUrl: vi.fn((url: string) => url.includes('res.cloudinary.com')),
            deleteByUrl: vi.fn().mockResolvedValue(undefined),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VideosService,
                {
                    provide: getRepositoryToken(Video),
                    useValue: videoRepositoryMock,
                },
                {
                    provide: getRepositoryToken(SavedVideo),
                    useValue: savedVideoRepositoryMock,
                },
                {
                    provide: getRepositoryToken(User),
                    useValue: userRepositoryMock,
                },
                {
                    provide: CoursesService,
                    useValue: coursesServiceMock,
                },
                {
                    provide: LanguagesService,
                    useValue: languagesServiceMock,
                },
                {
                    provide: SessionsService,
                    useValue: sessionsServiceMock,
                },
                {
                    provide: CategoriesService,
                    useValue: categoriesServiceMock,
                },
                {
                    provide: CounsellingTypesService,
                    useValue: counsellingTypesServiceMock,
                },
                {
                    provide: StorageService,
                    useValue: storageServiceMock,
                },
                {
                    provide: CloudinaryService,
                    useValue: cloudinaryServiceMock,
                },
                {
                    provide: NotificationsService,
                    useValue: notificationsServiceMock,
                },
            ],
        }).compile();

        service = module.get<VideosService>(VideosService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should return filter options', async () => {
        const filters = await service.getFilterOptions();
        expect(filters).toEqual({
            courses: ['UG'],
            sessions: ['2025-26'],
            categories: [{ name: 'Cutoff', slug: 'cutoff' }],
            languages: ['Hindi'],
            counsellingTypes: [{ name: 'AIQ', slug: 'aiq' }],
        });
    });

    it('should return videos grouped under Latest and active categories', async () => {
        const createdAt1 = new Date('2026-09-03T10:00:00.000Z');
        const createdAt2 = new Date('2026-08-14T10:00:00.000Z');

        const video1 = {
            id: 'vid-1',
            title: 'Kerala Notice',
            isPremium: false,
            thumbnailUrl: 'https://cdn.example.com/1.jpg',
            videoUrl: 'https://cdn.example.com/1.mp4',
            duration: 134,
            course: { name: 'UG' },
            language: { name: 'MALAYALAM' },
            session: { name: '2026' },
            category: { name: 'Quick Info' },
            counsellingType: { name: 'State Quota' },
            createdAt: createdAt1,
        };
        const video2 = {
            id: 'vid-2',
            title: 'Maharashtra Registration Demo',
            isPremium: true,
            thumbnailUrl: 'https://cdn.example.com/2.jpg',
            videoUrl: 'https://cdn.example.com/2.mp4',
            duration: 3665,
            course: { name: 'UG' },
            language: { name: 'ENGLISH' },
            session: { name: '2026' },
            category: { name: 'Registration Demos' },
            counsellingType: null,
            createdAt: createdAt2,
        };

        const createQbMock = (getManyResult: unknown[] = []) => {
            const qb: Record<string, ReturnType<typeof vi.fn>> = {
                leftJoinAndSelect: vi.fn(),
                leftJoin: vi.fn(),
                andWhere: vi.fn(),
                select: vi.fn(),
                addSelect: vi.fn(),
                orderBy: vi.fn(),
                take: vi.fn(),
                getMany: vi.fn().mockResolvedValue(getManyResult),
                getQueryAndParameters: vi.fn().mockReturnValue(['SELECT "video"."id" AS "id" FROM "videos" "video"', []]),
            };
            qb.leftJoinAndSelect.mockReturnValue(qb);
            qb.leftJoin.mockReturnValue(qb);
            qb.andWhere.mockReturnValue(qb);
            qb.select.mockReturnValue(qb);
            qb.addSelect.mockReturnValue(qb);
            qb.orderBy.mockReturnValue(qb);
            qb.take.mockReturnValue(qb);
            return qb;
        };

        const latestQb = createQbMock([video1, video2]);
        const rankedQb = createQbMock();

        userRepositoryMock.findOne.mockResolvedValueOnce({ id: 'user-1', course: { name: 'UG' } });
        videoRepositoryMock.createQueryBuilder
            .mockReturnValueOnce(latestQb)
            .mockReturnValueOnce(rankedQb);
        videoRepositoryMock.query.mockResolvedValueOnce([{ id: 'vid-1' }, { id: 'vid-2' }]);
        videoRepositoryMock.find.mockResolvedValueOnce([video1, video2]);
        savedVideoRepositoryMock.find.mockResolvedValueOnce([{ videoId: 'vid-1' }]);

        const result = await service.findSections({ limit: 10 }, 'user-1', 'user');

        expect(latestQb.andWhere).toHaveBeenCalledWith('UPPER(course.name) = UPPER(:scopedCourse)', {
            scopedCourse: 'UG',
        });
        expect(videoRepositoryMock.query).toHaveBeenCalledWith(
            expect.stringContaining('WHERE ranked.rn <= $1'),
            [10],
        );
        expect(Object.keys(result.data)).toEqual(['Latest', 'Quick Info', 'Registration Demos']);
        expect(result.data.Latest).toHaveLength(2);
        expect(result.data['Quick Info'][0]).toEqual({
            id: 'vid-1',
            title: 'Kerala Notice',
            isPremium: false,
            thumbnailUrl: 'https://cdn.example.com/1.jpg',
            videoUrl: 'https://cdn.example.com/1.mp4',
            duration: 134,
            durationFormatted: '00:02:14',
            course: 'UG',
            language: 'MALAYALAM',
            session: '2026',
            category: 'Quick Info',
            counsellingType: 'State Quota',
            saved: true,
            createdAt: createdAt1,
        });
        expect(result.data['Registration Demos'][0].videoUrl).toBe('https://cdn.example.com/2.mp4');
        expect(result.data['Registration Demos'][0].saved).toBe(false);
        expect(result.data['Registration Demos'][0].durationFormatted).toBe('01:01:05');
    });

    it('should return empty Latest array when no videos match filters', async () => {
        const createEmptyQb = () => {
            const qb: Record<string, ReturnType<typeof vi.fn>> = {
                leftJoinAndSelect: vi.fn(),
                leftJoin: vi.fn(),
                andWhere: vi.fn(),
                select: vi.fn(),
                addSelect: vi.fn(),
                orderBy: vi.fn(),
                take: vi.fn(),
                getMany: vi.fn().mockResolvedValue([]),
                getQueryAndParameters: vi.fn().mockReturnValue(['SELECT "video"."id" AS "id" FROM "videos" "video"', []]),
            };
            qb.leftJoinAndSelect.mockReturnValue(qb);
            qb.leftJoin.mockReturnValue(qb);
            qb.andWhere.mockReturnValue(qb);
            qb.select.mockReturnValue(qb);
            qb.addSelect.mockReturnValue(qb);
            qb.orderBy.mockReturnValue(qb);
            qb.take.mockReturnValue(qb);
            return qb;
        };

        videoRepositoryMock.createQueryBuilder
            .mockReturnValueOnce(createEmptyQb())
            .mockReturnValueOnce(createEmptyQb());
        videoRepositoryMock.query.mockResolvedValueOnce([]);

        const result = await service.findSections({ session: '2099' });

        expect(videoRepositoryMock.find).not.toHaveBeenCalled();
        expect(result).toEqual({ data: { Latest: [] } });
    });

    it('requires all 5 reference fields on CreateVideoDto', () => {
        const dtoMissingCounselling = plainToInstance(CreateVideoDto, {
            title: 'Test Video',
            thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
            videoUrl: 'https://cdn.example.com/vid.mp4',
            duration: 120,
            course: 'UG',
            language: 'Hindi',
            session: '2025-26',
            category: 'Cutoff',
        });

        const errors = validateSync(dtoMissingCounselling);
        expect(errors.some((e) => e.property === 'counsellingType')).toBe(true);
    });

    it('creates video when all 5 reference entities exist', async () => {
        const now = new Date();
        videoRepositoryMock.findOneOrFail.mockResolvedValueOnce({
            id: 'vid-new',
            title: 'Test Video',
            description: null,
            isPremium: false,
            thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
            videoUrl: 'https://cdn.example.com/vid.mp4',
            duration: 120,
            course: { name: 'UG' },
            language: { name: 'Hindi' },
            session: { name: '2025-26' },
            category: { name: 'Cutoff' },
            counsellingType: { name: 'AIQ' },
            createdAt: now,
            updatedAt: now,
        });

        const created = await service.create({
            title: 'Test Video',
            thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
            videoUrl: 'https://cdn.example.com/vid.mp4',
            duration: 120,
            course: 'UG',
            language: 'Hindi',
            session: '2025-26',
            category: 'Cutoff',
            counsellingType: 'AIQ',
        });

        expect(coursesServiceMock.findExistingOrThrow).toHaveBeenCalledWith('UG');
        expect(counsellingTypesServiceMock.findExistingOrThrow).toHaveBeenCalledWith('AIQ');
        expect(created.counsellingType).toBe('AIQ');
        expect(created.saved).toBe(false);
        expect(notificationsServiceMock.createSystemNotification).toHaveBeenCalledWith(
            expect.objectContaining({
                type: NotificationType.VIDEO_ADDED,
                targetUserId: null,
                courseId: 'course-1',
            }),
        );
    });

    it('throws BadRequestException when any reference field does not exist', async () => {
        coursesServiceMock.findExistingOrThrow.mockRejectedValueOnce(
            new BadRequestException('Course "INVALID" does not exist or is inactive'),
        );
        counsellingTypesServiceMock.findExistingOrThrow.mockRejectedValueOnce(
            new BadRequestException('CounsellingType "UNKNOWN" does not exist or is inactive'),
        );

        await expect(
            service.create({
                title: 'Test Video',
                thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
                videoUrl: 'https://cdn.example.com/vid.mp4',
                duration: 120,
                course: 'INVALID',
                language: 'Hindi',
                session: '2025-26',
                category: 'Cutoff',
                counsellingType: 'UNKNOWN',
            }),
        ).rejects.toThrow('Course "INVALID" does not exist or is inactive; CounsellingType "UNKNOWN" does not exist or is inactive');
    });

    it('saves, toggles, unsaves and lists saved videos for user', async () => {
        videoRepositoryMock.findOne.mockResolvedValue({
            id: 'vid-1',
            course: { name: 'UG' },
        });
        userRepositoryMock.findOne.mockResolvedValue({ id: 'user-1', course: { name: 'UG' } });

        // Save
        savedVideoRepositoryMock.findOne.mockResolvedValueOnce(null);
        const saveRes = await service.saveVideo('vid-1', 'user-1', 'user');
        expect(saveRes).toEqual({ saved: true, videoId: 'vid-1' });
        expect(savedVideoRepositoryMock.save).toHaveBeenCalledTimes(1);

        // Toggle when already saved -> unsaves
        savedVideoRepositoryMock.findOne.mockResolvedValueOnce({ id: 'saved-1', userId: 'user-1', videoId: 'vid-1' });
        const toggleRes = await service.toggleSaveVideo('vid-1', 'user-1', 'user');
        expect(toggleRes).toEqual({ saved: false, videoId: 'vid-1' });
        expect(savedVideoRepositoryMock.delete).toHaveBeenCalledWith({ id: 'saved-1' });

        // Unsave
        const unsaveRes = await service.unsaveVideo('vid-1', 'user-1');
        expect(unsaveRes).toEqual({ saved: false, videoId: 'vid-1' });
        expect(savedVideoRepositoryMock.delete).toHaveBeenCalledWith({ userId: 'user-1', videoId: 'vid-1' });

        // List saved videos
        const savedAt = new Date('2026-12-03T10:00:00.000Z');
        const savedQb: Record<string, ReturnType<typeof vi.fn>> = {
            innerJoinAndSelect: vi.fn(),
            leftJoinAndSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            orderBy: vi.fn(),
            skip: vi.fn(),
            take: vi.fn(),
            getManyAndCount: vi.fn().mockResolvedValue([
                [
                    {
                        id: 'saved-1',
                        createdAt: savedAt,
                        video: {
                            id: 'vid-1',
                            title: 'Saved Video',
                            description: null,
                            isPremium: false,
                            thumbnailUrl: 'https://cdn.example.com/1.jpg',
                            videoUrl: 'https://cdn.example.com/1.mp4',
                            duration: 90,
                            course: { name: 'UG' },
                            language: { name: 'Hindi' },
                            session: { name: '2025-26' },
                            category: { name: 'Cutoff' },
                            counsellingType: { name: 'AIQ' },
                            createdAt: savedAt,
                            updatedAt: savedAt,
                        },
                    },
                ],
                1,
            ]),
        };
        savedQb.innerJoinAndSelect.mockReturnValue(savedQb);
        savedQb.leftJoinAndSelect.mockReturnValue(savedQb);
        savedQb.where.mockReturnValue(savedQb);
        savedQb.andWhere.mockReturnValue(savedQb);
        savedQb.orderBy.mockReturnValue(savedQb);
        savedQb.skip.mockReturnValue(savedQb);
        savedQb.take.mockReturnValue(savedQb);
        savedVideoRepositoryMock.createQueryBuilder.mockReturnValueOnce(savedQb);

        const listRes = await service.findSavedVideos({ page: 1, limit: 20 }, 'user-1', 'user');
        expect(listRes.total).toBe(1);
        expect(listRes.data[0].saved).toBe(true);
        expect(listRes.data[0].savedAt).toEqual(savedAt);
    });

    it('throws ForbiddenException when user tries to save a video from another course', async () => {
        videoRepositoryMock.findOne.mockResolvedValueOnce({
            id: 'vid-pg',
            course: { name: 'PG' },
        });
        userRepositoryMock.findOne.mockResolvedValueOnce({ id: 'user-1', course: { name: 'UG' } });

        await expect(service.saveVideo('vid-pg', 'user-1', 'user')).rejects.toThrow(
            ForbiddenException,
        );
    });

    it('deletes video from R2 and thumbnail from Cloudinary on remove when hybrid URLs are stored', async () => {
        const video = {
            id: 'vid-hybrid',
            videoUrl: 'https://cdn.r2.dev/videos/counselling/vid-1.mp4',
            thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/v1/neet-advisor/thumbnails/thumb-1.webp',
        };
        videoRepositoryMock.findOne.mockResolvedValueOnce(video);
        videoRepositoryMock.remove.mockResolvedValueOnce(video);

        const result = await service.remove('vid-hybrid');

        expect(result).toEqual({
            success: true,
            message: 'Video and associated files deleted successfully',
        });
        expect(storageServiceMock.deleteFile).toHaveBeenCalledWith('videos/counselling/vid-1.mp4');
        expect(cloudinaryServiceMock.deleteByUrl).toHaveBeenCalledWith(video.thumbnailUrl);
        expect(videoRepositoryMock.remove).toHaveBeenCalledWith(video);
    });
});
