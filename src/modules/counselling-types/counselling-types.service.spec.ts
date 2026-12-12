import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { CounsellingTypesService } from './counselling-types.service.js';
import { CounsellingType } from './entities/counselling-type.entity.js';
import { UserCounsellingPreference } from './entities/user-counselling-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';

describe('CounsellingTypesService', () => {
    let service: CounsellingTypesService;
    let repoMock: Record<string, ReturnType<typeof vi.fn>>;
    let prefRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let closingRankRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let sessionRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    beforeEach(async () => {
        repoMock = {
            find: vi.fn().mockResolvedValue([
                { id: 'ct-1', name: 'All India Quota', slug: 'all-india-quota', isActive: true },
            ]),
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'ct-new', ...d })),
        };
        prefRepoMock = {
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'pref-1', ...d })),
        };
        const seatQb = {
            innerJoinAndSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            getMany: vi.fn().mockResolvedValue([
                {
                    id: 'seat-1',
                    collegeId: 'college-1',
                    courseId: 'course-1',
                    programName: 'MBBS',
                    quotaName: 'AIQ 15%',
                    course: { id: 'course-1', name: 'UG' },
                    college: {
                        id: 'college-1',
                        name: 'GMC Mumbai',
                        shortName: 'GMC',
                        state: 'Maharashtra',
                        city: 'Mumbai',
                        instituteType: 'GOVT',
                    },
                },
            ]),
        };
        seatQb.innerJoinAndSelect.mockReturnValue(seatQb);
        seatQb.where.mockReturnValue(seatQb);
        seatQb.andWhere.mockReturnValue(seatQb);

        seatRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue(seatQb),
        };
        closingRankRepoMock = {
            find: vi.fn().mockResolvedValue([{ candidateCategory: 'GEN' }, { candidateCategory: 'OBC' }]),
        };
        sessionRepoMock = {
            find: vi.fn().mockResolvedValue([{ id: 'sess-1', name: '2025-26', isActive: true }]),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', courseId: 'course-1' }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CounsellingTypesService,
                { provide: getRepositoryToken(CounsellingType), useValue: repoMock },
                { provide: getRepositoryToken(UserCounsellingPreference), useValue: prefRepoMock },
                { provide: getRepositoryToken(CollegeSeat), useValue: seatRepoMock },
                { provide: getRepositoryToken(ClosingRank), useValue: closingRankRepoMock },
                { provide: getRepositoryToken(Session), useValue: sessionRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
            ],
        }).compile();

        service = module.get<CounsellingTypesService>(CounsellingTypesService);
    });

    it('should create a counselling type with slug when unique', async () => {
        repoMock.findOne.mockResolvedValueOnce(null);
        const created = await service.create('Central Quota');
        expect(created).toEqual(
            expect.objectContaining({
                name: 'Central Quota',
                slug: 'central-quota',
                isActive: true,
            }),
        );
    });

    it('should throw ConflictException when creating duplicate counselling type', async () => {
        repoMock.findOne.mockResolvedValueOnce({ id: 'ct-1', name: 'All India Quota' });
        await expect(service.create('All India Quota')).rejects.toThrow(ConflictException);
    });

    it('reads and updates 6-section counselling preferences with normalized instituteTypes', async () => {
        const ct = { id: '550e8400-e29b-41d4-a716-446655440000', name: 'All India Quota', slug: 'all-india-quota', isActive: true };
        repoMock.findOne.mockResolvedValue(ct);
        prefRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({
                userId: 'user-1',
                counsellingTypeId: ct.id,
                session: '2026',
                rankValue: 66,
                rankType: 'AIR',
                courses: ['MBBS'],
                instituteTypes: ['GOVT'],
                instituteStates: ['All India'],
                quotas: ['AIQ 15%'],
                candidateCategory: 'GEN',
            });

        const updated = await service.upsertPreferences('user-1', 'user', ct.id, {
            session: '2026',
            rank: { value: 66, type: 'AIR' },
            courses: ['MBBS'],
            instituteTypes: ['GOVERNMENT'],
            instituteStates: ['All India'],
            quotas: ['AIQ 15%'],
            category: 'GEN',
        });

        expect(prefRepoMock.save).toHaveBeenCalledWith(
            expect.objectContaining({
                rankValue: 66,
                instituteTypes: ['GOVT'],
                candidateCategory: 'GEN',
            }),
        );
        expect(updated.data.isConfigured).toBe(true);
        expect(updated.data.configuredSections).toBe(6);
        expect(updated.data.availableOptions.instituteStates).toEqual(['All India', 'Maharashtra']);
    });

    it('returns scoped choice options for institute, course, quota, and category', async () => {
        const ct = { id: '550e8400-e29b-41d4-a716-446655440000', name: 'All India Quota', slug: 'all-india-quota', isActive: true };
        repoMock.findOne.mockResolvedValue(ct);

        const institutes = await service.getChoiceOptions(ct.id, 'user-1', 'user', { field: 'institute', search: 'gmc' });
        expect(institutes.data).toEqual([
            expect.objectContaining({ id: 'college-1', name: 'GMC Mumbai', state: 'Maharashtra' }),
        ]);

        const quotas = await service.getChoiceOptions(ct.id, 'user-1', 'user', { field: 'quota', instituteId: 'college-1' });
        expect(quotas.data).toEqual([{ id: 'AIQ 15%', name: 'AIQ 15%' }]);

        const categories = await service.getChoiceOptions(ct.id, 'user-1', 'user', { field: 'category' });
        expect(categories.data).toEqual([
            { id: 'GEN', name: 'GEN' },
            { id: 'OBC', name: 'OBC' },
        ]);
    });

    it('returns counselling catalog wrapped in data envelope with section, subtitle, courseLevel, and sessions', async () => {
        const catalogQb = {
            innerJoin: vi.fn(),
            select: vi.fn(),
            addSelect: vi.fn(),
            where: vi.fn(),
            distinct: vi.fn(),
            getRawMany: vi.fn().mockResolvedValue([
                { counsellingTypeId: 'ct-1', courseName: 'PG' },
            ]),
        };
        catalogQb.innerJoin.mockReturnValue(catalogQb);
        catalogQb.select.mockReturnValue(catalogQb);
        catalogQb.addSelect.mockReturnValue(catalogQb);
        catalogQb.where.mockReturnValue(catalogQb);
        catalogQb.distinct.mockReturnValue(catalogQb);
        seatRepoMock.createQueryBuilder.mockReturnValueOnce(catalogQb);

        const res = await service.findAllWithMetadata();
        expect(res.data[0]).toEqual(
            expect.objectContaining({
                id: 'ct-1',
                name: 'All India Quota',
                section: 'Central',
                subtitle: 'Central',
                courseLevel: 'PG',
                sessions: ['2024', '2025', '2026'],
            }),
        );
    });
});
