import {
    Injectable,
    UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MeritListEntry } from '../entities/merit-list-entry.entity.js';
import { CounsellingType } from '../../counselling-types/entities/counselling-type.entity.js';
import { CounsellingTypesService } from '../../counselling-types/counselling-types.service.js';
import { SessionsService } from '../../sessions/sessions.service.js';
import { CoursesService } from '../../courses/courses.service.js';
import { User } from '../../users/entities/user.entity.js';
import { formatCodeLabel, type OptionDto } from '../../../common/utils/explore-query.util.js';
import {
    compareRoundStrings,
    extractSessionYear,
    findCounsellingTypeByIdOrSlug,
    normalizeRoundValue,
    parseOptionalBooleanCell,
    resolveUserScopedCourseId,
    sortOptionsAlpha,
} from '../utils/tools-query.util.js';
import { parseToolsImportFile } from '../utils/tools-import-parser.util.js';
import type { ToolsImportResult } from './allotment-mapping.service.js';
import type {
    QueryMeritListDto,
    QueryMeritListOptionsDto,
} from '../dto/tools.dto.js';

@Injectable()
export class MeritListsService {
    constructor(
        @InjectRepository(MeritListEntry)
        private readonly meritListRepository: Repository<MeritListEntry>,
        @InjectRepository(CounsellingType)
        private readonly counsellingTypeRepository: Repository<CounsellingType>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly counsellingTypesService: CounsellingTypesService,
        private readonly sessionsService: SessionsService,
        private readonly coursesService: CoursesService,
    ) {}

    private async loadPublishedEntries(scopedCourseId?: string) {
        const qb = this.meritListRepository
            .createQueryBuilder('entry')
            .leftJoinAndSelect('entry.counsellingType', 'ct')
            .leftJoinAndSelect('entry.session', 'session')
            .where('entry.isPublished = :published', { published: true });

        if (scopedCourseId) {
            qb.andWhere('(entry.courseId IS NULL OR entry.courseId = :courseId)', {
                courseId: scopedCourseId,
            });
        }

        return qb.getMany();
    }

    async getOptions(
        query: QueryMeritListOptionsDto,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );
        const allRows = await this.loadPublishedEntries(scopedCourseId);

        let targetCounsellingId: string | undefined;
        if (query.counsellingId?.trim()) {
            const ct = await findCounsellingTypeByIdOrSlug(
                this.counsellingTypeRepository,
                query.counsellingId,
            );
            targetCounsellingId = ct.id;
        }

        const listTypeMap = new Map<string, OptionDto>();
        for (const r of allRows) {
            listTypeMap.set(r.listType, { id: r.listType, name: r.listTypeName });
        }

        const filteredForCounsellings = query.listType?.trim()
            ? allRows.filter(
                  (r) =>
                      r.listType.toLowerCase() === query.listType!.trim().toLowerCase(),
              )
            : allRows;

        const counsellingMap = new Map<string, OptionDto>();
        for (const r of filteredForCounsellings) {
            if (r.counsellingType) {
                counsellingMap.set(r.counsellingType.id, {
                    id: r.counsellingType.id,
                    name: r.counsellingType.name,
                });
            }
        }

        const filteredForSessions = targetCounsellingId
            ? filteredForCounsellings.filter(
                  (r) => r.counsellingTypeId === targetCounsellingId,
              )
            : filteredForCounsellings;

        const roundsByYear = new Map<number, Set<string>>();
        for (const r of filteredForSessions) {
            const yr = extractSessionYear(r.session);
            if (yr < 2000) continue;
            const set = roundsByYear.get(yr) ?? new Set<string>();
            set.add(normalizeRoundValue(r.round));
            roundsByYear.set(yr, set);
        }

        const sessions = Array.from(roundsByYear.entries())
            .sort(([a], [b]) => b - a)
            .map(([year, rounds]) => ({
                year,
                rounds: Array.from(rounds).sort(compareRoundStrings),
                published: true,
            }));

