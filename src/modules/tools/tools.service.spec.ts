import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UnprocessableEntityException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { AllotmentMappingService } from './services/allotment-mapping.service.js';
import { RankScanService } from './services/rank-scan.service.js';
import { SeatIncreasesService } from './services/seat-increases.service.js';
import { MeritListsService } from './services/merit-lists.service.js';
import { ToolSavedFiltersService } from './services/tool-saved-filters.service.js';
import { CandidateAllotment } from './entities/candidate-allotment.entity.js';
import { SeatIncrease } from './entities/seat-increase.entity.js';
import { MeritListEntry } from './entities/merit-list-entry.entity.js';
import { ToolSavedFilter, ToolSavedFilterType } from './entities/tool-saved-filter.entity.js';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CoursesService } from '../courses/courses.service.js';
import { parseToolsImportFile } from './utils/tools-import-parser.util.js';

describe('Tools Module Services', () => {
    let allotmentMappingService: AllotmentMappingService;
    let rankScanService: RankScanService;
    let seatIncreasesService: SeatIncreasesService;
    let meritListsService: MeritListsService;
    let savedFiltersService: ToolSavedFiltersService;

    let allotmentRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatIncreaseRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let meritRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let savedFilterRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let ctRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let collegeRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    const ctAiq = {
        id: 'ct-aiq',
        name: 'All India Counseling - PG Medical',
        slug: 'all-india-pg',
        isActive: true,
    };

    const ctDelhi = {
        id: 'ct-delhi',
        name: 'Delhi PG Counselling',
        slug: 'delhi-pg',
        isActive: true,
    };

    const sampleAllotments = [
        {
            id: 'allot-1',
            counsellingTypeId: 'ct-aiq',
            counsellingType: ctAiq,
            sessionId: 'sess-2026',
            session: { id: 'sess-2026', name: '2026' },
            courseId: 'course-pg',
            collegeId: 'inst-rml',
            college: null,
            collegeSeatId: 'seat-med',
            collegeSeat: null,
            candidateKey: 'cand_001',
            round: '1',
            aiRank: 1,
            stateRank: null,
            quotaName: 'AIQ',
            categoryName: 'GEN',
            instituteName: 'ABVIMS (Dr RML Hosp), Delhi',
            state: 'Delhi',
            instituteType: 'GOVT',
            programName: 'General Medicine',
            courseType: 'Clinical',
            degreeType: 'MD',
            admitted: false,
            admissionStatus: 'Not Admitted',
            joinedStatus: 'Not joined',
            isUnallottedMeritCandidate: false,
            isPublished: true,
        },
        {
            id: 'allot-2',
            counsellingTypeId: 'ct-aiq',
            counsellingType: ctAiq,
            sessionId: 'sess-2026',
            session: { id: 'sess-2026', name: '2026' },
            courseId: 'course-pg',
            collegeId: 'inst-rml',
            college: null,
            collegeSeatId: 'seat-med',
            collegeSeat: null,
            candidateKey: 'cand_001',
            round: '2',
            aiRank: 1,
            stateRank: 1,
            quotaName: 'AIQ',
            categoryName: 'GEN',
            instituteName: 'ABVIMS (Dr RML Hosp), Delhi',
            state: 'Delhi',
            instituteType: 'GOVT',
            programName: 'General Medicine',
            courseType: 'Clinical',
            degreeType: 'MD',
            admitted: true,
            admissionStatus: 'Admitted',
            joinedStatus: 'Joined',
            isUnallottedMeritCandidate: false,
            isPublished: true,
        },
    ];

    const createQb = (items: unknown[]) => ({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        innerJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue(items),
    });

    beforeEach(async () => {
        allotmentRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue(createQb(sampleAllotments)),
            find: vi.fn().mockResolvedValue(sampleAllotments),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'allot-new', ...d })),
        };
        seatIncreaseRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue(
                createQb([
                    {
                        id: 'si-1',
                        sessionId: 'sess-2026',
                        session: { id: 'sess-2026', name: '2026' },
                        courseId: 'course-pg',
                        collegeId: 'inst-ajims',
                        college: null,
                        collegeSeatId: 'seat-em',
                        collegeSeat: null,
                        state: 'Karnataka',
                        instituteName:
                            'AJ Institute of Medical Sciences & Research Centre, Mangalore',
                        instituteShortName: 'AJIMS, Mangalore',
                        instituteType: 'PRIVATE',
                        programName: 'MD Emergency Medicine',
                        courseType: 'Clinical',
                        degreeType: 'MD',
                        fromSeats: 3,
                        toSeats: 6,
                        increase: 3,
                        remarks: 'Increase in Seats in 2026 session',
                        isPublished: true,
                    },
                ]),
            ),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'si-new', ...d })),
        };
        meritRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue(
                createQb([
                    {
                        id: 'ml-1',
                        counsellingTypeId: 'ct-aiq',
                        counsellingType: ctAiq,
                        sessionId: 'sess-2026',
                        session: { id: 'sess-2026', name: '2026' },
                        courseId: 'course-pg',
                        listType: 'in-service',
                        listTypeName: 'In-Service Merit List',
                        round: '1',
                        serialNumber: 1,
                        rollNumber: '26661014114',
                        marks: 494.0,
                        allIndiaRank: 13561,
                        stateRank: 1,
                        categories: ['BCA-FEM'],
                        isPublished: true,
                    },
                ]),
            ),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'ml-new', ...d })),
        };
        savedFilterRepoMock = {
            find: vi.fn().mockResolvedValue([]),
            findOne: vi.fn(),
            create: vi.fn((d) => ({
                id: 'sf-1',
                createdAt: new Date('2026-12-14T10:00:00Z'),
                updatedAt: new Date('2026-12-14T10:00:00Z'),
                ...d,
            })),
            save: vi.fn(async (d) => d),
            delete: vi.fn().mockResolvedValue({ affected: 1 }),
        };
        ctRepoMock = {
            findOne: vi.fn().mockResolvedValue(ctAiq),
        };
        collegeRepoMock = {
            findOne: vi.fn().mockResolvedValue(null),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', courseId: 'course-pg' }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AllotmentMappingService,
                RankScanService,
                SeatIncreasesService,
                MeritListsService,
                ToolSavedFiltersService,
                {
                    provide: getRepositoryToken(CandidateAllotment),
                    useValue: allotmentRepoMock,
                },
                { provide: getRepositoryToken(SeatIncrease), useValue: seatIncreaseRepoMock },
                { provide: getRepositoryToken(MeritListEntry), useValue: meritRepoMock },
                {
                    provide: getRepositoryToken(ToolSavedFilter),
                    useValue: savedFilterRepoMock,
                },
                { provide: getRepositoryToken(CounsellingType), useValue: ctRepoMock },
                { provide: getRepositoryToken(College), useValue: collegeRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                {
                    provide: CounsellingTypesService,
                    useValue: { findOrCreate: vi.fn().mockResolvedValue(ctDelhi) },
                },
                {
                    provide: SessionsService,
                    useValue: {
                        findOrCreate: vi
                            .fn()
                            .mockResolvedValue({ id: 'sess-2026', name: '2026' }),
                    },
                },
                {
                    provide: CoursesService,
                    useValue: {
                        findOrCreate: vi
                            .fn()
                            .mockResolvedValue({ id: 'course-pg', name: 'PG' }),
                    },
                },
            ],
        }).compile();

        allotmentMappingService = module.get(AllotmentMappingService);
        rankScanService = module.get(RankScanService);
        seatIncreasesService = module.get(SeatIncreasesService);
        meritListsService = module.get(MeritListsService);
        savedFiltersService = module.get(ToolSavedFiltersService);
    });

    it('returns allotment mapping options and records with cross-round mappings', async () => {
        const opts = await allotmentMappingService.getOptions(
            { counsellingTypeId: 'all-india-pg', includeFilters: true },
            'user-1',
            'user',
        );
        expect(opts.data.sessions).toEqual([
            { year: 2026, rounds: [1, 2], meritListPublished: true },
        ]);

        const res = await allotmentMappingService.getMappings(
            { counsellingTypeId: 'all-india-pg', session: 2026, round: '1' },
            'user-1',
            'user',
        );
        expect(res.data.total).toBe(1);
        expect(res.data.records[0].mappings).toHaveLength(1);
        expect(res.data.records[0].mappings[0]).toMatchObject({
            round: 2,
            rank: 1,
            admitted: true,
        });
    });

    it('filters rank scan records and aggregates seat increases', async () => {
        const rankRes = await rankScanService.getRecords(
            { session: 2026, rounds: ['2'], joinedStatuses: ['Joined'] },
            'user-1',
            'user',
        );
        expect(rankRes.data.total).toBe(1);
        expect(rankRes.data.records[0]).toMatchObject({
            aiRank: 1,
            stateRank: 1,
            round: '2',
            joinedStatus: 'Joined',
        });

        const siRes = await seatIncreasesService.getRecords(
            { session: 2026, states: ['karnataka'] },
            'user-1',
            'user',
        );
        expect(siRes.data.total).toBe(1);
        expect(siRes.data.totalSeatIncrease).toBe(3);
        expect(siRes.data.records[0].increase).toBe(3);
    });

    it('validates published merit list combinations and handles saved filters', async () => {
        const list = await meritListsService.getRecords(
            {
                counsellingId: 'all-india-pg',
                listType: 'in-service',
                session: 2026,
                round: '1',
                categories: ['BCA-FEM'],
                categoryMatch: 'all',
            },
            'user-1',
            'user',
        );
        expect(list.data.total).toBe(1);
        expect(list.data.records[0].marks).toBe(494.0);

        await expect(
            meritListsService.getRecords(
                {
                    counsellingId: 'all-india-pg',
                    listType: 'in-service',
                    session: 2026,
                    round: '9',
                },
                'user-1',
                'user',
            ),
        ).rejects.toThrow(UnprocessableEntityException);

        const created = await savedFiltersService.create(
            'user-1',
            ToolSavedFilterType.ALLOTMENT_MAPPING,
            { name: 'Delhi General Medicine', filters: { states: ['Delhi'] } },
        );
        expect(created.data.name).toBe('Delhi General Medicine');
    });

    it('parses all 3 Tools dummy CSV files cleanly through tools-import-parser and importers', async () => {
        const allotCsv = readFileSync(
            join(process.cwd(), 'tools-allotments-dummy-data.csv'),
        );
        const siCsv = readFileSync(
            join(process.cwd(), 'tools-seat-increases-dummy-data.csv'),
        );
        const mlCsv = readFileSync(
            join(process.cwd(), 'tools-merit-list-dummy-data.csv'),
        );

        const allotParsed = await parseToolsImportFile(
            allotCsv,
            'tools-allotments-dummy-data.csv',
            'allotment-mapping',
        );
        const siParsed = await parseToolsImportFile(
            siCsv,
            'tools-seat-increases-dummy-data.csv',
            'seat-increases',
        );
        const mlParsed = await parseToolsImportFile(
            mlCsv,
            'tools-merit-list-dummy-data.csv',
            'merit-lists',
        );

        expect(allotParsed.length).toBeGreaterThan(0);
        expect(siParsed.length).toBeGreaterThan(0);
        expect(mlParsed.length).toBeGreaterThan(0);

        const allotRes = await allotmentMappingService.importAllotments(
            allotCsv,
            'tools-allotments-dummy-data.csv',
        );
        expect(allotRes.skipped).toBe(0);
        expect(allotRes.processed).toBe(allotParsed.length);

        const siRes = await seatIncreasesService.importSeatIncreases(
            siCsv,
            'tools-seat-increases-dummy-data.csv',
        );
        expect(siRes.skipped).toBe(0);
        expect(siRes.processed).toBe(siParsed.length);

        const mlRes = await meritListsService.importMeritList(
            mlCsv,
            'tools-merit-list-dummy-data.csv',
        );
        expect(mlRes.skipped).toBe(0);
        expect(mlRes.processed).toBe(mlParsed.length);
    });
});
