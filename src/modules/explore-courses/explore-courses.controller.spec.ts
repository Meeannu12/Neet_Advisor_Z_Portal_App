import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { User } from '../users/entities/user.entity.js';
import { MedicalCourse } from './entities/medical-course.entity.js';
import { ExploreCoursesController } from './explore-courses.controller.js';
import { ExploreCoursesService } from './explore-courses.service.js';

describe('ExploreCoursesController (HTTP query parsing)', () => {
    let app: NestExpressApplication;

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
            name: 'MD Hospital Administration',
            courseTrack: 'PG',
            clinicalType: 'NON_CLINICAL',
            degreeType: 'DEGREE',
            degreeTerm: 'MD',
            durationYears: 3,
            isActive: true,
        },
    ];

    beforeAll(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [ExploreCoursesController],
            providers: [
                ExploreCoursesService,
                {
                    provide: getRepositoryToken(MedicalCourse),
                    useValue: {
                        find: vi.fn().mockResolvedValue(sampleCourses),
                    },
                },
                {
                    provide: getRepositoryToken(User),
                    useValue: {
                        findOne: vi.fn().mockResolvedValue({
                            id: 'user-1',
                            course: { name: 'PG' },
                        }),
                    },
                },
            ],
        })
            .overrideGuard(JwtAuthGuard)
            .useValue({
                canActivate: (ctx: {
                    switchToHttp: () => { getRequest: () => Record<string, unknown> };
                }) => {
                    ctx.switchToHttp().getRequest().user = {
                        sub: 'user-1',
                        role: 'user',
                        deviceId: 'dev-1',
                        tokenType: 'access',
                    };
                    return true;
                },
            })
            .compile();

        app = module.createNestApplication<NestExpressApplication>();
        app.set('query parser', 'extended');
        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                transform: true,
            }),
        );
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it('filters correctly with bracket arrays (clinicalType[]=...), single values, comma-separated values, and plural keys', async () => {
        const bracketRes = await request(app.getHttpServer())
            .get('/explore/courses?clinicalType[]=non_clinical')
            .expect(200);
        expect(bracketRes.body.total).toBe(1);
        expect(bracketRes.body.data[0].id).toBe('c-3');

        const singleRes = await request(app.getHttpServer())
            .get('/explore/courses?degreeType=diploma')
            .expect(200);
        expect(singleRes.body.total).toBe(1);
        expect(singleRes.body.data[0].id).toBe('c-1');

        const commaRes = await request(app.getHttpServer())
            .get('/explore/courses?clinicalType=clinical,para_clinical&degreeTerm=md')
            .expect(200);
        expect(commaRes.body.total).toBe(1);
        expect(commaRes.body.data[0].id).toBe('c-2');

        const pluralRes = await request(app.getHttpServer())
            .get('/explore/courses?clinicalTypes[]=non_clinical')
            .expect(200);
        expect(pluralRes.body.total).toBe(1);
        expect(pluralRes.body.data[0].id).toBe('c-3');
    });
});
