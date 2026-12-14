import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { UniversitiesService } from './universities.service.js';
import { University } from './entities/university.entity.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { InstitutesService } from '../institutes/institutes.service.js';

describe('UniversitiesService', () => {
    let service: UniversitiesService;
    let universityRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let collegeRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let institutesServiceMock: Record<string, ReturnType<typeof vi.fn>>;

    const sampleUniv = {
        id: 'univ-1',
        name: 'NTR University of Health Sciences, Vijayawada',
        slug: 'ntr-university-of-health-sciences-vijayawada',
        universityType: 'state_govt_university',
        state: 'Andhra Pradesh',
        websiteUrl: 'https://ntruhs.ap.gov.in',
        isActive: true,
        colleges: [
            {
                id: 'inst-1',
                isActive: true,
                seats: [{ isActive: true, course: { name: 'PG' } }],
            },
        ],
    };

    beforeEach(async () => {
        universityRepoMock = {
            find: vi.fn().mockResolvedValue([sampleUniv]),
            findOne: vi.fn().mockResolvedValue(sampleUniv),
        };
        collegeRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue({
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                andWhere: vi.fn().mockReturnThis(),
                orderBy: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue([
                    {
                        id: 'inst-1',
                        name: 'Rangaraya Medical College, Kakinada',
                        seats: [{ isActive: true, course: { name: 'PG' } }],
                    },
                ]),
            }),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', course: { name: 'PG' } }),
        };
        institutesServiceMock = {
            toInstituteSummary: vi.fn((college) => ({ id: college.id, name: college.name })),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UniversitiesService,
                { provide: getRepositoryToken(University), useValue: universityRepoMock },
                { provide: getRepositoryToken(College), useValue: collegeRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                { provide: InstitutesService, useValue: institutesServiceMock },
            ],
        }).compile();

        service = module.get<UniversitiesService>(UniversitiesService);
    });

    it('lists filtered universities with instituteCount and filters catalog', async () => {
        const res = await service.findAll(
            {
                universityType: ['state_govt_university'],
                state: ['state_andhra_pradesh'],
            },
            'user-1',
            'user',
        );

        expect(res.total).toBe(1);
        expect(res.data[0]).toEqual({
            id: 'univ-1',
            name: 'NTR University of Health Sciences, Vijayawada',
            universityType: { id: 'state_govt_university', name: 'State Govt University' },
            state: { id: 'state_andhra_pradesh', name: 'Andhra Pradesh' },
            websiteUrl: 'https://ntruhs.ap.gov.in',
            instituteCount: 1,
        });

        const filters = await service.getFilters();
        expect(filters.universityTypes.map((u) => u.id)).toContain('state_govt_university');
        expect(filters.states).toEqual([
            { id: 'state_andhra_pradesh', name: 'Andhra Pradesh' },
        ]);
    });

    it('lists associated institutes reusing institute summary format', async () => {
        const res = await service.findUniversityInstitutes('univ-1', {}, 'user-1', 'user');
        expect(res.total).toBe(1);
        expect(res.data[0]).toEqual({
            id: 'inst-1',
            name: 'Rangaraya Medical College, Kakinada',
        });
    });
});
