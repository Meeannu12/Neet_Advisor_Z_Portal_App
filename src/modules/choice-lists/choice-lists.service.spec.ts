import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ChoiceListsService } from './choice-lists.service.js';
import { ChoiceList } from './entities/choice-list.entity.js';
import { ChoiceListItem } from './entities/choice-list-item.entity.js';
import { ChoiceItemErrorReport } from './entities/choice-item-error-report.entity.js';
import { ChoiceListFilterPreset } from './entities/choice-list-filter-preset.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import {
    computeChanceTag,
    isSeatEligibleForCriteria,
} from './utils/choice-list-chance.util.js';

describe('ChoiceListsService & helpers', () => {
    let service: ChoiceListsService;
    let choiceListRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let itemRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let seatRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let closingRankRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let errorReportRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let filterPresetRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let sessionRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let ctRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let managerMock: {
        delete: ReturnType<typeof vi.fn>;
        getRepository: ReturnType<typeof vi.fn>;
    };

    beforeEach(async () => {
        choiceListRepoMock = {
            find: vi.fn(),
            findOne: vi.fn(),
            update: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'list-1', ...d })),
        };
        itemRepoMock = {
            find: vi.fn(),
            findOne: vi.fn(),
            delete: vi.fn(),
            update: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => d),
        };
        seatRepoMock = {
            find: vi.fn(),
            createQueryBuilder: vi.fn(),
        };
        closingRankRepoMock = {
            find: vi.fn(),
            createQueryBuilder: vi.fn(),
        };
        userRepoMock = {
            findOne: vi.fn(),
        };
        errorReportRepoMock = {
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'report-1', ...d })),
        };
        filterPresetRepoMock = {
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'preset-1', ...d })),
        };
        sessionRepoMock = {
            find: vi.fn().mockResolvedValue([{ id: 'session-1', name: '2025-26', isActive: true }]),
        };
        ctRepoMock = {
            findOne: vi.fn(),
        };

        managerMock = {
            delete: vi.fn(),
            getRepository: vi.fn((entity: unknown) => {
                if (entity === ChoiceList) return choiceListRepoMock;
                return itemRepoMock;
            }),
        };

        const dataSourceMock = {
            transaction: vi.fn(async (cb: (m: typeof managerMock) => Promise<unknown>) =>
                cb(managerMock),
            ),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ChoiceListsService,
                { provide: getRepositoryToken(ChoiceList), useValue: choiceListRepoMock },
                { provide: getRepositoryToken(ChoiceListItem), useValue: itemRepoMock },
                { provide: getRepositoryToken(CollegeSeat), useValue: seatRepoMock },
                { provide: getRepositoryToken(ClosingRank), useValue: closingRankRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                { provide: getRepositoryToken(ChoiceItemErrorReport), useValue: errorReportRepoMock },
                { provide: getRepositoryToken(ChoiceListFilterPreset), useValue: filterPresetRepoMock },
                { provide: getRepositoryToken(Session), useValue: sessionRepoMock },
                { provide: getRepositoryToken(CounsellingType), useValue: ctRepoMock },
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
                    useValue: {
                        findOrCreate: vi.fn().mockResolvedValue({ id: 'ct-1', name: 'All India Quota' }),
                        findByIdOrSlugOrThrow: vi.fn().mockResolvedValue({ id: 'ct-1', name: 'All India Quota' }),
                    },
                },
                { provide: DataSource, useValue: dataSourceMock },
            ],
        }).compile();

        service = module.get<ChoiceListsService>(ChoiceListsService);
    });

    it('computes DREAM, REALISTIC, SAFE, and UNKNOWN chance tags accurately', () => {
        expect(computeChanceTag(10000, 7500)).toBe('DREAM');
        expect(computeChanceTag(10000, 10500)).toBe('REALISTIC');
        expect(computeChanceTag(10000, 15000)).toBe('SAFE');
        expect(computeChanceTag(10000, null)).toBe('UNKNOWN');
    });

    it('enforces budget and domicile eligibility rules', () => {
        expect(
            isSeatEligibleForCriteria(
                {
                    annualTuitionFee: 100000,
                    isOpenState: false,
                    collegeState: 'Maharashtra',
                    counsellingTypeSlug: 'state-quota',
                },
                { domicileState: 'Maharashtra', maxAnnualBudget: 200000 },
            ),
        ).toBe(true);

        expect(
            isSeatEligibleForCriteria(
                {
                    annualTuitionFee: 100000,
                    isOpenState: false,
                    collegeState: 'Karnataka',
                    counsellingTypeSlug: 'state-quota',
                },
                { domicileState: 'Maharashtra', maxAnnualBudget: 200000 },
            ),
        ).toBe(false);

        expect(
            isSeatEligibleForCriteria(
                {
                    annualTuitionFee: 100000,
                    isOpenState: false,
                    collegeState: 'Delhi',
                    counsellingTypeSlug: 'all-india-quota',
                },
                { domicileState: 'Maharashtra', maxAnnualBudget: 200000 },
            ),
        ).toBe(true);
    });

    it('saves choice list atomically with incremented version for cross-device sync', async () => {
        choiceListRepoMock.findOne
            .mockResolvedValueOnce({
                id: 'list-1',
                userId: 'user-1',
                title: 'Old Title',
                courseId: 'course-1',
                sessionId: 'session-1',
                round: 'ROUND_1',
                neetRank: 12000,
                candidateCategory: 'OBC',
                domicileState: 'Maharashtra',
                maxAnnualBudget: 500000,
                status: 'DRAFT',
                version: 1,
            })
            .mockResolvedValueOnce({
                id: 'list-1',
                userId: 'user-1',
                createdByAdvisorId: null,
                title: 'AIQ Round 1 Saved',
                course: { name: 'UG' },
                session: { name: '2025' },
                counsellingType: null,
                sessionId: 'session-1',
                round: 'ROUND_1',
                neetRank: 12000,
                candidateCategory: 'OBC',
                domicileState: 'Maharashtra',
                maxAnnualBudget: 500000,
                status: 'SAVED',
                version: 2,
                lastSavedAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
                items: [
                    {
                        id: 'item-1',
                        collegeSeatId: 'seat-1',
                        priorityOrder: 1,
                        chanceTag: 'REALISTIC',
                        notes: 'Top pick',
                        collegeSeat: {
                            id: 'seat-1',
                            programName: 'MBBS',
                            quotaName: 'AIQ 15%',
                            annualTuitionFee: 50000,
                            bondYears: 1,
                            stipendAmount: null,
                            counsellingType: { name: 'All India Quota' },
                            college: {
                                id: 'college-1',
                                name: 'GMC Mumbai',
                                state: 'Maharashtra',
                                city: 'Mumbai',
                                instituteType: 'GOVT',
                            },
                        },
                    },
                ],
            });

        seatRepoMock.find.mockResolvedValueOnce([{ id: 'seat-1', courseId: 'course-1', isActive: true }]);
        closingRankRepoMock.find
            .mockResolvedValueOnce([{ collegeSeatId: 'seat-1', closingRank: 12500 }])
            .mockResolvedValueOnce([{ collegeSeatId: 'seat-1', openingRank: 8000, closingRank: 12500 }]);

        const result = await service.save('list-1', 'user-1', 'user', {
            title: 'AIQ Round 1 Saved',
            version: 1,
            items: [{ collegeSeatId: 'seat-1', priorityOrder: 1, notes: 'Top pick' }],
        });

        expect(choiceListRepoMock.update).toHaveBeenCalledWith(
            { id: 'list-1' },
            expect.objectContaining({
                title: 'AIQ Round 1 Saved',
                status: 'SAVED',
                version: 2,
            }),
        );
        expect(result.version).toBe(2);
        expect(result.status).toBe('SAVED');
        expect(result.items[0].chanceTag).toBe('REALISTIC');
    });

    it('throws ConflictException when saving with stale version from another device', async () => {
        choiceListRepoMock.findOne.mockResolvedValueOnce({
            id: 'list-1',
            userId: 'user-1',
            status: 'SAVED',
            version: 3,
        });

        await expect(
            service.save('list-1', 'user-1', 'user', {
                version: 2,
                items: [],
            }),
        ).rejects.toThrow(ConflictException);
    });

    it('exports saved choice list to an xlsx buffer', async () => {
        choiceListRepoMock.findOne
            .mockResolvedValueOnce({
                id: 'list-1',
                userId: 'user-1',
                status: 'SAVED',
            })
            .mockResolvedValueOnce({
                id: 'list-1',
                userId: 'user-1',
                createdByAdvisorId: null,
                title: 'My Export List',
                course: { name: 'UG' },
                session: { name: '2025' },
                counsellingType: null,
                sessionId: 'session-1',
                round: 'ROUND_1',
                neetRank: 12000,
                candidateCategory: 'GEN',
                domicileState: 'Delhi',
                maxAnnualBudget: null,
                status: 'SAVED',
                version: 1,
                lastSavedAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
                items: [],
            });

        const exported = await service.exportExcel('list-1', 'user-1', 'user');
        expect(exported.fileName).toBe('my-export-list.xlsx');
        expect(Buffer.isBuffer(exported.buffer)).toBe(true);
        expect(exported.buffer.byteLength).toBeGreaterThan(0);
    });

    it('creates an empty Custom draft without rank, category, or session', async () => {
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-1',
            state: 'Delhi',
            course: { id: 'course-1', name: 'PG' },
        });
        ctRepoMock.findOne.mockResolvedValueOnce({
            id: '550e8400-e29b-41d4-a716-446655440000',
            name: 'All India Quota',
        });
        choiceListRepoMock.findOne.mockResolvedValueOnce({
            id: 'list-1',
            userId: 'user-1',
            createdByAdvisorId: null,
            title: 'Custom Draft',
            course: { name: 'PG' },
            session: { name: '2025-26' },
            counsellingTypeId: '550e8400-e29b-41d4-a716-446655440000',
            counsellingType: { name: 'All India Quota' },
            round: 'ROUND_1',
            neetRank: null,
            rankType: 'AIR',
            candidateCategory: null,
            domicileState: 'Delhi',
            maxAnnualBudget: null,
            status: 'DRAFT',
            version: 1,
            lastSavedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [],
        });

        const created = await service.create('user-1', 'user', {
            title: 'Custom Draft',
            counsellingTypeId: '550e8400-e29b-41d4-a716-446655440000',
        });

        expect(choiceListRepoMock.create).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'Custom Draft',
                neetRank: null,
                candidateCategory: null,
                status: 'DRAFT',
            }),
        );
        expect(created.status).toBe('DRAFT');
        expect(created.items).toEqual([]);
    });

    it('autoGenerates with full preference snapshot and returns empty items when zero seats match', async () => {
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-1',
            state: 'Maharashtra',
            course: { id: 'course-1', name: 'PG' },
        });
        userRepoMock.findOne.mockResolvedValueOnce({
            id: 'user-1',
            state: 'Maharashtra',
            course: { id: 'course-1', name: 'PG' },
        });
        ctRepoMock.findOne.mockResolvedValue({
            id: '550e8400-e29b-41d4-a716-446655440000',
            name: 'All India Counseling - PG Medical',
        });

        const qb = {
            innerJoinAndSelect: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
            orderBy: vi.fn(),
            getMany: vi.fn().mockResolvedValue([]),
        };
        qb.innerJoinAndSelect.mockReturnValue(qb);
        qb.where.mockReturnValue(qb);
        qb.andWhere.mockReturnValue(qb);
        qb.orderBy.mockReturnValue(qb);
        closingRankRepoMock.createQueryBuilder.mockReturnValueOnce(qb);

        choiceListRepoMock.findOne.mockResolvedValueOnce({
            id: 'list-1',
            userId: 'user-1',
            createdByAdvisorId: null,
            title: 'My PG choice list',
            course: { name: 'PG' },
            session: { name: '2025-26' },
            counsellingTypeId: '550e8400-e29b-41d4-a716-446655440000',
            counsellingType: { name: 'All India Counseling - PG Medical' },
            round: 'ROUND_1',
            neetRank: 66,
            rankType: 'AIR',
            candidateCategory: 'GEN',
            domicileState: 'Maharashtra',
            maxAnnualBudget: null,
            status: 'SAVED',
            version: 1,
            lastSavedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [],
        });

        const result = await service.autoGenerate('user-1', 'user', {
            title: 'My PG choice list',
            counsellingTypeId: '550e8400-e29b-41d4-a716-446655440000',
            session: '2026',
            neetRank: 66,
            rankType: 'AIR',
            courses: ['DNB Anaesthesiology'],
            instituteTypes: ['GOVERNMENT', 'DEEMED'],
            instituteStates: ['Meghalaya'],
            quotas: ['DNB Post MBBS'],
            candidateCategory: 'GEN',
        });

        expect(qb.andWhere).toHaveBeenCalledWith(
            'UPPER(college.instituteType) IN (:...selectedInstituteTypes)',
            { selectedInstituteTypes: ['GOVT', 'DEEMED'] },
        );
        expect(result.data.list.status).toBe('SAVED');
        expect(result.data.items).toEqual([]);
    });

    it('updates userChanceTag, returns filter options, exports CSV/PDF, and submits error report', async () => {
        const detailedList = {
            id: 'list-1',
            userId: 'user-1',
            createdByAdvisorId: null,
            title: 'My Export List',
            course: { name: 'UG' },
            session: { name: '2025-26' },
            counsellingTypeId: 'ct-1',
            counsellingType: { name: 'All India Quota' },
            sessionId: 'session-1',
            round: 'ROUND_1',
            neetRank: 12000,
            rankType: 'AIR',
            candidateCategory: 'GEN',
            domicileState: 'Delhi',
            maxAnnualBudget: null,
            status: 'SAVED',
            version: 2,
            lastSavedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [
                {
                    id: 'item-1',
                    collegeSeatId: 'seat-1',
                    priorityOrder: 1,
                    chanceTag: 'REALISTIC',
                    userChanceTag: 'SAFE',
                    notes: null,
                    collegeSeat: {
                        id: 'seat-1',
                        programName: 'MBBS',
                        counsellingTypeId: 'ct-1',
                        quotaName: 'AIQ 15%',
                        annualTuitionFee: 50000,
                        bondYears: 1,
                        bondPenalty: '500000',
                        stipendAmount: null,
                        course: { name: 'UG' },
                        counsellingType: { name: 'All India Quota' },
                        college: {
                            id: 'college-1',
                            name: 'GMC Mumbai',
                            state: 'Maharashtra',
                            city: 'Mumbai',
                            instituteType: 'GOVT',
                            bedsCount: 1450,
                        },
                    },
                },
            ],
        };

        // updateItem
        choiceListRepoMock.findOne
            .mockResolvedValueOnce(detailedList)
            .mockResolvedValueOnce(detailedList);
        itemRepoMock.findOne.mockResolvedValueOnce({
            id: 'item-1',
            choiceListId: 'list-1',
            collegeSeatId: 'seat-1',
        });
        closingRankRepoMock.find.mockResolvedValue([
            {
                collegeSeatId: 'seat-1',
                sessionId: 'session-1',
                round: 'ROUND_1',
                candidateCategory: 'GEN',
                openingRank: 1000,
                closingRank: 12500,
                closingScore: 655,
                session: { name: '2025-26' },
            },
        ]);

        const updatedItemRes = await service.updateItem('list-1', 'item-1', 'user-1', 'user', {
            userChanceTag: 'SAFE',
        });
        expect(updatedItemRes.data?.userChanceTag).toBe('SAFE');
        expect(updatedItemRes.data?.closingRanks).toHaveLength(1);

        // getFilterOptions
        choiceListRepoMock.findOne
            .mockResolvedValueOnce(detailedList)
            .mockResolvedValueOnce(detailedList);
        const filterOptions = await service.getFilterOptions('list-1', 'user-1', 'user');
        expect(filterOptions.data.ranges).toEqual({
            bedsCount: { min: 1450, max: 1450 },
            annualTuitionFee: { min: 50000, max: 50000 },
            bondYears: { min: 1, max: 1 },
            bondPenalty: { min: 500000, max: 500000 },
        });

        // exportChoiceList CSV & PDF
        choiceListRepoMock.findOne
            .mockResolvedValueOnce(detailedList)
            .mockResolvedValueOnce(detailedList)
            .mockResolvedValueOnce(detailedList)
            .mockResolvedValueOnce(detailedList);

        const csvExport = await service.exportChoiceList('list-1', 'user-1', 'user', 'csv');
        expect(csvExport.contentType).toBe('text/csv; charset=utf-8');
        expect(csvExport.buffer.toString('utf8')).toContain('GMC Mumbai');

        const pdfExport = await service.exportChoiceList('list-1', 'user-1', 'user', 'pdf');
        expect(pdfExport.contentType).toBe('application/pdf');
        const pdfText = pdfExport.buffer.toString('utf8');
        expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
        expect(pdfText.trim().endsWith('%%EOF')).toBe(true);

        // reportItemError
        choiceListRepoMock.findOne.mockResolvedValueOnce(detailedList);
        itemRepoMock.findOne.mockResolvedValueOnce({
            id: 'item-1',
            choiceListId: 'list-1',
            collegeSeatId: 'seat-1',
        });
        const report = await service.reportItemError('list-1', 'item-1', 'user-1', 'user', {
            category: 'Fee mismatch',
            message: 'Annual fee updated to 138300',
        });
        expect(report.data).toEqual(
            expect.objectContaining({
                collegeSeatId: 'seat-1',
                status: 'pending',
            }),
        );
    });
});
