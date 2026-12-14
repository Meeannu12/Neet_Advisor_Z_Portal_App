import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CandidateAllotment } from '../entities/candidate-allotment.entity.js';
import { MeritListEntry } from '../entities/merit-list-entry.entity.js';
import { CounsellingType } from '../../counselling-types/entities/counselling-type.entity.js';
import { CounsellingTypesService } from '../../counselling-types/counselling-types.service.js';
import { SessionsService } from '../../sessions/sessions.service.js';
import { CoursesService } from '../../courses/courses.service.js';
import { College } from '../../colleges/entities/college.entity.js';
import { User } from '../../users/entities/user.entity.js';
import {
    parseToolsImportFile,
} from '../utils/tools-import-parser.util.js';
import {
    addOption,
    compareRoundStrings,
    extractSessionYear,
    findCounsellingTypeByIdOrSlug,
    matchesOptionFilter,
    normalizeRoundValue,
    parseOptionalBooleanCell,
    resolveUserScopedCourseId,
    sortOptionsAlpha,
} from '../utils/tools-query.util.js';
import { toStableId, type OptionDto } from '../../../common/utils/explore-query.util.js';
import type {
    QueryAllotmentMappingDto,
    QueryAllotmentMappingOptionsDto,
} from '../dto/tools.dto.js';

export interface ToolsImportResult {
    totalRows: number;
    processed: number;
    skipped: number;
    errors: Array<{ row: number; reason: string }>;
}

@Injectable()
export class AllotmentMappingService {
    constructor(
        @InjectRepository(CandidateAllotment)
        private readonly allotmentRepository: Repository<CandidateAllotment>,
        @InjectRepository(MeritListEntry)
        private readonly meritListRepository: Repository<MeritListEntry>,
        @InjectRepository(CounsellingType)
        private readonly counsellingTypeRepository: Repository<CounsellingType>,
        @InjectRepository(College)
        private readonly collegeRepository: Repository<College>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly counsellingTypesService: CounsellingTypesService,
        private readonly sessionsService: SessionsService,
        private readonly coursesService: CoursesService,
    ) {}

    private async loadPublishedAllotments(
        counsellingTypeId?: string,
        scopedCourseId?: string,
    ): Promise<CandidateAllotment[]> {
        const qb = this.allotmentRepository
            .createQueryBuilder('row')
            .leftJoinAndSelect('row.counsellingType', 'ct')
            .leftJoinAndSelect('row.session', 'session')
            .leftJoinAndSelect('row.college', 'college')
            .leftJoinAndSelect('row.collegeSeat', 'seat')
            .where('row.isPublished = :published', { published: true });

        if (counsellingTypeId) {
            qb.andWhere('row.counsellingTypeId = :ctId', { ctId: counsellingTypeId });
        }
        if (scopedCourseId) {
            qb.andWhere('(row.courseId IS NULL OR row.courseId = :courseId)', {
                courseId: scopedCourseId,
            });
        }

        return qb.getMany();
    }

    private async getPublishedMeritSessionYears(
        counsellingTypeId: string,
    ): Promise<Set<number>> {
        const rows = await this.meritListRepository
            .createQueryBuilder('m')
            .innerJoinAndSelect('m.session', 'session')
            .where('m.counsellingTypeId = :ctId', { ctId: counsellingTypeId })
            .andWhere('m.isPublished = :published', { published: true })
            .getMany();

        const years = new Set<number>();
        for (const r of rows) {
            const yr = extractSessionYear(r.session);
            if (yr >= 2000) years.add(yr);
        }
        return years;
    }

    private resolveQuotaOption(row: CandidateAllotment): OptionDto | null {
        const name = row.quotaName?.trim() || row.collegeSeat?.quotaName?.trim();
        if (!name) return null;
        return { id: toStableId('quota', name), name };
    }

