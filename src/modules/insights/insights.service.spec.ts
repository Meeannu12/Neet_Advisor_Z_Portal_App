import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HttpException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { InsightsService } from './insights.service.js';
import { SeatAllotment } from './entities/seat-allotment.entity.js';
import { SeatMatrix } from './entities/seat-matrix.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';
import { ChoiceListItem } from '../choice-lists/entities/choice-list-item.entity.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CollegesService } from '../colleges/colleges.service.js';
import { parseCollegeImportFile } from '../colleges/utils/college-import-parser.util.js';
import { parseInsightsImportFile } from './utils/insights-import-parser.util.js';

describe('InsightsService', () => {
    let service: InsightsService;
    let allotmentRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatMatrixRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let closingRankRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let sessionRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let choiceItemRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let ctServiceMock: Record<string, ReturnType<typeof vi.fn>>;

    const sampleSeat = {
        id: 'seat-1',
        counsellingTypeId: 'ct-1',
        programName: 'MBBS',
        quotaName: 'AIQ 100%',
        annualTuitionFee: 1628,
        hostelFee: null,
        hostelFeeDescription: 'Hostel fee varies by room type',
        totalSeats: 125,
        bondYears: 0,
        bondPenalty: null,
        stipendAmount: 95000,
        stipendYear2: 98000,
        stipendYear3: 102000,
        courseType: 'Clinical',
        degreeType: 'MBBS',
        feeRemarks: null,
        stipendRemarks: null,
        bondRemarks: null,
        deductionDetails: null,
        remarks: null,
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
        course: { id: 'course-1', name: 'UG' },
        college: {
            id: 'college-1',
            name: 'AIIMS New Delhi',
            city: 'New Delhi',
            state: 'Delhi',
            instituteType: 'AIIMS',
            bedsCount: 2500,
        },
    };

    beforeEach(async () => {
        allotmentRepoMock = {
            createQueryBuilder: vi.fn(),
            find: vi.fn().mockResolvedValue([]),
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'allot-1', ...d })),
        };
        seatMatrixRepoMock = {
            createQueryBuilder: vi.fn(),
            find: vi.fn().mockResolvedValue([]),
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'matrix-1', ...d })),
        };
        closingRankRepoMock = {
            createQueryBuilder: vi.fn(),
            find: vi.fn().mockResolvedValue([]),
            findOne: vi.fn(),
        };
        seatRepoMock = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
        };
        sessionRepoMock = {
            find: vi.fn().mockResolvedValue([
                { id: 'sess-2025', name: '2025-26', isActive: true },
                { id: 'sess-2026', name: '2026', isActive: true },
            ]),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', courseId: 'course-1' }),
        };
        ctServiceMock = {
            findByIdOrSlugOrThrow: vi.fn().mockResolvedValue({
                id: 'ct-1',
                name: 'All India Quota',
                slug: 'all-india-quota',
            }),
        };

        const choiceQb = {
            innerJoinAndSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            getMany: vi.fn().mockResolvedValue([
                {
                    collegeSeatId: 'seat-1',
                    choiceListId: 'list-1',
                    priorityOrder: 1,
                    choiceList: { title: 'My AIQ List' },
                },
            ]),
        };
        choiceQb.innerJoinAndSelect.mockReturnValue(choiceQb);
        choiceQb.where.mockReturnValue(choiceQb);
        choiceQb.andWhere.mockReturnValue(choiceQb);

        choiceItemRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue(choiceQb),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                InsightsService,
                { provide: getRepositoryToken(SeatAllotment), useValue: allotmentRepoMock },
                { provide: getRepositoryToken(SeatMatrix), useValue: seatMatrixRepoMock },
                { provide: getRepositoryToken(ClosingRank), useValue: closingRankRepoMock },
                { provide: getRepositoryToken(CollegeSeat), useValue: seatRepoMock },
                { provide: getRepositoryToken(Session), useValue: sessionRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                { provide: getRepositoryToken(ChoiceListItem), useValue: choiceItemRepoMock },
                { provide: CounsellingTypesService, useValue: ctServiceMock },
                {
                    provide: SessionsService,
                    useValue: {
                        findOrCreate: vi.fn().mockResolvedValue({ id: 'sess-2026', name: '2026' }),
                    },
                },
                {
                    provide: CollegesService,
                    useValue: {
                        createCollege: vi.fn(),
                        createSeat: vi.fn(),
                    },
                },
            ],
        }).compile();

        service = module.get<InsightsService>(InsightsService);
    });

    const createQb = (manyAndCountResult: [unknown[], number], countResult = 0) => {
        const qb: Record<string, ReturnType<typeof vi.fn>> = {
            innerJoin: vi.fn(),
            innerJoinAndSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            orderBy: vi.fn(),
            addOrderBy: vi.fn(),
            skip: vi.fn(),
            take: vi.fn(),
            getMany: vi.fn().mockResolvedValue(manyAndCountResult[0]),
            getOne: vi.fn().mockResolvedValue(manyAndCountResult[0][0] ?? null),
            getCount: vi.fn().mockResolvedValue(countResult),
            getManyAndCount: vi.fn().mockResolvedValue(manyAndCountResult),
        };
        qb.innerJoin.mockReturnValue(qb);
        qb.innerJoinAndSelect.mockReturnValue(qb);
        qb.where.mockReturnValue(qb);
        qb.andWhere.mockReturnValue(qb);
        qb.orderBy.mockReturnValue(qb);
        qb.addOrderBy.mockReturnValue(qb);
        qb.skip.mockReturnValue(qb);
        qb.take.mockReturnValue(qb);
        return qb;
    };

    it('returns concrete allotments shape with allotmentRanks[], choiceNumber, round.number, and displayCount', async () => {
        const allotmentRow = {
            id: 'allot-1',
            collegeSeatId: 'seat-1',
            collegeSeat: sampleSeat,
            session: { name: '2026' },
            round: 'ROUND_1',
            candidateCategory: 'GEN',
            rankType: 'AIR',
            stateId: null,
            allottedRank: 3,
            choiceNumber: 12,
            vacancies: 2,
            remarks: 'Round 1 allotment',
            updatedAt: new Date('2026-12-10T10:00:00.000Z'),
        };

        const qb = createQb([[allotmentRow], 1]);
        allotmentRepoMock.createQueryBuilder.mockReturnValueOnce(qb);
        closingRankRepoMock.find.mockResolvedValueOnce([
            {
                collegeSeatId: 'seat-1',
                round: 'ROUND_1',
                rankType: 'AIR',
                candidateCategory: 'GEN',
                closingRank: 47,
                displayCount: 1,
                session: { name: '2026' },
            },
        ]);

        const res = await service.getReport(
            'allotments',
            {
                counsellingTypeId: 'ct-1',
                session: '2026',
                states: ['DL'],
                rankType: 'AIR',
                rankMin: 1,
                rankMax: 100,
                page: 1,
                limit: 30,
            },
            'user-1',
            'user',
        );

        expect(res.data.records[0]).toEqual(
            expect.objectContaining({
                id: 'allot-1',
                round: { id: 'ROUND_1', name: 'Round 1', number: 1 },
                course: expect.objectContaining({
                    id: 'MBBS',
                    name: 'MBBS',
                    type: { id: 'CLINICAL', name: 'Clinical' },
                    degreeType: { id: 'MBBS', name: 'MBBS' },
                }),
                allotmentRanks: [{ rankType: 'AIR', value: 3, stateId: null }],
                choiceNumber: 12,
                vacancies: 2,
                fee: expect.objectContaining({
                    hostelFee: null,
                    hostelFeeDescription: 'Hostel fee varies by room type',
                    updatedFor: '2026',
                }),
                closingRanks: [
                    {
                        session: '2026',
                        round: 'ROUND_1',
                        rankType: 'AIR',
                        categoryId: 'GEN',
                        rank: 47,
                        displayCount: 1,
                    },
                ],
            }),
        );
    });

    it('rejects preview counselling IDs, unsupported filters, and invalid session=ALL with structured error', async () => {
        await expect(
            service.getReport(
                'allotments',
                { counsellingTypeId: 'preview:1', session: '2026' },
                'user-1',
            ),
        ).rejects.toThrow(HttpException);

        await expect(
            service.getReport(
                'fees-stipend-bond',
                { counsellingTypeId: 'ct-1', session: '2026', rankMin: 1, rankType: 'AIR' },
                'user-1',
            ),
        ).rejects.toMatchObject({
            response: {
                error: expect.objectContaining({
                    code: 'UNSUPPORTED_FILTER',
                }),
            },
        });

        await expect(
            service.getReport(
                'allotments',
                { counsellingTypeId: 'ct-1', session: 'ALL' },
                'user-1',
            ),
        ).rejects.toMatchObject({
            response: {
                error: expect.objectContaining({
                    code: 'INVALID_SESSION',
                }),
            },
        });
    });

    it('supports closingRank:<session>:<round> sorting with NULLS LAST on closing-ranks', async () => {
        const rows = [
            {
                id: 'cr-null',
                collegeSeatId: 'seat-null',
                collegeSeat: { ...sampleSeat, id: 'seat-null' },
                session: { name: '2026' },
                round: 'ROUND_1',
                candidateCategory: 'GEN',
                rankType: 'AIR',
                closingRank: 200,
                displayCount: null,
                updatedAt: new Date(),
            },
            {
                id: 'cr-low',
                collegeSeatId: 'seat-low',
                collegeSeat: { ...sampleSeat, id: 'seat-low' },
                session: { name: '2026' },
                round: 'ROUND_1',
                candidateCategory: 'GEN',
                rankType: 'AIR',
                closingRank: 45,
                displayCount: 2,
                updatedAt: new Date(),
            },
        ];

        closingRankRepoMock.createQueryBuilder.mockReturnValueOnce(createQb([rows, 2]));
        closingRankRepoMock.find.mockResolvedValueOnce([
            {
                collegeSeatId: 'seat-low',
                round: 'ROUND_1',
                rankType: 'AIR',
                candidateCategory: 'GEN',
                closingRank: 45,
                displayCount: 2,
                session: { name: '2026' },
            },
        ]);

        const res = await service.getReport(
            'closing-ranks',
            {
                counsellingTypeId: 'ct-1',
                session: 'ALL',
                sortBy: 'closingRank:2026:1',
                sortOrder: 'asc',
            },
            'user-1',
            'user',
        );

        expect(res.data.records.map((r) => r.id)).toEqual(['cr-low', 'cr-null']);
    });

    it('maps seat-matrix seats object and supports rankHistorySession filter', async () => {
        const countQb = createQb([[], 0], 1);
        const matrixRow = {
            id: 'mat-1',
            collegeSeatId: 'seat-1',
            collegeSeat: sampleSeat,
            session: { name: '2026' },
            round: 'ROUND_1',
            candidateCategory: 'GEN',
            displayValue: '0+2(VV)',
            totalSeats: 120,
            availableSeats: 8,
            allottedSeats: 112,
            vacancies: 3,
            remarks: null,
            updatedAt: new Date(),
        };
        const matrixQb = createQb([[matrixRow], 1]);
        seatMatrixRepoMock.createQueryBuilder
            .mockReturnValueOnce(countQb)
            .mockReturnValueOnce(matrixQb);

        closingRankRepoMock.find.mockResolvedValueOnce([
            {
                collegeSeatId: 'seat-1',
                round: 'ROUND_1',
                rankType: 'AIR',
                candidateCategory: 'GEN',
                closingRank: 108,
                displayCount: 1,
                session: { name: '2024' },
            },
            {
                collegeSeatId: 'seat-1',
                round: 'ROUND_1',
                rankType: 'AIR',
                candidateCategory: 'GEN',
                closingRank: 98,
                displayCount: 1,
                session: { name: '2026' },
            },
        ]);

        const res = await service.getReport(
            'seat-matrix',
            {
                counsellingTypeId: 'ct-1',
                session: '2026',
                rankHistorySession: '2024',
            },
            'user-1',
            'user',
        );

        expect(res.data.records[0].seats).toEqual({
            displayValue: '0+2(VV)',
            sanctioned: 120,
            available: 8,
            allotted: 112,
            actualVacancies: 3,
        });
        expect(res.data.records[0].closingRanks).toEqual([
            {
                session: '2024',
                round: 'ROUND_1',
                rankType: 'AIR',
                categoryId: 'GEN',
                rank: 108,
                displayCount: 1,
            },
        ]);
    });

    it('returns scoped filter catalog for fees-stipend-bond and supports facet option search', async () => {
        const seatQb = createQb([[sampleSeat], 1]);
        seatRepoMock.createQueryBuilder
            .mockReturnValueOnce(seatQb)
            .mockReturnValueOnce(createQb([[sampleSeat], 1]));

        const res = await service.getFilters(
            { report: 'fees-stipend-bond', counsellingTypeId: 'ct-1', session: '2026' },
            'user-1',
            'user',
        );

        expect(res.data.facets.map((f: { key: string }) => f.key)).toEqual([
            'states',
            'instituteIds',
            'quotas',
            'courseIds',
            'fee',
            'bondYears',
            'beds',
        ]);

        const facetSearch = await service.getFilters(
            {
                report: 'fees-stipend-bond',
                counsellingTypeId: 'ct-1',
                session: '2026',
                facet: 'instituteIds',
                search: 'aiims',
                page: 1,
                limit: 30,
            },
            'user-1',
            'user',
        );

        expect(facetSearch.data).toEqual({
            report: 'fees-stipend-bond',
            counsellingTypeId: 'ct-1',
            session: '2026',
            facet: 'instituteIds',
            page: 1,
            limit: 30,
            hasMore: false,
            options: [{ id: 'college-1', label: 'AIIMS New Delhi' }],
        });
    });

    it('imports allotments with choiceNumber & stateId and seat-matrix with displayValue', async () => {
        seatRepoMock.createQueryBuilder.mockReturnValue(createQb([[sampleSeat], 1]));
        allotmentRepoMock.findOne.mockResolvedValue(null);
        seatMatrixRepoMock.findOne.mockResolvedValue(null);

        const allotmentsCsv = [
            'collegeName,state,course,programName,counsellingType,quotaName,session,round,candidateCategory,rankType,stateId,allottedRank,choiceNumber,vacancies,remarks',
            'AIIMS New Delhi,Delhi,UG,MBBS,All India Quota,AIQ 100%,2026,ROUND_1,GEN,STATE,DL,91,12,2,Top state rank',
        ].join('\n');

        const allotRes = await service.importInsights(
            Buffer.from(allotmentsCsv),
            'allotments.csv',
        );
        expect(allotRes.processed).toBe(1);
        expect(allotmentRepoMock.create).toHaveBeenCalledWith(
            expect.objectContaining({
                rankType: 'STATE',
                stateId: 'DL',
                allottedRank: 91,
                choiceNumber: 12,
            }),
        );

        const matrixCsv = [
            'collegeName,state,course,programName,counsellingType,quotaName,session,round,candidateCategory,displayValue,totalSeats,availableSeats,allottedSeats,vacancies',
            'AIIMS New Delhi,Delhi,UG,MBBS,All India Quota,AIQ 100%,2026,ROUND_1,GEN,0+2(VV),50,2,48,2',
        ].join('\n');

        const matrixRes = await service.importInsights(
            Buffer.from(matrixCsv),
            'seat-matrix.csv',
        );
        expect(matrixRes.processed).toBe(1);
        expect(seatMatrixRepoMock.create).toHaveBeenCalledWith(
            expect.objectContaining({
                displayValue: '0+2(VV)',
                totalSeats: 50,
            }),
        );
    });

    it('parses dummy Insights CSV files and cross-matches every seat tuple with colleges-dummy-data.csv', async () => {
        const collegesBuffer = readFileSync(
            join(process.cwd(), 'colleges-dummy-data.csv'),
        );
        const allotmentsBuffer = readFileSync(
            join(process.cwd(), 'insights-allotments-dummy-data.csv'),
        );
        const seatMatrixBuffer = readFileSync(
            join(process.cwd(), 'insights-seat-matrix-dummy-data.csv'),
        );

        const collegeRows = await parseCollegeImportFile(
            collegesBuffer,
            'colleges-dummy-data.csv',
        );
        const collegeSeatKeys = new Set(
            collegeRows.map((row) =>
                [
                    row.data.collegename,
                    row.data.state,
                    row.data.course,
                    row.data.programname,
                    row.data.counsellingtype,
                    row.data.quotaname,
                ]
                    .map((v) => v.trim().toLowerCase())
                    .join('||'),
            ),
        );

        const allotmentsParsed = await parseInsightsImportFile(
            allotmentsBuffer,
            'insights-allotments-dummy-data.csv',
        );
        expect(allotmentsParsed.type).toBe('allotments');
        expect(allotmentsParsed.rows.length).toBeGreaterThan(0);

        const seatMatrixParsed = await parseInsightsImportFile(
            seatMatrixBuffer,
            'insights-seat-matrix-dummy-data.csv',
        );
        expect(seatMatrixParsed.type).toBe('seat-matrix');
        expect(seatMatrixParsed.rows.length).toBeGreaterThan(0);

        for (const row of [...allotmentsParsed.rows, ...seatMatrixParsed.rows]) {
            const key = [
                row.data.collegename,
                row.data.state,
                row.data.course,
                row.data.programname,
                row.data.counsellingtype,
                row.data.quotaname,
            ]
                .map((v) => v.trim().toLowerCase())
                .join('||');
            expect(collegeSeatKeys.has(key)).toBe(true);
        }

        seatRepoMock.createQueryBuilder.mockReturnValue(createQb([[sampleSeat], 1]));
        allotmentRepoMock.findOne.mockResolvedValue(null);
        seatMatrixRepoMock.findOne.mockResolvedValue(null);

        const allotResult = await service.importInsights(
            allotmentsBuffer,
            'insights-allotments-dummy-data.csv',
        );
        expect(allotResult.errors).toEqual([]);
        expect(allotResult.skipped).toBe(0);
        expect(allotResult.processed).toBe(allotmentsParsed.rows.length);

        const matrixResult = await service.importInsights(
            seatMatrixBuffer,
            'insights-seat-matrix-dummy-data.csv',
        );
        expect(matrixResult.errors).toEqual([]);
        expect(matrixResult.skipped).toBe(0);
        expect(matrixResult.processed).toBe(seatMatrixParsed.rows.length);
    });
});