        const filteredForCategories =
            typeof query.session === 'number'
                ? filteredForSessions.filter(
                      (r) => extractSessionYear(r.session) === query.session,
                  )
                : filteredForSessions;

        const categoryMap = new Map<string, OptionDto>();
        for (const r of filteredForCategories) {
            for (const cat of r.categories ?? []) {
                const trimmed = cat.trim();
                if (!trimmed) continue;
                categoryMap.set(trimmed.toLowerCase(), {
                    id: trimmed.toLowerCase(),
                    name: trimmed,
                });
            }
        }

        return {
            data: {
                listTypes: sortOptionsAlpha(listTypeMap),
                counsellings: sortOptionsAlpha(counsellingMap),
                sessions,
                filters: {
                    categories: sortOptionsAlpha(categoryMap),
                },
            },
        };
    }

    async getRecords(
        query: QueryMeritListDto,
        userId?: string,
        userRole?: string,
    ) {
        const ct = await findCounsellingTypeByIdOrSlug(
            this.counsellingTypeRepository,
            query.counsellingId,
        );
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );

        const safeLimit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const targetListType = query.listType.trim().toLowerCase();
        const targetRound = normalizeRoundValue(query.round);

        const rows = await this.loadPublishedEntries(scopedCourseId);

        const publishedScope = rows.filter(
            (r) =>
                r.counsellingTypeId === ct.id &&
                r.listType.trim().toLowerCase() === targetListType &&
                extractSessionYear(r.session) === query.session &&
                normalizeRoundValue(r.round) === targetRound,
        );

        if (publishedScope.length === 0) {
            throw new UnprocessableEntityException({
                error: {
                    code: 'MERIT_LIST_UNAVAILABLE',
                    message:
                        'The selected merit list combination is unpublished or unavailable.',
                    details: {
                        counsellingId: ct.id,
                        listType: query.listType,
                        session: query.session,
                        round: query.round,
                    },
                },
            });
        }

        const rollFilter = query.rollNo?.trim().toLowerCase();
        const selectedCategories =
            query.categories?.map((c) => c.trim().toLowerCase()).filter(Boolean) ?? [];
        const categoryMatchMode = query.categoryMatch ?? 'any';

        const filtered = publishedScope.filter((row) => {
            if (rollFilter && !row.rollNumber.toLowerCase().includes(rollFilter)) {
                return false;
            }
            if (typeof query.marksMin === 'number') {
                if (row.marks === null || row.marks < query.marksMin) return false;
            }
            if (typeof query.marksMax === 'number') {
                if (row.marks === null || row.marks > query.marksMax) return false;
            }
            if (typeof query.aiRankMin === 'number') {
                if (row.allIndiaRank === null || row.allIndiaRank < query.aiRankMin) {
                    return false;
                }
            }
            if (typeof query.aiRankMax === 'number') {
                if (row.allIndiaRank === null || row.allIndiaRank > query.aiRankMax) {
                    return false;
                }
            }
            if (typeof query.stateRankMin === 'number') {
                if (row.stateRank === null || row.stateRank < query.stateRankMin) {
                    return false;
                }
            }
            if (typeof query.stateRankMax === 'number') {
                if (row.stateRank === null || row.stateRank > query.stateRankMax) {
                    return false;
                }
            }
            if (selectedCategories.length > 0) {
                const rowCats = new Set(
                    (row.categories ?? []).map((c) => c.trim().toLowerCase()),
                );
                if (categoryMatchMode === 'all') {
                    if (!selectedCategories.every((c) => rowCats.has(c))) {
                        return false;
                    }
                } else if (!selectedCategories.some((c) => rowCats.has(c))) {
                    return false;
                }
            }
            return true;
        });

        const sortBy = query.sortBy ?? 'default';
        const direction = query.sortOrder === 'desc' ? -1 : 1;

        filtered.sort((a, b) => {
            if (sortBy === 'aiRank') {
                const va = a.allIndiaRank ?? Number.MAX_SAFE_INTEGER;
                const vb = b.allIndiaRank ?? Number.MAX_SAFE_INTEGER;
                if (va !== vb) return (va - vb) * direction;
            } else if (sortBy === 'stateRank') {
                const va = a.stateRank ?? Number.MAX_SAFE_INTEGER;
                const vb = b.stateRank ?? Number.MAX_SAFE_INTEGER;
                if (va !== vb) return (va - vb) * direction;
            } else if (sortBy === 'marks') {
                const va = a.marks ?? -1;
                const vb = b.marks ?? -1;
                if (va !== vb) return (va - vb) * direction;
            }
            return (a.serialNumber - b.serialNumber) * (sortBy === 'default' ? direction : 1);
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const paged = filtered.slice(start, start + safeLimit);
        const listTypeName = publishedScope[0]?.listTypeName ?? formatCodeLabel(query.listType);

        return {
            data: {
                counsellingId: ct.id,
                counsellingName: ct.name,
                listType: publishedScope[0]?.listType ?? targetListType,
                listTypeName,
                session: query.session,
                round: targetRound,
                total,
                page: safePage,
                limit: safeLimit,
                hasMore: start + safeLimit < total,
                records: paged.map((row) => ({
                    id: row.id,
                    serialNumber: row.serialNumber,
                    rollNumber: row.rollNumber,
                    marks: row.marks ?? null,
                    allIndiaRank: row.allIndiaRank ?? null,
                    stateRank: row.stateRank ?? null,
                    categories: row.categories ?? [],
                })),
            },
        };
    }

    async importMeritList(
        buffer: Buffer,
        originalName: string,
    ): Promise<ToolsImportResult> {
        const parsedRows = await parseToolsImportFile(
            buffer,
            originalName,
            'merit-lists',
        );
        const result: ToolsImportResult = {
            totalRows: parsedRows.length,
            processed: 0,
            skipped: 0,
            errors: [],
        };

        for (const row of parsedRows) {
            const d = row.data;
            const addError = (reason: string) => {
                result.skipped++;
                result.errors.push({ row: row.rowNumber, reason });
            };

            const serialNumber = Number(d.serialnumber);
            if (
                !d.counsellingtype ||
                !d.session ||
                !d.listtype ||
                !d.rollnumber ||
                !Number.isInteger(serialNumber) ||
                serialNumber < 1
            ) {
                addError(
                    'Invalid counsellingType, session, listType, rollNumber, or serialNumber',
                );
                continue;
            }

            const marks = d.marks ? Number(d.marks) : null;
            const allIndiaRank = d.allindiarank ? Number(d.allindiarank) : null;
            const stateRank = d.staterank ? Number(d.staterank) : null;

            if (marks !== null && !Number.isFinite(marks)) {
                addError('Invalid marks value');
                continue;
            }

            try {
                const [ct, session, course] = await Promise.all([
                    this.counsellingTypesService.findOrCreate(d.counsellingtype),
                    this.sessionsService.findOrCreate(d.session),
                    d.course ? this.coursesService.findOrCreate(d.course) : Promise.resolve(null),
                ]);

                const categories = d.categories
                    ? d.categories
                          .split(/[|,]/)
                          .map((c) => c.trim())
                          .filter(Boolean)
                    : [];

                const normalizedListType = d.listtype.trim().toLowerCase();
                const entity = this.meritListRepository.create({
                    counsellingTypeId: ct.id,
                    sessionId: session.id,
                    courseId: course?.id ?? null,
                    listType: normalizedListType,
                    listTypeName: d.listtypename?.trim() || formatCodeLabel(normalizedListType),
                    round: d.round ? normalizeRoundValue(d.round) : '1',
                    serialNumber,
                    rollNumber: d.rollnumber.trim(),
                    marks,
                    allIndiaRank,
                    stateRank,
                    categories,
                    isPublished: parseOptionalBooleanCell(d.ispublished) ?? true,
                });

                await this.meritListRepository.save(entity);
                result.processed++;
            } catch (err) {
                addError(err instanceof Error ? err.message : 'Failed to import row');
            }
        }

        return result;
    }
}
