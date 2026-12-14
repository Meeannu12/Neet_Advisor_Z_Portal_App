import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CandidateAllotment } from '../entities/candidate-allotment.entity.js';
import { User } from '../../users/entities/user.entity.js';
import {
    formatClinicalTypeOption,
    formatDegreeTypeOption,
    formatInstituteTypeOption,
    toStableId,
    type OptionDto,
} from '../../../common/utils/explore-query.util.js';
import {
    addOption,
    compareRoundStrings,
    extractSessionYear,
    matchesOptionFilter,
    normalizeRoundValue,
    resolveUserScopedCourseId,
    sortOptionsAlpha,
} from '../utils/tools-query.util.js';
import type {
    QueryRankScanDto,
    QueryRankScanOptionsDto,
} from '../dto/tools.dto.js';

@Injectable()
export class RankScanService {
    constructor(
        @InjectRepository(CandidateAllotment)
        private readonly allotmentRepository: Repository<CandidateAllotment>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    private async loadPublishedRankRows(scopedCourseId?: string) {
        const qb = this.allotmentRepository
            .createQueryBuilder('row')
            .leftJoinAndSelect('row.counsellingType', 'ct')
            .leftJoinAndSelect('row.session', 'session')
            .leftJoinAndSelect('row.college', 'college')
            .leftJoinAndSelect('row.collegeSeat', 'seat')
            .where('row.isPublished = :published', { published: true })
            .andWhere('row.isUnallottedMeritCandidate = :unallotted', {
                unallotted: false,
            });

        if (scopedCourseId) {
            qb.andWhere('(row.courseId IS NULL OR row.courseId = :courseId)', {
                courseId: scopedCourseId,
            });
        }

        return qb.getMany();
    }

    async getOptions(
        query: QueryRankScanOptionsDto,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );
        const rows = await this.loadPublishedRankRows(scopedCourseId);

        const sessionSet = new Set<number>();
        for (const r of rows) {
            const yr = extractSessionYear(r.session);
            if (yr >= 2000) sessionSet.add(yr);
        }
        const sessions = Array.from(sessionSet).sort((a, b) => b - a);

        const filteredBySession =
            typeof query.session === 'number'
                ? rows.filter((r) => extractSessionYear(r.session) === query.session)
                : rows;

        const roundSet = new Set<string>();
        const quotaMap = new Map<string, OptionDto>();
        const categoryMap = new Map<string, OptionDto>();
        const stateMap = new Map<string, OptionDto>();
        const instituteMap = new Map<string, OptionDto>();
        const instituteTypeMap = new Map<string, OptionDto>();
        const courseMap = new Map<string, OptionDto>();
        const courseTypeMap = new Map<string, OptionDto>();
        const degreeTypeMap = new Map<string, OptionDto>();
        const counsellingMap = new Map<string, OptionDto>();
        const admissionStatusSet = new Set<string>();
        const joinedStatusSet = new Set<string>();

        for (const row of filteredBySession) {
            roundSet.add(normalizeRoundValue(row.round));

            addOption(
                quotaMap,
                'quota',
                undefined,
                row.quotaName ?? row.collegeSeat?.quotaName,
            );
            addOption(
                categoryMap,
                'cat',
                row.categoryName?.trim().toLowerCase(),
                row.categoryName,
            );

            const stateName = row.state?.trim() || row.college?.state?.trim();
            addOption(stateMap, 'state', undefined, stateName);

            const instName = row.instituteName?.trim() || row.college?.name?.trim();
            if (instName) {
                addOption(instituteMap, 'inst', row.collegeId ?? undefined, instName);
            }

            const rawInstType = row.instituteType ?? row.college?.instituteType;
            if (rawInstType) {
                const instTypeOpt = formatInstituteTypeOption(rawInstType);
                instituteTypeMap.set(instTypeOpt.id, instTypeOpt);
            }

            const programName =
                row.programName?.trim() || row.collegeSeat?.programName?.trim();
            if (programName) {
                addOption(courseMap, 'course', row.collegeSeatId ?? undefined, programName);
            }

            const ctOpt = formatClinicalTypeOption(
                row.courseType ?? row.collegeSeat?.courseType,
            );
            if (ctOpt) courseTypeMap.set(ctOpt.id, ctOpt);

            const dtOpt = formatDegreeTypeOption(
                row.degreeType ?? row.collegeSeat?.degreeType,
            );
            if (dtOpt) degreeTypeMap.set(dtOpt.id, dtOpt);

            if (row.counsellingType) {
                counsellingMap.set(row.counsellingType.id, {
                    id: row.counsellingType.id,
                    name: row.counsellingType.name,
                });
            }

            if (row.admissionStatus?.trim()) {
                admissionStatusSet.add(row.admissionStatus.trim());
            }
            if (row.joinedStatus?.trim()) {
                joinedStatusSet.add(row.joinedStatus.trim());
            }
        }

        return {
            data: {
                sessions,
                filters: {
                    rounds: Array.from(roundSet).sort(compareRoundStrings),
                    quotas: sortOptionsAlpha(quotaMap),
                    categories: sortOptionsAlpha(categoryMap),
                    states: sortOptionsAlpha(stateMap),
                    institutes: sortOptionsAlpha(instituteMap),
                    instituteTypes: sortOptionsAlpha(instituteTypeMap),
                    courses: sortOptionsAlpha(courseMap),
                    courseTypes: sortOptionsAlpha(courseTypeMap),
                    degreeTypes: sortOptionsAlpha(degreeTypeMap),
                    counsellings: sortOptionsAlpha(counsellingMap),
                    admissionStatuses: Array.from(admissionStatusSet).sort(),
                    joinedStatuses: Array.from(joinedStatusSet).sort(),
                },
            },
        };
    }

