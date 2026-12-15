import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ResourcesService } from './resources.service.js';
import { ResourceSet } from './entities/resource-set.entity.js';
import { ResourceEntry } from './entities/resource-entry.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { parseResourcesImportFile } from './utils/resources-import-parser.util.js';

describe('ResourcesService', () => {
    let service: ResourcesService;
    let setRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let entryRepoMock: Record<string, ReturnType<typeof vi.fn>>;
    let userRepoMock: Record<string, ReturnType<typeof vi.fn>>;

    const sampleSets = [
        {
            id: 'set-pointers',
            slug: 'pointers-2026',
            title: 'Pointers',
            detailTitle: null,
            description: 'Important counselling pointers for 2026.',
            sessions: ['2026'],
            courseId: 'course-pg',
            displayOrder: 1,
            isActive: true,
        },
        {
            id: 'set-zynerd',
            slug: 'zynerd-notes-2026',
            title: 'Set 0 - ZyNerd Notes',
            detailTitle: null,
            description: 'ZyNerd Notes',
            sessions: ['2026', '2025'],
            courseId: null,
            displayOrder: 2,
            isActive: true,
            entries: [
                {
                    id: 'e-1',
                    groupTitle: 'March - 2026',
                    groupOrder: 1,
                    entryOrder: 1,
                    date: '07.03.2026',
                    title: null,
                    description: 'Seat Matrix uploaded',
                    links: [{ label: 'ZyNerd Note', url: 'https://www.nmc.org.in' }],
                    isActive: true,
                    createdAt: new Date('2026-03-07T00:00:00Z'),
                },
                {
                    id: 'e-2',
                    groupTitle: 'February - 2026',
                    groupOrder: 2,
                    entryOrder: 1,
                    date: '25.02.2026',
                    title: null,
                    description: 'Stray Allotments Update',
                    links: [{ label: 'ZyNerd Note', url: 'https://mcc.nic.in' }],
                    isActive: true,
                    createdAt: new Date('2026-02-25T00:00:00Z'),
                },
            ],
        },
        {
            id: 'set-state',
            slug: 'state-information-2026',
            title: 'Set 4 - All India / State Wise Information 2026',
            detailTitle: null,
            description: 'Published information and Telegram groups.',
            sessions: ['2024', '2026'],
            courseId: null,
            displayOrder: 3,
            isActive: true,
            entries: [
                {
                    id: 'e-3',
                    groupTitle: null,
                    groupOrder: 0,
                    entryOrder: 1,
                    date: null,
                    title: 'Andhra Pradesh Government Quota PG - All Information',
                    description: 'Official notices and Telegram channels.',
                    links: [
                        { label: 'Data', url: 'https://drntr.uhsap.in' },
                        { label: 'Telegram Group', url: 'https://t.me/example_ap_pg' },
                    ],
                    isActive: true,
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                },
            ],
        },
    ];

    beforeEach(async () => {
        setRepoMock = {
            createQueryBuilder: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnThis(),
                andWhere: vi.fn().mockReturnThis(),
                orderBy: vi.fn().mockReturnThis(),
                addOrderBy: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(sampleSets),
            }),
            findOne: vi.fn(),
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: d.id ?? 'set-created', ...d })),
        };
        entryRepoMock = {
            create: vi.fn((d) => d),
            save: vi.fn(async (d) => ({ id: 'entry-created', ...d })),
        };
        userRepoMock = {
            findOne: vi.fn().mockResolvedValue({ id: 'user-1', courseId: 'course-pg' }),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ResourcesService,
                { provide: getRepositoryToken(ResourceSet), useValue: setRepoMock },
                { provide: getRepositoryToken(ResourceEntry), useValue: entryRepoMock },
                { provide: getRepositoryToken(User), useValue: userRepoMock },
                {
                    provide: CoursesService,
                    useValue: {
                        findOrCreate: vi
                            .fn()
                            .mockResolvedValue({ id: 'course-pg', name: 'PG' }),
                        findByName: vi.fn().mockResolvedValue({ id: 'course-pg', name: 'PG' }),
                    },
                },
            ],
        }).compile();

        service = module.get<ResourcesService>(ResourcesService);
    });

    it('returns sessions newest-first and preserves editorial ordering for sets', async () => {
        const sessionsRes = await service.getSessions('user-1', 'user');
        expect(sessionsRes).toEqual({
            success: true,
            data: {
                sessions: ['2026', '2025', '2024'],
            },
        });

        const sets2025 = await service.getSets({ session: '2025' }, 'user-1', 'user');
        expect(sets2025).toEqual({
            success: true,
            data: {
                sets: [
                    {
                        id: 'set-zynerd',
                        title: 'Set 0 - ZyNerd Notes',
                        description: 'ZyNerd Notes',
                    },
                ],
            },
        });
    });

    it('returns grouped and ungrouped set detail in exact order and throws 404 when missing', async () => {
        setRepoMock.findOne.mockResolvedValueOnce(sampleSets[1]);
        const groupedDetail = await service.getSetDetail(
            'zynerd-notes-2026',
            'user-1',
            'user',
        );
        expect(groupedDetail.success).toBe(true);
        expect(groupedDetail.data.groups).toHaveLength(2);
        expect((groupedDetail.data.groups as Array<{ title: string }>)[0].title).toBe(
            'March - 2026',
        );

        setRepoMock.findOne.mockResolvedValueOnce(sampleSets[2]);
        const ungroupedDetail = await service.getSetDetail(
            'state-information-2026',
            'user-1',
            'user',
        );
        expect(ungroupedDetail.data.entries).toHaveLength(1);
        expect(
            (ungroupedDetail.data.entries as Array<{ links: unknown[] }>)[0].links,
        ).toHaveLength(2);

        setRepoMock.findOne.mockResolvedValueOnce(null);
        await expect(
            service.getSetDetail('unknown-set', 'user-1', 'user'),
        ).rejects.toThrow(NotFoundException);
    });

    it('imports real resources-dummy-data.csv with zero skipped rows', async () => {
        const setsBySlug = new Map<string, Record<string, unknown>>();
        const setsById = new Map<string, Record<string, unknown>>();
        let counter = 1;

        setRepoMock.findOne.mockImplementation(
            async ({ where }: { where: Record<string, unknown> }) => {
                if (typeof where?.id === 'string') return setsById.get(where.id) ?? null;
                if (typeof where?.slug === 'string') return setsBySlug.get(where.slug) ?? null;
                return null;
            },
        );
        setRepoMock.save.mockImplementation(async (entity: Record<string, unknown>) => {
            const generatedId = `11111111-1111-4111-8111-${String(counter++).padStart(12, '0')}`;
            const saved = {
                id: (entity.id as string) ?? generatedId,
                ...entity,
            };
            setsById.set(saved.id as string, saved);
            if (typeof saved.slug === 'string') {
                setsBySlug.set(saved.slug, saved);
            }
            return saved;
        });

        const csvBuf = readFileSync(join(process.cwd(), 'resources-dummy-data.csv'));
        const parsed = await parseResourcesImportFile(csvBuf, 'resources-dummy-data.csv');
        expect(parsed.length).toBeGreaterThan(0);

        const res = await service.importResources(csvBuf, 'resources-dummy-data.csv');
        expect(res.errors).toEqual([]);
        expect(res.skipped).toBe(0);
        expect(res.processed).toBe(parsed.length);
    });
});
