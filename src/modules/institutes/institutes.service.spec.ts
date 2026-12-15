import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { InstitutesService } from './institutes.service.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { RankType } from '../colleges/constants/counselling.constants.js';

describe('InstitutesService', () => {
    let service: InstitutesService;
    let collegeRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    const sampleCollege = {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Rangaraya Medical College, Kakinada',
        shortName: 'RMC Kakinada',
        slug: 'rangaraya-medical-college-andhra-pradesh',
        state: 'Andhra Pradesh',
        city: 'Kakinada',
        instituteType: 'GOVT',
        managementType: 'state_authority',
        localDistinction: 'AU Local',
        bedsCount: 1450,
        universityId: '22222222-2222-4222-8222-222222222222',
        universityName: 'NTR University of Health Sciences, Vijayawada',
        university: {
            id: '22222222-2222-4222-8222-222222222222',
            name: 'NTR University of Health Sciences, Vijayawada',
        },
        isActive: true,
        seats: [
            {
                id: '33333333-3333-4333-8333-333333333331',
                programName: 'MD Anaesthesiology',
                quotaName: 'AIQ',
                annualTuitionFee: 30000,
                hostelFee: 10000,
                hostelFeeMin: 10000,
                hostelFeeMax: 25000,
                hostelFeePeriod: 'YEAR',
                hostelFeeDescription: 'Rs. 10,000 to Rs. 25,000 p.a.',
                bondYears: 0,
                bondPenalty: '0',
                stipendAmount: 63864,
                stipendYear2: 64604,
                stipendYear3: 68005,
                courseType: 'CLINICAL',
                degreeType: 'Degree',
                durationYears: 3,
                feeUpdatedFor: 2026,
                bondUpdatedFor: 2026,
                stipendUpdatedFor: 2026,
                feeRemarks: 'Mode of Payment: DD / Challan.',
                bondRemarks: 'No bond notified.',
                stipendRemarks: '-',
                deductionDetails: [
                    { label: 'Seat Leaving Penalty', value: 'Rs. 3 Lakhs + stipend' },
                ],
                isActive: true,
                course: { id: 'course-pg', name: 'PG' },
                counsellingTypeId: 'ct-aiq',
                counsellingType: { id: 'ct-aiq', name: 'All India Counseling - PG Medical' },
                closingRanks: [
                    {
                        session: { id: 's-2024', name: '2024' },
                        round: 'ROUND_1',
                        candidateCategory: 'GEN',
                        rankType: RankType.AIR,
                        closingRank: 15799,
                        displayCount: 4,
                    },
                    {
                        session: { id: 's-2024', name: '2024' },
                        round: 'ROUND_1',
                        candidateCategory: 'GEN',
                        rankType: RankType.STATE,
                        closingRank: 15799,
                        displayCount: 4,
                    },
                ],
            },
            {
                id: '33333333-3333-4333-8333-333333333332',
                programName: 'MD Hospital Administration',
                quotaName: 'AIQ',
                annualTuitionFee: 54700,
                hostelFee: null,
                hostelFeeMin: null,
                hostelFeeMax: null,
                hostelFeePeriod: null,
                hostelFeeDescription: null,
                bondYears: 0,
                bondPenalty: '0',
                stipendAmount: 63864,
                stipendYear2: null,
                stipendYear3: null,
                courseType: 'NON_CLINICAL',
                degreeType: 'Degree',
                durationYears: 3,
                feeUpdatedFor: 2026,
                bondUpdatedFor: 2026,
                stipendUpdatedFor: 2026,
                deductionDetails: null,
                isActive: true,
                course: { id: 'course-pg', name: 'PG' },
                counsellingTypeId: 'ct-aiq',
                counsellingType: { id: 'ct-aiq', name: 'All India Counseling - PG Medical' },
                closingRanks: [],
            },
        ],
    };

    const createCollegeQb = (items: unknown[]) => ({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue(items),
    });

    beforeEach(async () => {
        collegeRepoMock = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({
                id: 'user-1',
                course: { name: 'PG' },
            }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                InstitutesService,
                { provide: getRepositoryToken(College), useValue: collegeRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
            ],
        }).compile();

        service = module.get<InstitutesService>(InstitutesService);
    });

    it('returns one row per institute with filters and fee range', async () => {
        collegeRepoMock.createQueryBuilder.mockReturnValue(createCollegeQb([sampleCollege]));

        const res = await service.findInstitutes(
            {
                page: 1,
                limit: 20,
                instituteType: ['government'],
                managementType: ['state_authority'],
                state: ['state_andhra_pradesh'],
            },
            'user-1',
            'user',
        );

        expect(res.total).toBe(1);
        expect(res.data[0]).toMatchObject({
            id: sampleCollege.id,
            name: 'Rangaraya Medical College, Kakinada',
            managementType: { id: 'state_authority', name: 'State Authority' },
            localDistinction: 'AU Local',
            beds: 1450,
            courseCount: 2,
            feeRange: { min: 30000, max: 54700, currency: 'INR', session: 2026 },
        });
    });

    it('returns full filter catalog sorted with Unclassified state first', async () => {
        collegeRepoMock.createQueryBuilder.mockReturnValue(
            createCollegeQb([
                sampleCollege,
                { ...sampleCollege, id: 'inst-2', state: 'Unclassified', name: 'Beta College' },
            ]),
        );

        const filters = await service.getFilters('user-1', 'user');
        expect(filters.states[0]).toEqual({ id: 'state_unclassified', name: 'Unclassified' });
        expect(filters.instituteTypes).toEqual([
            { id: 'government', name: 'Government Institute' },
        ]);
        expect(filters.managementTypes).toEqual([
            { id: 'state_authority', name: 'State Authority' },
        ]);
    });

    it('groups closing ranks by course with separate AIR and STATE_RANK series', async () => {
        collegeRepoMock.findOne.mockResolvedValue(sampleCollege);

        const ranks = await service.findInstituteClosingRanks(
            sampleCollege.id,
            { session: '2024', courseClassification: 'CLINICAL' },
            'user-1',
            'user',
        );

        expect(ranks.rounds).toEqual([{ session: 2024, round: 1, label: '2024 R1' }]);
        expect(ranks.data).toHaveLength(1);
        expect(ranks.data[0].rankTypes).toEqual([
            {
                type: 'AIR',
                label: 'AIR',
                values: [{ session: 2024, round: 1, rank: 15799, count: 4 }],
            },
            {
                type: 'STATE_RANK',
                label: 'SR',
                values: [{ session: 2024, round: 1, rank: 15799, count: 4 }],
            },
        ]);
    });

    it('returns detailed fee, hostel range, bond, stipend, and deductions sheet', async () => {
        collegeRepoMock.findOne.mockResolvedValue(sampleCollege);

        const detail = await service.findInstituteFeeRecordDetail(
            sampleCollege.id,
            '33333333-3333-4333-8333-333333333331',
            'user-1',
            'user',
        );

        expect(detail).toMatchObject({
            feeRecordId: '33333333-3333-4333-8333-333333333331',
            fee: {
                tuition: 30000,
                hostel: {
                    min: 10000,
                    max: 25000,
                    period: 'YEAR',
                    description: 'Rs. 10,000 to Rs. 25,000 p.a.',
                },
                updatedFor: 2026,
            },
            stipend: {
                year1: 63864,
                year2: 64604,
                year3: 68005,
                updatedFor: 2026,
            },
            deductions: [
                { label: 'Seat Leaving Penalty', description: 'Rs. 3 Lakhs + stipend' },
            ],
            currency: 'INR',
        });

        await expect(
            service.findInstituteFeeRecordDetail(sampleCollege.id, 'missing-id', 'user-1', 'user'),
        ).rejects.toThrow(NotFoundException);
    });

    it('returns complete State Quota + AIQ filter catalogs and accepts returned IDs unchanged', async () => {
        const collegeWithStateQuota = {
            ...sampleCollege,
            seats: [
                ...sampleCollege.seats,
                {
                    id: '33333333-3333-4333-8333-333333333333',
                    programName: 'MD Anaesthesiology',
                    quotaName: 'AP Govt Quota',
                    annualTuitionFee: 30000,
                    hostelFee: null,
                    hostelFeeMin: null,
                    hostelFeeMax: null,
                    hostelFeePeriod: null,
                    hostelFeeDescription: null,
                    bondYears: 1,
                    bondPenalty: '500000',
                    stipendAmount: 63864,
                    stipendYear2: null,
                    stipendYear3: null,
                    courseType: 'CLINICAL',
                    degreeType: 'Degree',
                    durationYears: 3,
                    feeUpdatedFor: 2026,
                    bondUpdatedFor: 2026,
                    stipendUpdatedFor: 2026,
                    deductionDetails: null,
                    isActive: true,
                    course: { id: 'course-pg', name: 'PG' },
                    counsellingTypeId: 'ct-state',
                    counsellingType: { id: 'ct-state', name: 'State Quota', slug: 'state-quota' },
                    closingRanks: [
                        {
                            session: { id: 's-2024', name: '2024' },
                            round: 'ROUND_1',
                            candidateCategory: 'GEN',
                            rankType: RankType.STATE,
                            closingRank: 15799,
                            displayCount: 4,
                        },
                    ],
                },
                {
                    id: '33333333-3333-4333-8333-333333333334',
                    programName: 'MD Fee Only Quota',
                    quotaName: 'Management Quota',
                    annualTuitionFee: 1200000,
                    hostelFee: null,
                    hostelFeeMin: null,
                    hostelFeeMax: null,
                    hostelFeePeriod: null,
                    hostelFeeDescription: null,
                    bondYears: 0,
                    bondPenalty: '0',
                    stipendAmount: null,
                    stipendYear2: null,
                    stipendYear3: null,
                    courseType: 'CLINICAL',
                    degreeType: 'Degree',
                    durationYears: 3,
                    feeUpdatedFor: 2026,
                    bondUpdatedFor: 2026,
                    stipendUpdatedFor: 2026,
                    deductionDetails: null,
                    isActive: true,
                    course: { id: 'course-pg', name: 'PG' },
                    counsellingTypeId: 'ct-mgmt',
                    counsellingType: { id: 'ct-mgmt', name: 'Management / NRI', slug: 'management-nri' },
                    closingRanks: [],
                },
            ],
        };
        collegeRepoMock.findOne.mockResolvedValue(collegeWithStateQuota);

        const rankCatalogRes = await service.findInstituteClosingRanks(
            sampleCollege.id,
            {},
            'user-1',
            'user',
        );
        expect(rankCatalogRes.filters.counsellings).toEqual([
            { id: 'ct-aiq', name: 'All India Counseling - PG Medical' },
            { id: 'ct-state', name: 'State Quota' },
        ]);
        expect(rankCatalogRes.filters.quotas).toEqual([
            { id: 'quota_aiq', name: 'AIQ' },
            { id: 'quota_ap_govt_quota', name: 'AP Govt Quota' },
        ]);

        const filteredRanks = await service.findInstituteClosingRanks(
            sampleCollege.id,
            {
                counsellingId: rankCatalogRes.filters.counsellings[1].id,
                quotaId: rankCatalogRes.filters.quotas[1].id,
                categoryId: rankCatalogRes.filters.categories[0].id,
            },
            'user-1',
            'user',
        );
        expect(filteredRanks.total).toBe(1);
        expect(filteredRanks.data[0].rankTypes[0].type).toBe('STATE_RANK');

        const feeCatalogRes = await service.findInstituteFeeDetails(
            sampleCollege.id,
            {},
            'user-1',
            'user',
        );
        expect(feeCatalogRes.filters.counsellings.map((c) => c.name)).toEqual([
            'All India Counseling - PG Medical',
            'Management / NRI',
            'State Quota',
        ]);
        const filteredFees = await service.findInstituteFeeDetails(
            sampleCollege.id,
            { counsellingId: 'ct-state', quotaId: 'quota_ap_govt_quota' },
            'user-1',
            'user',
        );
        expect(filteredFees.total).toBe(1);
        expect(filteredFees.data[0].session).toBe(2026);
    });
});