    private resolveCategoryOption(row: CandidateAllotment): OptionDto | null {
        const name = row.categoryName?.trim();
        if (!name) return null;
        return { id: name.toLowerCase(), name };
    }

    private resolveInstituteSummary(row: CandidateAllotment) {
        const name = row.instituteName?.trim() || row.college?.name?.trim() || null;
        if (!name) return null;
        const id = row.collegeId ?? toStableId('inst', name);
        const state = row.state?.trim() || row.college?.state?.trim() || null;
        return { id, name, state };
    }

    private resolveCourseOption(row: CandidateAllotment): OptionDto | null {
        const name = row.programName?.trim() || row.collegeSeat?.programName?.trim();
        if (!name) return null;
        return {
            id: row.collegeSeatId ?? toStableId('course', name),
            name,
        };
    }

    async getOptions(
        query: QueryAllotmentMappingOptionsDto,
        userId?: string,
        userRole?: string,
    ) {
        const ct = await findCounsellingTypeByIdOrSlug(
            this.counsellingTypeRepository,
            query.counsellingTypeId,
        );
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );

        const [rows, meritYears] = await Promise.all([
            this.loadPublishedAllotments(ct.id, scopedCourseId),
            this.getPublishedMeritSessionYears(ct.id),
        ]);

        const roundsByYear = new Map<number, Set<number | string>>();
        for (const row of rows) {
            const yr = extractSessionYear(row.session);
            if (yr < 2000) continue;
            const roundSet = roundsByYear.get(yr) ?? new Set<number | string>();
            const numericRound = Number(normalizeRoundValue(row.round));
            roundSet.add(Number.isFinite(numericRound) ? numericRound : row.round);
            roundsByYear.set(yr, roundSet);
        }

        const sessions = Array.from(roundsByYear.entries())
            .sort(([a], [b]) => b - a)
            .map(([year, roundSet]) => ({
                year,
                rounds: Array.from(roundSet).sort((a, b) =>
                    compareRoundStrings(String(a), String(b)),
                ),
                meritListPublished: meritYears.has(year),
            }));

        const data: Record<string, unknown> = {
            counsellingTypeId: ct.id,
            sessions,
        };

        if (query.includeFilters) {
            const stateMap = new Map<string, OptionDto>();
            const instituteMap = new Map<string, OptionDto>();
            const courseMap = new Map<string, OptionDto>();
            const quotaMap = new Map<string, OptionDto>();
            const categoryMap = new Map<string, OptionDto>();
            const mappedCtMap = new Map<string, OptionDto>();
            const admissionSet = new Set<string>();
            const joinedSet = new Set<string>();
            const mappedRoundsSet = new Set<string>();

            const candidateKeys = Array.from(
                new Set(rows.map((r) => r.candidateKey).filter((k): k is string => Boolean(k))),
            );
            const allRelated =
                candidateKeys.length > 0
                    ? await this.allotmentRepository.find({
                          where: {
                              candidateKey: In(candidateKeys),
                              isPublished: true,
                          },
                          relations: { counsellingType: true },
                      })
                    : [];

            for (const row of rows) {
                const stateVal = row.state?.trim() || row.college?.state?.trim();
                addOption(stateMap, 'state', undefined, stateVal);

                const inst = this.resolveInstituteSummary(row);
                if (inst) addOption(instituteMap, 'inst', inst.id, inst.name);

                const course = this.resolveCourseOption(row);
                if (course) addOption(courseMap, 'course', course.id, course.name);

                const quota = this.resolveQuotaOption(row);
                if (quota) addOption(quotaMap, 'quota', quota.id, quota.name);

                const cat = this.resolveCategoryOption(row);
                if (cat) addOption(categoryMap, 'cat', cat.id, cat.name);

                if (row.admissionStatus) admissionSet.add(row.admissionStatus);
                if (row.joinedStatus) joinedSet.add(row.joinedStatus);
            }

            for (const rel of allRelated) {
                if (rel.counsellingType) {
                    mappedCtMap.set(rel.counsellingType.id, {
                        id: rel.counsellingType.id,
                        name: rel.counsellingType.name,
                    });
                }
                mappedRoundsSet.add(normalizeRoundValue(rel.round));
            }

            data.filters = {
                states: sortOptionsAlpha(stateMap),
                institutes: sortOptionsAlpha(instituteMap),
                courses: sortOptionsAlpha(courseMap),
                quotas: sortOptionsAlpha(quotaMap),
                categories: sortOptionsAlpha(categoryMap),
                admissionStatuses: Array.from(admissionSet).sort(),
                joinedStatuses: Array.from(joinedSet).sort(),
                mappedCounsellings: sortOptionsAlpha(mappedCtMap),
                rounds: Array.from(mappedRoundsSet).sort(compareRoundStrings),
            };
        }

