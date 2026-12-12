import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { CollegesService } from './colleges.service.js';
import { College } from './entities/college.entity.js';
import { CollegeSeat } from './entities/college-seat.entity.js';
import { ClosingRank } from './entities/closing-rank.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { parseCollegeImportFile } from './utils/college-import-parser.util.js';

describe('CollegesService', () => {
    let service: CollegesService;
    let collegeRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let closingRankRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    beforeEach(async () => {
        collegeRepoMock = {
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'college-1', ...d })),
        };
        seatRepoMock = {
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'seat-1', ...d })),
            createQueryBuilder: vi.fn(),
        };
        closingRankRepoMock = {
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'cr-1', ...d })),
            createQueryBuilder: vi.fn(),
        };
        userRepoMock = {
            findOne: vi.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CollegesService,
                { provide: getRepositoryToken(College), useValue: collegeRepoMock },
                { provide: getRepositoryToken(CollegeSeat), useValue: seatRepoMock },
                { provide: getRepositoryToken(ClosingRank), useValue: closingRankRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                {
                    provide: CoursesService,
                    useValue: { findOrCreate: vi.fn().mockResolvedValue({ id: 'course-1', name: 'UG' }) },
                },
                {
                    provide: SessionsService,
                    useValue: { findOrCreate: vi.fn().mockResolvedValue({ id: 'session-1', name: '2025' }) },
                },
                {
                    provide: CounsellingTypesService,
                    useValue: { findOrCreate: vi.fn().mockResolvedValue({ id: 'ct-1', name: 'All India Quota' }) },
                },
            ],
        }).compile();

        service = module.get<CollegesService>(CollegesService);
    });

    it('creates a college with normalized slug', async () => {
        collegeRepoMock.findOne.mockResolvedValueOnce(null);
        const result = await service.createCollege({
            name: 'Grant Medical College',
            state: 'Maharashtra',
            city: 'Mumbai',
            instituteType: 'GOVT',
        });

        expect(result.slug).toBe('grant-medical-college-maharashtra');
        expect(collegeRepoMock.save).toHaveBeenCalledTimes(1);
    });

    it('scopes findColleges by regular user course from token', async () => {
        const qb: Record<string, ReturnType<typeof vi.fn>> = {
            innerJoinAndSelect: vi.fn(),
            andWhere: vi.fn(),
            orderBy: vi.fn(),
            addOrderBy: vi.fn(),
            skip: vi.fn(),
            take: vi.fn(),
            getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
        };
        qb.innerJoinAndSelect.mockReturnValue(qb);
        qb.andWhere.mockReturnValue(qb);
        qb.orderBy.mockReturnValue(qb);
        qb.addOrderBy.mockReturnValue(qb);
        qb.skip.mockReturnValue(qb);
        qb.take.mockReturnValue(qb);

        userRepoMock.findOne.mockResolvedValueOnce({ id: 'user-1', course: { name: 'UG' } });
        seatRepoMock.createQueryBuilder.mockReturnValueOnce(qb);

        const res = await service.findColleges({ page: 1, limit: 10 }, 'user-1', 'user');

        expect(qb.andWhere).toHaveBeenCalledWith('UPPER(course.name) = UPPER(:scopedCourse)', {
            scopedCourse: 'UG',
        });
        expect(res).toEqual({
            data: [],
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 0,
        });
    });

    it('applies rank scan window when userRank is passed to findCutoffs', async () => {
        const qb: Record<string, ReturnType<typeof vi.fn>> = {
            innerJoinAndSelect: vi.fn(),
            andWhere: vi.fn(),
            orderBy: vi.fn(),
            skip: vi.fn(),
            take: vi.fn(),
            getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
        };
        qb.innerJoinAndSelect.mockReturnValue(qb);
        qb.andWhere.mockReturnValue(qb);
        qb.orderBy.mockReturnValue(qb);
        qb.skip.mockReturnValue(qb);
        qb.take.mockReturnValue(qb);

        closingRankRepoMock.createQueryBuilder.mockReturnValueOnce(qb);

        await service.findCutoffs({ userRank: 10000 });

        expect(qb.andWhere).toHaveBeenCalledWith('cr.closingRank BETWEEN :minScan AND :maxScan', {
            minScan: 5000,
            maxScan: 15000,
        });
    });

    it('imports all populated horizontal rounds (round 1 to round 5) from a single row', async () => {
        collegeRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'college-1', name: 'GMC Mumbai', state: 'Maharashtra' });
        seatRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValue({ id: 'seat-1' });
        closingRankRepoMock.findOne.mockResolvedValue(null);

        const csv = [
            'collegeName,state,instituteType,course,programName,counsellingType,quotaName,annualTuitionFee,session,candidateCategory,round1OpeningRank,round1ClosingRank,round1ClosingScore,round2OpeningRank,round2ClosingRank,round2ClosingScore,round3ClosingRank,round4OpeningRank,round4ClosingRank,round4ClosingScore,round5OpeningRank,round5ClosingRank,round5ClosingScore',
            'GMC Mumbai,Maharashtra,GOVT,UG,MBBS,State Quota,Maharashtra 85%,138300,2025-26,OBC,3200,12450,656,12451,13200,654,,14101,14850,649,14851,15100,647',
        ].join('\n');

        const result = await service.importColleges(Buffer.from(csv), 'colleges.csv');

        expect(result).toEqual({
            totalRows: 1,
            processed: 1,
            skipped: 0,
            errors: [],
        });
        expect(closingRankRepoMock.save).toHaveBeenCalledTimes(4);
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                round: 'ROUND_1',
                candidateCategory: 'OBC',
                openingRank: 3200,
                closingRank: 12450,
                closingScore: 656,
            }),
        );
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                round: 'ROUND_2',
                openingRank: 12451,
                closingRank: 13200,
                closingScore: 654,
            }),
        );
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            3,
            expect.objectContaining({
                round: 'ROUND_4',
                openingRank: 14101,
                closingRank: 14850,
                closingScore: 649,
            }),
        );
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            4,
            expect.objectContaining({
                round: 'ROUND_5',
                openingRank: 14851,
                closingRank: 15100,
                closingScore: 647,
            }),
        );
    });

    it('supports row-level openingRank and closingScore fallback with horizontal rounds', async () => {
        collegeRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'college-1' });
        seatRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValue({ id: 'seat-1' });
        closingRankRepoMock.findOne.mockResolvedValue(null);

        const csv = [
            'collegeName,state,instituteType,course,programName,counsellingType,quotaName,annualTuitionFee,session,candidateCategory,openingRank,closingScore,round1ClosingRank,round2OpeningRank,round2ClosingRank,round2ClosingScore',
            'GMC Mumbai,Maharashtra,GOVT,UG,MBBS,State Quota,Maharashtra 85%,138300,2025-26,OBC,3000,650,12450,12451,13200,648',
        ].join('\n');

        const result = await service.importColleges(Buffer.from(csv), 'fallback.csv');

        expect(result.processed).toBe(1);
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                round: 'ROUND_1',
                openingRank: 3000,
                closingRank: 12450,
                closingScore: 650,
            }),
        );
        expect(closingRankRepoMock.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                round: 'ROUND_2',
                openingRank: 12451,
                closingRank: 13200,
                closingScore: 648,
            }),
        );
    });

    it('supports shorthand Round 1..5 headers with spaces and legacy single-round rows', async () => {
        collegeRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'college-1' })
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'college-1' });
        seatRepoMock.findOne
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'seat-1' })
            .mockResolvedValueOnce({ id: 'seat-1' })
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: 'seat-1' });
        closingRankRepoMock.findOne.mockResolvedValue(null);

        const csvHorizontal = [
            'College Name,State,Institute Type,Course,Program Name,Counselling Type,Quota Name,Annual Tuition Fee,Session,Candidate Category,Round 1,Round 2,Round 3,Round 4,Round 5',
            'AIIMS Delhi,Delhi,AIIMS,UG,MBBS,All India Quota,AIQ 100%,1628,2025-26,GEN,47,51,,,',
        ].join('\n');

        const res1 = await service.importColleges(Buffer.from(csvHorizontal), 'rounds.csv');
        expect(res1.processed).toBe(1);
        expect(closingRankRepoMock.save).toHaveBeenCalledTimes(2);

        const csvLegacy = [
            'collegeName,state,instituteType,course,programName,counsellingType,quotaName,annualTuitionFee,session,round,candidateCategory,closingRank',
            'AIIMS Delhi,Delhi,AIIMS,UG,MBBS,All India Quota,AIQ 100%,1628,2025-26,ROUND_4,GEN,62',
        ].join('\n');

        const res2 = await service.importColleges(Buffer.from(csvLegacy), 'legacy.csv');
        expect(res2.processed).toBe(1);
        expect(closingRankRepoMock.create).toHaveBeenLastCalledWith(
            expect.objectContaining({ round: 'ROUND_4', closingRank: 62 }),
        );
    });

    it('skips rows with invalid round rank or missing session/category before saving', async () => {
        const csv = [
            'collegeName,state,instituteType,course,programName,counsellingType,quotaName,annualTuitionFee,session,candidateCategory,round1ClosingRank,round2ClosingRank',
            'GMC Mumbai,Maharashtra,GOVT,UG,MBBS,State Quota,Maharashtra 85%,138300,2025-26,OBC,1200,abc',
            'MAMC Delhi,Delhi,GOVT,UG,MBBS,All India Quota,AIQ 15%,2445,,GEN,145,',
        ].join('\n');

        const result = await service.importColleges(Buffer.from(csv), 'invalid.csv');

        expect(result.totalRows).toBe(2);
        expect(result.processed).toBe(0);
        expect(result.skipped).toBe(2);
        expect(result.errors).toHaveLength(2);
        expect(collegeRepoMock.save).not.toHaveBeenCalled();
        expect(closingRankRepoMock.save).not.toHaveBeenCalled();
    });

    it('rejects duplicate normalized headers in import parser', async () => {
        const csv = [
            'collegeName,state,instituteType,course,programName,counsellingType,quotaName,annualTuitionFee,Round 1,round1',
            'AIIMS Delhi,Delhi,AIIMS,UG,MBBS,All India Quota,AIQ 100%,1628,47,48',
        ].join('\n');

        await expect(
            parseCollegeImportFile(Buffer.from(csv), 'dup.csv'),
        ).rejects.toThrow(BadRequestException);
    });

    it('imports real colleges-dummy-data.csv with deductionDetails and round displayCount without errors', async () => {
        const collegesBySlug = new Map<string, Record<string, unknown>>();
        const collegesById = new Map<string, Record<string, unknown>>();
        const seats: Array<Record<string, unknown>> = [];

        collegeRepoMock.findOne.mockImplementation(
            async ({ where }: { where: Record<string, unknown> }) => {
                if (typeof where?.id === 'string') {
                    return collegesById.get(where.id) ?? null;
                }
                if (typeof where?.slug === 'string') {
                    return collegesBySlug.get(where.slug) ?? null;
                }
                return null;
            },
        );
        collegeRepoMock.save.mockImplementation(
            async (entity: Record<string, unknown>) => {
                const saved = {
                    id: (entity.id as string) ?? `college-${collegesById.size + 1}`,
                    ...entity,
                };
                collegesById.set(saved.id as string, saved);
                if (typeof saved.slug === 'string') {
                    collegesBySlug.set(saved.slug, saved);
                }
                return saved;
            },
        );
        seatRepoMock.findOne.mockImplementation(
            async ({ where }: { where: Record<string, unknown> }) =>
                seats.find((s) =>
                    Object.entries(where ?? {}).every(([k, v]) => s[k] === v),
                ) ?? null,
        );
        seatRepoMock.save.mockImplementation(
            async (entity: Record<string, unknown>) => {
                const saved = {
                    id: (entity.id as string) ?? `seat-${seats.length + 1}`,
                    ...entity,
                };
                const idx = seats.findIndex((s) => s.id === saved.id);
                if (idx >= 0) seats[idx] = saved;
                else seats.push(saved);
                return saved;
            },
        );
        closingRankRepoMock.findOne.mockResolvedValue(null);

        const csvBuffer = readFileSync(
            join(process.cwd(), 'colleges-dummy-data.csv'),
        );
        const parsedRows = await parseCollegeImportFile(
            csvBuffer,
            'colleges-dummy-data.csv',
        );
        expect(parsedRows.length).toBeGreaterThan(0);

        const result = await service.importColleges(
            csvBuffer,
            'colleges-dummy-data.csv',
        );

        expect(result.errors).toEqual([]);
        expect(result.totalRows).toBe(parsedRows.length);
        expect(result.processed).toBe(parsedRows.length);
        expect(result.skipped).toBe(0);
        expect(seatRepoMock.create).toHaveBeenCalledWith(
            expect.objectContaining({
                deductionDetails: expect.arrayContaining([
                    expect.objectContaining({
                        label: expect.any(String),
                        value: expect.any(String),
                    }),
                ]),
            }),
        );
        expect(closingRankRepoMock.create).toHaveBeenCalledWith(
            expect.objectContaining({
                round: 'ROUND_1',
                displayCount: expect.any(Number),
            }),
        );
    });
});