    async getRecords(
        query: QueryRankScanDto,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );
        const safeLimit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);

        const rows = await this.loadPublishedRankRows(scopedCourseId);
        const roundsFilter = query.rounds?.map((r) => normalizeRoundValue(r)) ?? [];
        const searchTerm = query.search?.trim().toLowerCase();

        const filtered = rows
            .filter((row) => extractSessionYear(row.session) === query.session)
            .map((row) => {
                const round = normalizeRoundValue(row.round);
                const state = row.state?.trim() || row.college?.state?.trim() || null;
                const instName = row.instituteName?.trim() || row.college?.name?.trim() || '';
                const institute = instName
                    ? { id: row.collegeId ?? toStableId('inst', instName), name: instName }
                    : null;
                const instTypeRaw = row.instituteType ?? row.college?.instituteType;
                const instituteType = instTypeRaw
                    ? formatInstituteTypeOption(instTypeRaw)
                    : null;
                const programName =
                    row.programName?.trim() || row.collegeSeat?.programName?.trim() || '';
                const course = programName
                    ? {
                          id: row.collegeSeatId ?? toStableId('course', programName),
                          name: programName,
                      }
                    : null;
                const courseType = formatClinicalTypeOption(
                    row.courseType ?? row.collegeSeat?.courseType,
                );
                const degreeType = formatDegreeTypeOption(
                    row.degreeType ?? row.collegeSeat?.degreeType,
                );
                const quotaLabel =
                    row.quotaName?.trim() || row.collegeSeat?.quotaName?.trim() || '';
                const quota = quotaLabel
                    ? { id: toStableId('quota', quotaLabel), name: quotaLabel }
                    : null;
                const categoryLabel = row.categoryName?.trim() || '';
                const category = categoryLabel
                    ? { id: categoryLabel.toLowerCase(), name: categoryLabel }
                    : null;
                const counselling = row.counsellingType
                    ? { id: row.counsellingType.id, name: row.counsellingType.name }
                    : null;
                const admissionStatus =
                    row.admissionStatus?.trim() ||
                    (row.admitted === true
                        ? 'Admitted'
                        : row.admitted === false
                          ? 'Not Admitted'
                          : 'Info NA');
                const joinedStatus = row.joinedStatus?.trim() || 'Info NA';

                return {
                    row,
                    round,
                    state,
                    institute,
                    instituteType,
                    course,
                    courseType,
                    degreeType,
                    quota,
                    category,
                    counselling,
                    admissionStatus,
                    joinedStatus,
                };
            })
            .filter((item) => {
                if (typeof query.aiRankMin === 'number') {
                    if (item.row.aiRank === null || item.row.aiRank < query.aiRankMin) {
                        return false;
                    }
                }
                if (typeof query.aiRankMax === 'number') {
                    if (item.row.aiRank === null || item.row.aiRank > query.aiRankMax) {
                        return false;
                    }
                }
                if (typeof query.stateRankMin === 'number') {
                    if (
                        item.row.stateRank === null ||
                        item.row.stateRank < query.stateRankMin
                    ) {
                        return false;
                    }
                }
                if (typeof query.stateRankMax === 'number') {
                    if (
                        item.row.stateRank === null ||
                        item.row.stateRank > query.stateRankMax
                    ) {
                        return false;
                    }
                }
                if (roundsFilter.length > 0 && !roundsFilter.includes(item.round)) {
                    return false;
                }
                if (!matchesOptionFilter(item.quota?.id, item.quota?.name, query.quotaIds)) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.category?.id,
                        item.category?.name,
                        query.categoryIds,
                    )
                ) {
                    return false;
                }
                if (
                    query.states?.length &&
                    !matchesOptionFilter(
                        item.state ? toStableId('state', item.state) : null,
                        item.state,
                        query.states,
                    )
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.institute?.id,
                        item.institute?.name,
                        query.instituteIds,
                    )
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.instituteType?.id,
                        item.instituteType?.name,
                        query.instituteTypes,
                    )
                ) {
                    return false;
                }
                if (!matchesOptionFilter(item.course?.id, item.course?.name, query.courseIds)) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.courseType?.id,
                        item.courseType?.name,
                        query.courseTypes,
                    )
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.degreeType?.id,
                        item.degreeType?.name,
                        query.degreeTypes,
                    )
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        item.counselling?.id,
                        item.counselling?.name,
                        query.counsellingTypeIds,
                    )
                ) {
                    return false;
                }
                if (
                    query.admissionStatuses?.length &&
                    !query.admissionStatuses.some(
                        (s) => s.trim().toLowerCase() === item.admissionStatus.toLowerCase(),
                    )
                ) {
                    return false;
                }
                if (
                    query.joinedStatuses?.length &&
                    !query.joinedStatuses.some(
                        (s) => s.trim().toLowerCase() === item.joinedStatus.toLowerCase(),
                    )
                ) {
                    return false;
                }
                if (searchTerm) {
                    const haystack = [
                        item.row.aiRank ? String(item.row.aiRank) : '',
                        item.row.stateRank ? String(item.row.stateRank) : '',
                        item.counselling?.name,
                        item.state,
                        item.institute?.name,
                        item.course?.name,
                        item.quota?.name,
                        item.category?.name,
                        item.admissionStatus,
                        item.joinedStatus,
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

        filtered.sort((a, b) => {
            const rankA = a.row.aiRank ?? a.row.stateRank ?? Number.MAX_SAFE_INTEGER;
            const rankB = b.row.aiRank ?? b.row.stateRank ?? Number.MAX_SAFE_INTEGER;
            if (rankA !== rankB) return rankA - rankB;
            return (
                compareRoundStrings(a.round, b.round) ||
                a.row.id.localeCompare(b.row.id)
            );
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const paged = filtered.slice(start, start + safeLimit);

        return {
            data: {
                session: query.session,
                total,
                page: safePage,
                limit: safeLimit,
                hasMore: start + safeLimit < total,
                records: paged.map((item) => ({
                    id: item.row.id,
                    aiRank: item.row.aiRank ?? null,
                    stateRank: item.row.stateRank ?? null,
                    counselling: item.counselling,
                    round: item.round,
                    state: item.state,
                    institute: item.institute,
                    course: item.course,
                    quota: item.quota,
                    category: item.category,
                    admissionStatus: item.admissionStatus,
                    joinedStatus: item.joinedStatus,
                })),
            },
        };
    }
}