        return { data };
    }

    async getMappings(
        query: QueryAllotmentMappingDto,
        userId?: string,
        userRole?: string,
    ) {
        const ct = await findCounsellingTypeByIdOrSlug(
            this.counsellingTypeRepository,
            query.counsellingTypeId,
        );
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );

        const safeLimit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const normalizedTargetRound = normalizeRoundValue(query.round);

        const [rows, meritYears] = await Promise.all([
            this.loadPublishedAllotments(ct.id, scopedCourseId),
            this.getPublishedMeritSessionYears(ct.id),
        ]);

        const meritListPublished = meritYears.has(query.session);
        const baseRows = rows.filter((r) => {
            if (extractSessionYear(r.session) !== query.session) {
                return false;
            }
            if (normalizeRoundValue(r.round) !== normalizedTargetRound) {
                return false;
            }
            if (r.isUnallottedMeritCandidate && !(query.includeMeritList && meritListPublished)) {
                return false;
            }
            return true;
        });

        const candidateKeys = Array.from(
            new Set(
                baseRows.map((r) => r.candidateKey).filter((k): k is string => Boolean(k)),
            ),
        );
        const siblingRows =
            candidateKeys.length > 0
                ? await this.allotmentRepository.find({
                      where: {
                          candidateKey: In(candidateKeys),
                          isPublished: true,
                          isUnallottedMeritCandidate: false,
                      },
                      relations: {
                          counsellingType: true,
                          session: true,
                          college: true,
                          collegeSeat: true,
                      },
                  })
                : [];

        const siblingsByKey = new Map<string, CandidateAllotment[]>();
        for (const sib of siblingRows) {
            if (!sib.candidateKey) continue;
            const list = siblingsByKey.get(sib.candidateKey) ?? [];
            list.push(sib);
            siblingsByKey.set(sib.candidateKey, list);
        }

        const searchTerm = query.search?.trim().toLowerCase();
        const mappedRoundsFilter = query.rounds?.map((r) => normalizeRoundValue(r)) ?? [];

        const enriched = baseRows
            .map((row) => {
                const quota = this.resolveQuotaOption(row);
                const category = this.resolveCategoryOption(row);
                const institute = this.resolveInstituteSummary(row);
                const course = this.resolveCourseOption(row);
                const rank = row.aiRank ?? row.stateRank ?? 0;

                const allMappings = (row.candidateKey
                    ? siblingsByKey.get(row.candidateKey) ?? []
                    : []
                )
                    .filter((sib) => sib.id !== row.id)
                    .map((sib) => ({
                        counsellingTypeId: sib.counsellingTypeId,
                        counsellingName: sib.counsellingType?.name ?? '',
                        session: extractSessionYear(sib.session) || query.session,
                        round: (() => {
                            const n = Number(normalizeRoundValue(sib.round));
                            return Number.isFinite(n) ? n : sib.round;
                        })(),
                        rank: sib.aiRank ?? sib.stateRank ?? 0,
                        institute: sib.instituteName ?? sib.college?.name ?? null,
                        course: sib.programName ?? sib.collegeSeat?.programName ?? null,
                        admitted: sib.admitted ?? null,
                    }))
                    .sort(
                        (a, b) =>
                            a.session - b.session ||
                            compareRoundStrings(String(a.round), String(b.round)) ||
                            a.counsellingName.localeCompare(b.counsellingName),
                    );

                return { row, quota, category, institute, course, rank, mappings: allMappings };
            })
            .filter(({ row, quota, category, institute, course, rank, mappings }) => {
                if (typeof query.admitted === 'boolean' && row.admitted !== query.admitted) {
                    return false;
                }
                if (
                    query.joinedOnly &&
                    row.admitted !== true &&
                    row.joinedStatus?.trim().toLowerCase() !== 'joined'
                ) {
                    return false;
                }
                if (query.onlyMapped && mappings.length === 0) {
                    return false;
                }
                if (!matchesOptionFilter(quota?.id, quota?.name, query.quotaId)) {
                    return false;
                }
                if (!matchesOptionFilter(category?.id, category?.name, query.categoryId)) {
                    return false;
                }
                if (!matchesOptionFilter(institute?.id, institute?.name, query.instituteId)) {
                    return false;
                }
                if (!matchesOptionFilter(course?.id, course?.name, query.courseId)) {
                    return false;
                }
                if (
                    query.state?.length &&
                    !matchesOptionFilter(
                        institute?.state ? toStableId('state', institute.state) : null,
                        institute?.state,
                        query.state,
                    )
                ) {
                    return false;
                }

                if (typeof query.aiRankMin === 'number') {
                    if (row.aiRank === null || row.aiRank < query.aiRankMin) return false;
                }
                if (typeof query.aiRankMax === 'number') {
                    if (row.aiRank === null || row.aiRank > query.aiRankMax) return false;
                }
                if (typeof query.stateRankMin === 'number') {
                    if (row.stateRank === null || row.stateRank < query.stateRankMin) return false;
                }
                if (typeof query.stateRankMax === 'number') {
                    if (row.stateRank === null || row.stateRank > query.stateRankMax) return false;
                }

                if (query.mappedCounsellingTypeId?.length || mappedRoundsFilter.length) {
                    const hasMatchingMapping = mappings.some((m) => {
                        const ctMatch =
                            !query.mappedCounsellingTypeId?.length ||
                            matchesOptionFilter(
                                m.counsellingTypeId,
                                m.counsellingName,
                                query.mappedCounsellingTypeId,
                            );
                        const roundMatch =
                            mappedRoundsFilter.length === 0 ||
                            mappedRoundsFilter.includes(normalizeRoundValue(String(m.round)));
                        return ctMatch && roundMatch;
                    });
                    if (!hasMatchingMapping) {
                        return false;
                    }
                }

                if (searchTerm) {
                    const haystack = [
                        String(rank),
                        row.aiRank ? String(row.aiRank) : '',
                        row.stateRank ? String(row.stateRank) : '',
                        institute?.name,
                        institute?.state,
                        course?.name,
                        quota?.name,
                        category?.name,
                        ...mappings.flatMap((m) => [
                            m.counsellingName,
                            m.institute ?? '',
                            m.course ?? '',
                        ]),
                    ]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase();
                    if (!haystack.includes(searchTerm)) {
                        return false;
                    }
                }

                return true;
            });

        enriched.sort((a, b) => {
            const rankA = a.rank || Number.MAX_SAFE_INTEGER;
            const rankB = b.rank || Number.MAX_SAFE_INTEGER;
            if (rankA !== rankB) return rankA - rankB;
            return (
                (a.institute?.name ?? '').localeCompare(b.institute?.name ?? '') ||
                (a.course?.name ?? '').localeCompare(b.course?.name ?? '') ||
                a.row.id.localeCompare(b.row.id)
            );
        });

        const total = enriched.length;
        const start = (safePage - 1) * safeLimit;
        const paged = enriched.slice(start, start + safeLimit);
        const parsedRoundNum = Number(normalizedTargetRound);

        return {
            data: {
                counsellingTypeId: ct.id,
                counsellingName: ct.name,
                session: query.session,
                round: Number.isFinite(parsedRoundNum) ? parsedRoundNum : normalizedTargetRound,
                total,
                page: safePage,
                limit: safeLimit,
                hasMore: start + safeLimit < total,
                meritList: {
                    published: meritListPublished,
                    message: meritListPublished
                        ? 'Merit list available.'
                        : 'Merit list not published by the counselling authority yet.',
                },
                records: paged.map(({ row, quota, category, institute, course, rank, mappings }) => ({
                    id: row.id,
                    rank,
                    quota,
                    category,
                    institute,
                    course,
                    admitted: row.admitted ?? null,
                    mappings,
                })),
            },
        };
    }

    async importAllotments(
        buffer: Buffer,
        originalName: string,
    ): Promise<ToolsImportResult> {
        const parsedRows = await parseToolsImportFile(
            buffer,
            originalName,
            'allotment-mapping',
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

            if (!d.counsellingtype || !d.session || !d.round) {
                addError('counsellingType, session, and round are required');
                continue;
            }

            const aiRank = d.airank ? Number(d.airank) : null;
            const stateRank = d.staterank ? Number(d.staterank) : null;
            if (
                (aiRank !== null && (!Number.isInteger(aiRank) || aiRank < 1)) ||
                (stateRank !== null && (!Number.isInteger(stateRank) || stateRank < 1))
            ) {
                addError('aiRank and stateRank must be positive integers');
                continue;
            }

            try {
                const [ct, session, course] = await Promise.all([
                    this.counsellingTypesService.findOrCreate(d.counsellingtype),
                    this.sessionsService.findOrCreate(d.session),
                    d.course ? this.coursesService.findOrCreate(d.course) : Promise.resolve(null),
                ]);

                let matchedCollege: College | null = null;
                if (d.institutename?.trim()) {
                    matchedCollege = await this.collegeRepository.findOne({
                        where: d.state?.trim()
                            ? { name: d.institutename.trim(), state: d.state.trim() }
                            : { name: d.institutename.trim() },
                    });
                }

                const entity = this.allotmentRepository.create({
                    counsellingTypeId: ct.id,
                    sessionId: session.id,
                    courseId: course?.id ?? null,
                    collegeId: matchedCollege?.id ?? null,
                    candidateKey: d.candidatekey?.trim() || null,
                    round: normalizeRoundValue(d.round),
                    aiRank,
                    stateRank,
                    quotaName: d.quotaname?.trim() || null,
                    categoryName: d.categoryname?.trim() || null,
                    instituteName: d.institutename?.trim() || matchedCollege?.name || null,
                    state: d.state?.trim() || matchedCollege?.state || null,
                    instituteType:
                        d.institutetype?.trim().toUpperCase() ||
                        matchedCollege?.instituteType ||
                        null,
                    programName: d.programname?.trim() || null,
                    courseType: d.coursetype?.trim() || null,
                    degreeType: d.degreetype?.trim() || null,
                    admitted: parseOptionalBooleanCell(d.admitted),
                    admissionStatus: d.admissionstatus?.trim() || null,
                    joinedStatus: d.joinedstatus?.trim() || null,
                    isUnallottedMeritCandidate:
                        parseOptionalBooleanCell(d.isunallottedmeritcandidate) === true,
                    isPublished: parseOptionalBooleanCell(d.ispublished) ?? true,
                });

                await this.allotmentRepository.save(entity);
                result.processed++;
            } catch (err) {
                addError(err instanceof Error ? err.message : 'Failed to import row');
            }
        }

        return result;
    }
}
