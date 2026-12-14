import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ExploreCoursesService } from './explore-courses.service.js';
import { MedicalCourse } from './entities/medical-course.entity.js';
import { User } from '../users/entities/user.entity.js';

describe('ExploreCoursesService', () => {
    let service: ExploreCoursesService;
    let courseRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    const sampleCourses = [
        {
            id: 'c-1',
            name: 'Diploma in Anaesthesia',
            courseTrack: 'PG',
            clinicalType: 'PARA_CLINICAL',
            degreeType: 'DIPLOMA',
            degreeTerm: 'DIPLOMA',
            durationYears: 2,
            isActive: true,
        },
        {
            id: 'c-2',
            name: 'Doctor of Medicine in General Medicine',
            courseTrack: 'PG',
            clinicalType: 'CLINICAL',
            degreeType: 'DEGREE',
            degreeTerm: 'MD',
            durationYears: 3,
            isActive: true,
        },
        {
            id: 'c-3',
            name: 'MS General Surgery',
            courseTrack: 'PG',
            clinicalType: 'CLINICAL',
            degreeType: 'DEGREE',
            degreeTerm: 'MS',
            durationYears: 3,
            isActive: true,
        },
    ];

    beforeEach(async () => {
        courseRepoMock = {
            find: vi.fn().mockResolvedValue(sampleCourses),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({
                id: 'user-1',
                course: { name: 'PG' },
            }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ExploreCoursesService,
                { provide: getRepositoryToken(MedicalCourse), useValue: courseRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
            ],
        }).compile();

        service = module.get<ExploreCoursesService>(ExploreCoursesService);
    });

    it('applies OR-within and AND-across multi-select filters', async () => {
        const res = await service.findAll(
            {
                clinicalType: ['clinical', 'para_clinical'],
                degreeTerm: ['md'],
            },
            'user-1',
            'user',
        );

        expect(res.total).toBe(1);
        expect(res.data[0]).toEqual({
            id: 'c-2',
            name: 'Doctor of Medicine in General Medicine',
            clinicalType: { id: 'clinical', name: 'Clinical' },
            degreeType: { id: 'degree', name: 'Degree' },
            degreeTerm: { id: 'md', name: 'MD' },
            durationYears: 3,
        });
    });

    it('returns stable course filter catalogs independent of page', async () => {
        const filters = await service.getFilters();
        expect(filters.clinicalTypes.map((c) => c.id)).toContain('para_clinical');
        expect(filters.degreeTypes.map((d) => d.id)).toContain('degree_6_years');
        expect(filters.degreeTerms.map((t) => t.id)).toContain('mch');
    });
});
