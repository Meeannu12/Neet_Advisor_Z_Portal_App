import {
    BadRequestException,
    HttpException,
    HttpStatus,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { SeatAllotment } from './entities/seat-allotment.entity.js';
import { SeatMatrix } from './entities/seat-matrix.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';
import { ChoiceListItem } from '../choice-lists/entities/choice-list-item.entity.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CollegesService } from '../colleges/colleges.service.js';
import {
    CandidateCategory,
    CounsellingRound,
    InstituteType,
    RankType,
} from '../colleges/constants/counselling.constants.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    matchSessionIdsForYear,
    normalizeCandidateCategory,
    normalizeInstituteTypes,
    toCanonicalSessionYear,
} from '../colleges/utils/counselling-normalizer.util.js';
import {
    InsightsCanonicalSessions,
    QueryInsightsDetailDto,
    QueryInsightsDto,
    QueryInsightsFiltersDto,
    type InsightsReportType,
} from './dto/query-insights.dto.js';
import {
    expandStateFilterValues,
    getCategoryLabel,
    getInstituteTypeLabel,
    getRoundLabel,
    getRoundNumber,
    getStateCode,
    inferDegreeType,
} from './utils/insights-mapping.util.js';
import {
    parseInsightsImportFile,
    type InsightsImportType,
} from './utils/insights-import-parser.util.js';

export interface InsightsImportResult {
    type: InsightsImportType;
    totalRows: number;
    processed: number;
    skipped: number;
    errors: { row: number; reason: string }[];
}

export interface ChoiceListRefItem {
    choiceListId: string;
    title: string;
    priorityOrder: number;
}

export interface ClosingRankHistoryItem {
    session: string;
    round: CounsellingRound;
    rankType: RankType;
    categoryId: CandidateCategory;
    stateId?: string | null;
    rank: number | null;
    displayCount: number | null;
}

export interface AllotmentRankEntry {
    rankType: RankType;
    value: number;
    stateId: string | null;
}

const COMMON_BASE_QUERY_KEYS = new Set([
    'counsellingTypeId',
    'session',
    'page',
    'limit',
    'search',
    'sortBy',
    'sortOrder',
    'states',
    'instituteIds',
    'quotas',
    'courseIds',
    'feeMin',
    'feeMax',
    'bondYearsMin',
    'bondYearsMax',
    'bedsMin',
    'bedsMax',
]);

const REPORT_SPECIFIC_QUERY_KEYS: Record<InsightsReportType, Set<string>> = {
    allotments: new Set([
        ...COMMON_BASE_QUERY_KEYS,
        'rankMin',
        'rankMax',
        'rankType',
        'rounds',
        'categories',
        'instituteTypes',
        'courseTypes',
        'degreeTypes',
    ]),
    'closing-ranks': new Set([
        ...COMMON_BASE_QUERY_KEYS,
        'rankMin',
        'rankMax',
        'rankType',
        'rounds',
        'categories',
        'instituteTypes',
        'courseTypes',
        'degreeTypes',
    ]),
    'seat-matrix': new Set([
        ...COMMON_BASE_QUERY_KEYS,
        'rankHistorySession',
        'rounds',
        'categories',
        'instituteTypes',
        'courseTypes',
        'degreeTypes',
    ]),
    'fees-stipend-bond': new Set(COMMON_BASE_QUERY_KEYS),
};

const REPORT_FILTER_FACETS: Record<InsightsReportType, Set<string>> = {
    allotments: new Set([
        'rank',
        'rounds',
        'quotas',
        'categories',
        'states',
        'instituteIds',
        'instituteTypes',
        'beds',
        'fee',
        'bondYears',
        'courses',
        'courseIds',
        'courseTypes',
        'degreeTypes',
    ]),
    'closing-ranks': new Set([
        'rank',
        'rounds',
        'quotas',
        'categories',
        'states',
        'instituteIds',
        'instituteTypes',
        'beds',
        'fee',
        'bondYears',
        'courses',
        'courseIds',
        'courseTypes',
        'degreeTypes',
    ]),
    'seat-matrix': new Set([
        'rounds',
        'quotas',
        'categories',
        'states',
        'instituteIds',
        'instituteTypes',
        'beds',
        'fee',
        'bondYears',
        'courses',
        'courseIds',
        'courseTypes',
        'degreeTypes',
    ]),
    'fees-stipend-bond': new Set([
        'states',
        'instituteIds',
        'quotas',
        'courseIds',
        'courses',
        'fee',
        'bondYears',
        'beds',
    ]),
};

@Injectable()
export class InsightsService {
    constructor(
        @InjectRepository(SeatAllotment)
        private readonly allotmentRepository: Repository<SeatAllotment>,
        @InjectRepository(SeatMatrix)
        private readonly seatMatrixRepository: Repository<SeatMatrix>,
        @InjectRepository(ClosingRank)
        private readonly closingRankRepository: Repository<ClosingRank>,
        @InjectRepository(CollegeSeat)
        private readonly seatRepository: Repository<CollegeSeat>,
        @InjectRepository(Session)
        private readonly sessionRepository: Repository<Session>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        @InjectRepository(ChoiceListItem)
        private readonly choiceListItemRepository: Repository<ChoiceListItem>,
        private readonly counsellingTypesService: CounsellingTypesService,
        private readonly sessionsService: SessionsService,
        private readonly collegesService: CollegesService,
    ) {}

    private throwError(
        status: HttpStatus,
        code: string,
        message: string,
        details: Record<string, unknown> | null = null,
    ): never {
        throw new HttpException({ error: { code, message, details } }, status);
    }

    private assertValidCounsellingIdFormat(counsellingTypeId: string): void {
        if (counsellingTypeId.trim().toLowerCase().startsWith('preview:')) {
            this.throwError(
                HttpStatus.BAD_REQUEST,
                'INVALID_COUNSELLING_ID',
                'Preview counselling IDs cannot be sent to backend APIs.',
                { counsellingTypeId },
            );
        }
    }

    private async resolveCounsellingTypeOrThrow(counsellingTypeId: string) {
        this.assertValidCounsellingIdFormat(counsellingTypeId);
        try {
            return await this.counsellingTypesService.findByIdOrSlugOrThrow(
                counsellingTypeId,
            );
        } catch (err) {
            if (err instanceof NotFoundException) {
                this.throwError(
                    HttpStatus.NOT_FOUND,
                    'NOT_FOUND',
                    'Counselling type not found.',
                    { counsellingTypeId },
                );
            }
            throw err;
        }
    }

    private validateSessionParam(
        report: InsightsReportType,
        rawSession: string,
    ): string {
        const trimmed = rawSession.trim().toUpperCase();
        if (trimmed === 'ALL') {
            if (report !== 'closing-ranks') {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'INVALID_SESSION',
                    'session=ALL is only supported for closing-ranks.',
                    { session: rawSession, report },
                );
            }
            return 'ALL';
        }

        if (!(InsightsCanonicalSessions as readonly string[]).includes(trimmed)) {
            this.throwError(
                HttpStatus.BAD_REQUEST,
                'INVALID_SESSION',
                'session must be 2024, 2025, or 2026 (or ALL for closing-ranks).',
                { session: rawSession, report },
            );
        }
        return trimmed;
    }

    private validateReportQuery(
        report: InsightsReportType,
        query: QueryInsightsDto,
        rawQueryKeys?: string[],
    ): {
        sessionParam: string;
        rankHistorySession?: string;
        closingRankSortTarget?: { year: string; round: CounsellingRound };
    } {
        const allowedKeys = REPORT_SPECIFIC_QUERY_KEYS[report];

        if (rawQueryKeys && rawQueryKeys.length > 0) {
            for (const rawKey of rawQueryKeys) {
                const normalizedKey = rawKey.endsWith('[]')
                    ? rawKey.slice(0, -2)
                    : rawKey;
                if (!allowedKeys.has(normalizedKey)) {
                    this.throwError(
                        HttpStatus.BAD_REQUEST,
                        'UNSUPPORTED_FILTER',
                        'The filter is not supported for this report.',
                        { filter: normalizedKey, report },
                    );
                }
            }
        }

        const checkUnsupportedDtoField = (key: string, value: unknown) => {
            if (
                value !== undefined &&
                (!Array.isArray(value) || value.length > 0) &&
                !allowedKeys.has(key)
            ) {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'UNSUPPORTED_FILTER',
                    'The filter is not supported for this report.',
                    { filter: key, report },
                );
            }
        };

        checkUnsupportedDtoField('rankMin', query.rankMin);
        checkUnsupportedDtoField('rankMax', query.rankMax);
        checkUnsupportedDtoField('rankType', query.rankType);
        checkUnsupportedDtoField('rankHistorySession', query.rankHistorySession);
        checkUnsupportedDtoField('rounds', query.rounds);
        checkUnsupportedDtoField('categories', query.categories);
        checkUnsupportedDtoField('instituteTypes', query.instituteTypes);
        checkUnsupportedDtoField('courseTypes', query.courseTypes);
        checkUnsupportedDtoField('degreeTypes', query.degreeTypes);

        const sessionParam = this.validateSessionParam(report, query.session);

        let rankHistorySession: string | undefined;
        if (query.rankHistorySession !== undefined) {
            const rhs = query.rankHistorySession.trim().toUpperCase();
            if (
                rhs !== 'ALL' &&
                !(InsightsCanonicalSessions as readonly string[]).includes(rhs)
            ) {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'INVALID_QUERY',
                    'rankHistorySession must be 2024, 2025, 2026, or ALL.',
                    { filter: 'rankHistorySession', value: query.rankHistorySession },
                );
            }
            rankHistorySession = rhs;
        }

        if (
            (typeof query.rankMin === 'number' || typeof query.rankMax === 'number') &&
            !query.rankType
        ) {
            this.throwError(
                HttpStatus.BAD_REQUEST,
                'INVALID_QUERY',
                'rankType (AIR or STATE) is required when rankMin/rankMax is supplied.',
                { filter: 'rankType', report },
            );
        }

        const sortBy = query.sortBy ?? 'default';
        let closingRankSortTarget:
            | { year: string; round: CounsellingRound }
            | undefined;

        if (report === 'allotments') {
            const valid = ['default', 'institute', 'fee', 'closingRank', 'choiceNumber'];
            if (!valid.includes(sortBy)) {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'INVALID_SORT',
                    `Unsupported sortBy "${sortBy}" for allotments.`,
                    { sortBy, report },
                );
            }
        } else if (report === 'fees-stipend-bond') {
            const valid = [
                'default',
                'institute',
                'course',
                'fee',
                'stipendYear1',
                'bondYears',
                'beds',
            ];
            if (!valid.includes(sortBy)) {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'INVALID_SORT',
                    `Unsupported sortBy "${sortBy}" for fees-stipend-bond.`,
                    { sortBy, report },
                );
            }
        } else {
            const valid = [
                'default',
                'institute',
                'course',
                'fee',
                'stipendYear1',
                'bondYears',
                'beds',
            ];
            const crMatch = sortBy.match(/^closingRank:(2024|2025|2026):([1-5])$/);
            if (crMatch) {
                closingRankSortTarget = {
                    year: crMatch[1],
                    round: `ROUND_${crMatch[2]}` as CounsellingRound,
                };
            } else if (!valid.includes(sortBy)) {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'INVALID_SORT',
                    `Unsupported sortBy "${sortBy}" for ${report}.`,
                    { sortBy, report },
                );
            }
        }

        return { sessionParam, rankHistorySession, closingRankSortTarget };
    }

    private async resolveScopedCourseId(
        userId?: string,
        userRole?: string,
    ): Promise<string | undefined> {
        if (!userId || userRole === UserRole.ADMIN) {
            return undefined;
        }
        const user = await this.userRepository.findOne({
            where: { id: userId },
            select: ['id', 'courseId'],
        });
        return user?.courseId ?? undefined;
    }

    private async loadActiveSessions(): Promise<{
        sessions: Session[];
        availableYears: string[];
    }> {
        const sessions = await this.sessionRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });
        const yearSet = new Set<string>(InsightsCanonicalSessions);
        for (const s of sessions) {
            const canonical = toCanonicalSessionYear(s.name);
            if (/^\d{4}$/.test(canonical)) {
                yearSet.add(canonical);
            }
        }
        return {
            sessions,
            availableYears: Array.from(yearSet).sort(),
        };
    }

    private applyCommonSeatFilters<
        T extends SeatAllotment | ClosingRank | SeatMatrix | CollegeSeat,
    >(
        qb: SelectQueryBuilder<T>,
        query: QueryInsightsDto,
        counsellingTypeId: string,
        scopedCourseId?: string,
    ): void {
        qb.andWhere('seat.counsellingTypeId = :counsellingTypeId', { counsellingTypeId })
            .andWhere('seat.isActive = :seatActive', { seatActive: true })
            .andWhere('college.isActive = :collegeActive', { collegeActive: true });

        if (scopedCourseId) {
            qb.andWhere('seat.courseId = :scopedCourseId', { scopedCourseId });
        }

        if (query.search?.trim()) {
            qb.andWhere(
                '(college.name ILIKE :search OR college.city ILIKE :search OR college.state ILIKE :search OR seat.programName ILIKE :search OR seat.quotaName ILIKE :search)',
                { search: `%${query.search.trim()}%` },
            );
        }

        if (query.quotas && query.quotas.length > 0) {
            qb.andWhere('LOWER(seat.quotaName) IN (:...quotas)', {
                quotas: query.quotas.map((q) => q.toLowerCase()),
            });
        }

        if (query.states && query.states.length > 0) {
            const expandedStates = expandStateFilterValues(query.states);
            if (expandedStates.length > 0) {
                qb.andWhere('LOWER(college.state) IN (:...states)', {
                    states: expandedStates,
                });
            }
        }

        if (query.instituteIds && query.instituteIds.length > 0) {
            qb.andWhere('college.id IN (:...instituteIds)', {
                instituteIds: query.instituteIds,
            });
        }

        if (query.instituteTypes && query.instituteTypes.length > 0) {
            const normalizedTypes = normalizeInstituteTypes(query.instituteTypes);
            if (normalizedTypes.length > 0) {
                qb.andWhere('UPPER(college.instituteType) IN (:...instituteTypes)', {
                    instituteTypes: normalizedTypes,
                });
            }
        }

        if (typeof query.bedsMin === 'number') {
            qb.andWhere('college.bedsCount IS NOT NULL AND college.bedsCount >= :bedsMin', {
                bedsMin: query.bedsMin,
            });
        }
        if (typeof query.bedsMax === 'number') {
            qb.andWhere('college.bedsCount IS NOT NULL AND college.bedsCount <= :bedsMax', {
                bedsMax: query.bedsMax,
            });
        }

        if (typeof query.feeMin === 'number') {
            qb.andWhere('seat.annualTuitionFee >= :feeMin', { feeMin: query.feeMin });
        }
        if (typeof query.feeMax === 'number') {
            qb.andWhere('seat.annualTuitionFee <= :feeMax', { feeMax: query.feeMax });
        }

        if (typeof query.bondYearsMin === 'number') {
            qb.andWhere('seat.bondYears >= :bondYearsMin', {
                bondYearsMin: query.bondYearsMin,
            });
        }
        if (typeof query.bondYearsMax === 'number') {
            qb.andWhere('seat.bondYears <= :bondYearsMax', {
                bondYearsMax: query.bondYearsMax,
            });
        }

        if (query.courseIds && query.courseIds.length > 0) {
            qb.andWhere('LOWER(seat.programName) IN (:...courseIds)', {
                courseIds: query.courseIds.map((c) => c.toLowerCase()),
            });
        }

        if (query.courseTypes && query.courseTypes.length > 0) {
            qb.andWhere('LOWER(seat.courseType) IN (:...courseTypes)', {
                courseTypes: query.courseTypes.map((c) => c.toLowerCase()),
            });
        }

        if (query.degreeTypes && query.degreeTypes.length > 0) {
            qb.andWhere('LOWER(seat.degreeType) IN (:...degreeTypes)', {
                degreeTypes: query.degreeTypes.map((d) => d.toLowerCase()),
            });
        }
    }

    private applyStandardSort<
        T extends SeatAllotment | ClosingRank | SeatMatrix | CollegeSeat,
    >(
        qb: SelectQueryBuilder<T>,
        sortBy: string,
        sortOrder: 'asc' | 'desc',
        opts: {
            rankColumn?: string;
            choiceNumberColumn?: string;
            idColumn: string;
        },
    ): void {
        const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
        switch (sortBy) {
            case 'institute':
                qb.orderBy('college.name', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'course':
                qb.orderBy('seat.programName', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'fee':
                qb.orderBy('seat.annualTuitionFee', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'stipendYear1':
                qb.orderBy('seat.stipendAmount', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'bondYears':
                qb.orderBy('seat.bondYears', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'beds':
                qb.orderBy('college.bedsCount', direction, 'NULLS LAST').addOrderBy(
                    opts.idColumn,
                    'ASC',
                );
                break;
            case 'choiceNumber':
                if (opts.choiceNumberColumn) {
                    qb.orderBy(opts.choiceNumberColumn, direction, 'NULLS LAST').addOrderBy(
                        opts.idColumn,
                        'ASC',
                    );
                } else {
                    qb.orderBy(opts.idColumn, 'ASC');
                }
                break;
            case 'closingRank':
                if (opts.rankColumn) {
                    qb.orderBy(opts.rankColumn, direction, 'NULLS LAST').addOrderBy(
                        opts.idColumn,
                        'ASC',
                    );
                } else {
                    qb.orderBy(opts.idColumn, 'ASC');
                }
                break;
            default:
                if (opts.rankColumn) {
                    qb.orderBy(opts.rankColumn, 'ASC', 'NULLS LAST').addOrderBy(
                        opts.idColumn,
                        'ASC',
                    );
                } else {
                    qb.orderBy(opts.idColumn, 'ASC');
                }
                break;
        }
    }

    private async batchLoadSeatContext(
        seatIds: string[],
        userId?: string,
        rankTypeFilter?: RankType,
        historySessionFilter?: string,
    ): Promise<{
        closingRanksBySeat: Map<string, ClosingRankHistoryItem[]>;
        choiceRefsBySeat: Map<string, ChoiceListRefItem[]>;
    }> {
        const closingRanksBySeat = new Map<string, ClosingRankHistoryItem[]>();
        const choiceRefsBySeat = new Map<string, ChoiceListRefItem[]>();

        if (seatIds.length === 0) {
            return { closingRanksBySeat, choiceRefsBySeat };
        }

        const uniqueSeatIds = Array.from(new Set(seatIds));

        const [closingRanks, choiceItems] = await Promise.all([
            this.closingRankRepository.find({
                where: {
                    collegeSeatId: In(uniqueSeatIds),
                    ...(rankTypeFilter ? { rankType: rankTypeFilter } : {}),
                },
                relations: { session: true },
            }),
            userId
                ? this.choiceListItemRepository
                      .createQueryBuilder('item')
                      .innerJoinAndSelect('item.choiceList', 'list')
                      .where('item.collegeSeatId IN (:...seatIds)', {
                          seatIds: uniqueSeatIds,
                      })
                      .andWhere('list.userId = :userId', { userId })
                      .getMany()
                : Promise.resolve([]),
        ]);

        for (const cr of closingRanks) {
            const canonicalYear = cr.session?.name
                ? toCanonicalSessionYear(cr.session.name)
                : '';

            if (
                historySessionFilter &&
                historySessionFilter !== 'ALL' &&
                canonicalYear !== historySessionFilter
            ) {
                continue;
            }

            const list = closingRanksBySeat.get(cr.collegeSeatId) ?? [];
            const item: ClosingRankHistoryItem = {
                session: canonicalYear,
                round: cr.round,
                rankType: cr.rankType ?? RankType.AIR,
                categoryId: cr.candidateCategory,
                rank: cr.closingRank ?? null,
                displayCount: cr.displayCount ?? null,
            };
            if ((cr.rankType ?? RankType.AIR) === RankType.STATE) {
                item.stateId = cr.stateId ?? null;
            }
            list.push(item);
            closingRanksBySeat.set(cr.collegeSeatId, list);
        }

        for (const list of closingRanksBySeat.values()) {
            list.sort((a, b) => {
                const sessionCmp = a.session.localeCompare(b.session);
                if (sessionCmp !== 0) return sessionCmp;
                return a.round.localeCompare(b.round);
            });
        }

        for (const item of choiceItems) {
            const refs = choiceRefsBySeat.get(item.collegeSeatId) ?? [];
            refs.push({
                choiceListId: item.choiceListId,
                title: item.choiceList?.title ?? '',
                priorityOrder: item.priorityOrder,
            });
            choiceRefsBySeat.set(item.collegeSeatId, refs);
        }

        return { closingRanksBySeat, choiceRefsBySeat };
    }

    private formatSharedBase(params: {
        id: string;
        seat: CollegeSeat;
        sessionYear: string;
        round?: CounsellingRound | null;
        category?: CandidateCategory | null;
        remarks?: string | null;
        updatedAt: Date;
    }) {
        const { seat } = params;
        const college = seat.college;
        const stateCode = getStateCode(college.state);
        const category = params.category ?? null;
        const round = params.round ?? null;
        const degreeName = seat.degreeType ?? inferDegreeType(seat.programName);

        return {
            id: params.id,
            institute: {
                id: college.id,
                name: college.name,
                city: college.city,
                state: { id: stateCode, name: college.state },
                address: [college.city, college.state].filter(Boolean).join(', '),
                type: {
                    id: college.instituteType,
                    name: getInstituteTypeLabel(college.instituteType),
                },
                beds: college.bedsCount ?? null,
            },
            course: {
                id: seat.programName,
                name: seat.programName,
                type: seat.courseType
                    ? {
                          id: seat.courseType.trim().toUpperCase().replace(/\s+/g, '_'),
                          name: seat.courseType.trim(),
                      }
                    : null,
                degreeType: degreeName
                    ? { id: degreeName.trim().toUpperCase(), name: degreeName.trim() }
                    : null,
            },
            round: round
                ? {
                      id: round,
                      name: getRoundLabel(round),
                      number: getRoundNumber(round),
                  }
                : null,
            quota: { id: seat.quotaName, name: seat.quotaName },
            category: category
                ? { id: category, name: getCategoryLabel(category) }
                : null,
            fee: {
                annualTuition: seat.annualTuitionFee,
                currency: 'INR',
                hostelFee: seat.hostelFee ?? null,
                hostelFeeDescription: seat.hostelFeeDescription ?? null,
                updatedFor: params.sessionYear || null,
                remarks: seat.feeRemarks ?? null,
            },
            bond: {
                years: seat.bondYears,
                penalty:
                    seat.bondPenalty !== null && seat.bondPenalty !== undefined
                        ? Number(seat.bondPenalty)
                        : null,
                currency: 'INR',
                updatedFor: params.sessionYear || null,
                remarks: seat.bondRemarks ?? null,
            },
            stipend: {
                year1: seat.stipendAmount ?? null,
                year2: seat.stipendYear2 ?? null,
                year3: seat.stipendYear3 ?? null,
                currency: 'INR',
                updatedFor: params.sessionYear || null,
                remarks: seat.stipendRemarks ?? null,
            },
            deductionDetails: seat.deductionDetails ?? [],
            remarks: params.remarks ?? seat.remarks ?? null,
            updatedAt: params.updatedAt,
        };
    }

    private sortRecordsByClosingRank<
        T extends { id: string; closingRanks: ClosingRankHistoryItem[] },
    >(
        records: T[],
        target: { year: string; round: CounsellingRound },
        sortOrder: 'asc' | 'desc',
    ): T[] {
        const dir = sortOrder === 'desc' ? -1 : 1;
        const getTargetRank = (rec: { closingRanks: ClosingRankHistoryItem[] }) => {
            const match = rec.closingRanks.find(
                (cr) => cr.session === target.year && cr.round === target.round,
            );
            return typeof match?.rank === 'number' ? match.rank : null;
        };

        return [...records].sort((a, b) => {
            const ra = getTargetRank(a);
            const rb = getTargetRank(b);
            if (ra === null && rb === null) return a.id.localeCompare(b.id);
            if (ra === null) return 1;
            if (rb === null) return -1;
            if (ra !== rb) return (ra - rb) * dir;
            return a.id.localeCompare(b.id);
        });
    }

    async getReport(
        report: InsightsReportType,
        query: QueryInsightsDto,
        userId?: string,
        userRole?: string,
        rawQueryKeys?: string[],
    ) {
        const { sessionParam, rankHistorySession, closingRankSortTarget } =
            this.validateReportQuery(report, query, rawQueryKeys);

        const safeLimit = Math.min(Math.max(Number(query.limit) || 30, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;
        const sortBy = query.sortBy ?? 'default';
        const sortOrder = query.sortOrder === 'desc' ? 'desc' : 'asc';

        const [ct, { sessions, availableYears }, scopedCourseId] = await Promise.all([
            this.resolveCounsellingTypeOrThrow(query.counsellingTypeId),
            this.loadActiveSessions(),
            this.resolveScopedCourseId(userId, userRole),
        ]);

        const matchingSessionIds =
            sessionParam === 'ALL'
                ? sessions.map((s) => s.id)
                : matchSessionIdsForYear(sessions, sessionParam);

        if (
            sessionParam !== 'ALL' &&
            matchingSessionIds.length === 0 &&
            report !== 'fees-stipend-bond'
        ) {
            return {
                data: {
                    report,
                    counsellingType: { id: ct.id, name: ct.name },
                    session: sessionParam,
                    total: 0,
                    page: safePage,
                    limit: safeLimit,
                    hasMore: false,
                    availableSessions: availableYears,
                    records: [],
                },
            };
        }

        if (report === 'allotments') {
            const qb = this.allotmentRepository
                .createQueryBuilder('record')
                .innerJoinAndSelect('record.collegeSeat', 'seat')
                .innerJoinAndSelect('seat.college', 'college')
                .innerJoinAndSelect('seat.course', 'course')
                .innerJoinAndSelect('record.session', 'session')
                .where('record.sessionId IN (:...sessionIds)', {
                    sessionIds: matchingSessionIds,
                });

            this.applyCommonSeatFilters(qb, query, ct.id, scopedCourseId);

            if (query.rounds && query.rounds.length > 0) {
                qb.andWhere('UPPER(record.round) IN (:...rounds)', {
                    rounds: query.rounds.map((r) => r.toUpperCase()),
                });
            }
            if (query.categories && query.categories.length > 0) {
                qb.andWhere('UPPER(record.candidateCategory) IN (:...categories)', {
                    categories: query.categories.map((c) => c.toUpperCase()),
                });
            }
            if (query.rankType) {
                qb.andWhere('record.rankType = :rankType', { rankType: query.rankType });
            }
            if (typeof query.rankMin === 'number') {
                qb.andWhere('record.allottedRank >= :rankMin', { rankMin: query.rankMin });
            }
            if (typeof query.rankMax === 'number') {
                qb.andWhere('record.allottedRank <= :rankMax', { rankMax: query.rankMax });
            }

            this.applyStandardSort(qb, sortBy, sortOrder, {
                rankColumn: 'record.allottedRank',
                choiceNumberColumn: 'record.choiceNumber',
                idColumn: 'record.id',
            });
            qb.skip(skip).take(safeLimit);

            const [rows, total] = await qb.getManyAndCount();
            const { closingRanksBySeat, choiceRefsBySeat } =
                await this.batchLoadSeatContext(
                    rows.map((r) => r.collegeSeatId),
                    userId,
                    query.rankType,
                );

            const records = rows.map((row) => {
                const stateCode = getStateCode(row.collegeSeat.college.state);
                const rankEntry: AllotmentRankEntry = {
                    rankType: row.rankType ?? RankType.AIR,
                    value: row.allottedRank,
                    stateId:
                        (row.rankType ?? RankType.AIR) === RankType.STATE
                            ? (row.stateId ?? stateCode)
                            : null,
                };
                return {
                    ...this.formatSharedBase({
                        id: row.id,
                        seat: row.collegeSeat,
                        sessionYear: sessionParam,
                        round: row.round,
                        category: row.candidateCategory,
                        remarks: row.remarks,
                        updatedAt: row.updatedAt,
                    }),
                    allotmentRanks: [rankEntry],
                    choiceNumber: row.choiceNumber ?? null,
                    counsellingTypeId: row.collegeSeat.counsellingTypeId,
                    instituteId: row.collegeSeat.college.id,
                    courseId: row.collegeSeat.programName,
                    quotaId: row.collegeSeat.quotaName,
                    categoryId: row.candidateCategory,
                    vacancies: row.vacancies ?? null,
                    closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                        (cr) => cr.categoryId === row.candidateCategory,
                    ),
                    choiceListReferences: choiceRefsBySeat.get(row.collegeSeatId) ?? [],
                };
            });

            return {
                data: {
                    report,
                    counsellingType: { id: ct.id, name: ct.name },
                    session: sessionParam,
                    total,
                    page: safePage,
                    limit: safeLimit,
                    hasMore: skip + records.length < total,
                    availableSessions: availableYears,
                    records,
                },
            };
        }

        if (report === 'closing-ranks') {
            const qb = this.closingRankRepository
                .createQueryBuilder('record')
                .innerJoinAndSelect('record.collegeSeat', 'seat')
                .innerJoinAndSelect('seat.college', 'college')
                .innerJoinAndSelect('seat.course', 'course')
                .innerJoinAndSelect('record.session', 'session');

            if (matchingSessionIds.length > 0) {
                qb.where('record.sessionId IN (:...sessionIds)', {
                    sessionIds: matchingSessionIds,
                });
            }

            this.applyCommonSeatFilters(qb, query, ct.id, scopedCourseId);

            if (query.rounds && query.rounds.length > 0) {
                qb.andWhere('UPPER(record.round) IN (:...rounds)', {
                    rounds: query.rounds.map((r) => r.toUpperCase()),
                });
            }
            if (query.categories && query.categories.length > 0) {
                qb.andWhere('UPPER(record.candidateCategory) IN (:...categories)', {
                    categories: query.categories.map((c) => c.toUpperCase()),
                });
            }
            if (query.rankType) {
                qb.andWhere('record.rankType = :rankType', { rankType: query.rankType });
            }
            if (typeof query.rankMin === 'number') {
                qb.andWhere('record.closingRank >= :rankMin', { rankMin: query.rankMin });
            }
            if (typeof query.rankMax === 'number') {
                qb.andWhere('record.closingRank <= :rankMax', { rankMax: query.rankMax });
            }

            let rows: ClosingRank[];
            let total: number;

            if (closingRankSortTarget) {
                rows = await qb.getMany();
                total = rows.length;
            } else {
                this.applyStandardSort(qb, sortBy, sortOrder, {
                    rankColumn: 'record.closingRank',
                    idColumn: 'record.id',
                });
                qb.skip(skip).take(safeLimit);
                [rows, total] = await qb.getManyAndCount();
            }

            const { closingRanksBySeat } = await this.batchLoadSeatContext(
                rows.map((r) => r.collegeSeatId),
                undefined,
                query.rankType,
            );

            let formatted = rows.map((row) => ({
                ...this.formatSharedBase({
                    id: row.id,
                    seat: row.collegeSeat,
                    sessionYear:
                        sessionParam === 'ALL'
                            ? toCanonicalSessionYear(row.session?.name ?? '')
                            : sessionParam,
                    round: row.round,
                    category: row.candidateCategory,
                    updatedAt: row.updatedAt,
                }),
                rankType: row.rankType ?? RankType.AIR,
                vacancies: null,
                closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                    (cr) => cr.categoryId === row.candidateCategory,
                ),
            }));

            if (closingRankSortTarget) {
                formatted = this.sortRecordsByClosingRank(
                    formatted,
                    closingRankSortTarget,
                    sortOrder,
                ).slice(skip, skip + safeLimit);
            }

            return {
                data: {
                    report,
                    counsellingType: { id: ct.id, name: ct.name },
                    session: sessionParam,
                    total,
                    page: safePage,
                    limit: safeLimit,
                    hasMore: skip + formatted.length < total,
                    availableSessions: availableYears,
                    records: formatted,
                },
            };
        }

        if (report === 'seat-matrix') {
            const historyFilter = rankHistorySession ?? 'ALL';
            const matrixCount = await this.seatMatrixRepository
                .createQueryBuilder('record')
                .innerJoin('record.collegeSeat', 'seat')
                .where('record.sessionId IN (:...sessionIds)', {
                    sessionIds: matchingSessionIds,
                })
                .andWhere('seat.counsellingTypeId = :counsellingTypeId', {
                    counsellingTypeId: ct.id,
                })
                .getCount();

            if (matrixCount > 0) {
                const qb = this.seatMatrixRepository
                    .createQueryBuilder('record')
                    .innerJoinAndSelect('record.collegeSeat', 'seat')
                    .innerJoinAndSelect('seat.college', 'college')
                    .innerJoinAndSelect('seat.course', 'course')
                    .innerJoinAndSelect('record.session', 'session')
                    .where('record.sessionId IN (:...sessionIds)', {
                        sessionIds: matchingSessionIds,
                    });

                this.applyCommonSeatFilters(qb, query, ct.id, scopedCourseId);

                if (query.rounds && query.rounds.length > 0) {
                    qb.andWhere('UPPER(record.round) IN (:...rounds)', {
                        rounds: query.rounds.map((r) => r.toUpperCase()),
                    });
                }
                if (query.categories && query.categories.length > 0) {
                    qb.andWhere('UPPER(record.candidateCategory) IN (:...categories)', {
                        categories: query.categories.map((c) => c.toUpperCase()),
                    });
                }

                let rows: SeatMatrix[];
                let total: number;

                if (closingRankSortTarget) {
                    rows = await qb.getMany();
                    total = rows.length;
                } else {
                    this.applyStandardSort(qb, sortBy, sortOrder, {
                        idColumn: 'record.id',
                    });
                    qb.skip(skip).take(safeLimit);
                    [rows, total] = await qb.getManyAndCount();
                }

                const { closingRanksBySeat } = await this.batchLoadSeatContext(
                    rows.map((r) => r.collegeSeatId),
                    undefined,
                    undefined,
                    historyFilter,
                );

                let formatted = rows.map((row) => ({
                    ...this.formatSharedBase({
                        id: row.id,
                        seat: row.collegeSeat,
                        sessionYear: sessionParam,
                        round: row.round,
                        category: row.candidateCategory,
                        remarks: row.remarks,
                        updatedAt: row.updatedAt,
                    }),
                    seats: {
                        displayValue:
                            row.displayValue ??
                            (row.availableSeats !== null && row.availableSeats !== undefined
                                ? String(row.availableSeats)
                                : null),
                        sanctioned: row.totalSeats ?? null,
                        available: row.availableSeats ?? null,
                        allotted: row.allottedSeats ?? null,
                        actualVacancies: row.vacancies ?? null,
                    },
                    closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                        (cr) => cr.categoryId === row.candidateCategory,
                    ),
                }));

                if (closingRankSortTarget) {
                    formatted = this.sortRecordsByClosingRank(
                        formatted,
                        closingRankSortTarget,
                        sortOrder,
                    ).slice(skip, skip + safeLimit);
                }

                return {
                    data: {
                        report,
                        counsellingType: { id: ct.id, name: ct.name },
                        session: sessionParam,
                        total,
                        page: safePage,
                        limit: safeLimit,
                        hasMore: skip + formatted.length < total,
                        availableSessions: availableYears,
                        records: formatted,
                    },
                };
            }
        }

        // 'fees-stipend-bond' OR 'seat-matrix' fallback when seat_matrices has 0 rows
        const qb = this.seatRepository
            .createQueryBuilder('seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.course', 'course');

        this.applyCommonSeatFilters(qb, query, ct.id, scopedCourseId);

        let seats: CollegeSeat[];
        let total: number;

        if (closingRankSortTarget && report === 'seat-matrix') {
            seats = await qb.getMany();
            total = seats.length;
        } else {
            this.applyStandardSort(qb, sortBy, sortOrder, {
                idColumn: 'seat.id',
            });
            qb.skip(skip).take(safeLimit);
            [seats, total] = await qb.getManyAndCount();
        }

        const historyFilter =
            report === 'seat-matrix' ? (rankHistorySession ?? 'ALL') : undefined;
        const { closingRanksBySeat } =
            report === 'seat-matrix'
                ? await this.batchLoadSeatContext(
                      seats.map((s) => s.id),
                      undefined,
                      undefined,
                      historyFilter,
                  )
                : { closingRanksBySeat: new Map<string, ClosingRankHistoryItem[]>() };

        let formatted = seats.map((seat) => ({
            ...this.formatSharedBase({
                id: seat.id,
                seat,
                sessionYear: sessionParam,
                round: null,
                category: null,
                updatedAt: seat.updatedAt,
            }),
            ...(report === 'seat-matrix'
                ? {
                      seats: {
                          displayValue:
                              seat.totalSeats !== null && seat.totalSeats !== undefined
                                  ? String(seat.totalSeats)
                                  : null,
                          sanctioned: seat.totalSeats ?? null,
                          available: null,
                          allotted: null,
                          actualVacancies: null,
                      },
                      closingRanks: closingRanksBySeat.get(seat.id) ?? [],
                  }
                : {
                      vacancies: null,
                      closingRanks: [],
                  }),
        }));

        if (closingRankSortTarget && report === 'seat-matrix') {
            formatted = this.sortRecordsByClosingRank(
                formatted,
                closingRankSortTarget,
                sortOrder,
            ).slice(skip, skip + safeLimit);
        }

        return {
            data: {
                report,
                counsellingType: { id: ct.id, name: ct.name },
                session: sessionParam,
                total,
                page: safePage,
                limit: safeLimit,
                hasMore: skip + formatted.length < total,
                availableSessions: availableYears,
                records: formatted,
            },
        };
    }

    async getFilters(
        query: QueryInsightsFiltersDto,
        userId?: string,
        userRole?: string,
    ) {
        const sessionParam = this.validateSessionParam(query.report, query.session);
        const [ct, { sessions }, scopedCourseId] = await Promise.all([
            this.resolveCounsellingTypeOrThrow(query.counsellingTypeId),
            this.loadActiveSessions(),
            this.resolveScopedCourseId(userId, userRole),
        ]);

        const matchingSessionIds =
            sessionParam === 'ALL'
                ? sessions.map((s) => s.id)
                : matchSessionIdsForYear(sessions, sessionParam);

        const seatQb = this.seatRepository
            .createQueryBuilder('seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.course', 'course')
            .where('seat.counsellingTypeId = :counsellingTypeId', {
                counsellingTypeId: ct.id,
            })
            .andWhere('seat.isActive = :seatActive', { seatActive: true })
            .andWhere('college.isActive = :collegeActive', { collegeActive: true });

        if (scopedCourseId) {
            seatQb.andWhere('seat.courseId = :scopedCourseId', { scopedCourseId });
        }

        const seats = await seatQb.getMany();
        const seatIds = seats.map((s) => s.id);

        const roundSet = new Set<string>();
        const categorySet = new Set<string>();
        const rankValues: number[] = [];

        if (seatIds.length > 0 && matchingSessionIds.length > 0) {
            if (query.report === 'allotments') {
                const rows = await this.allotmentRepository.find({
                    where: {
                        collegeSeatId: In(seatIds),
                        sessionId: In(matchingSessionIds),
                    },
                    select: ['round', 'candidateCategory', 'allottedRank'],
                });
                for (const r of rows) {
                    roundSet.add(r.round);
                    categorySet.add(r.candidateCategory);
                    rankValues.push(r.allottedRank);
                }
            } else if (query.report === 'closing-ranks') {
                const rows = await this.closingRankRepository.find({
                    where: {
                        collegeSeatId: In(seatIds),
                        sessionId: In(matchingSessionIds),
                    },
                    select: ['round', 'candidateCategory', 'closingRank'],
                });
                for (const r of rows) {
                    roundSet.add(r.round);
                    categorySet.add(r.candidateCategory);
                    rankValues.push(r.closingRank);
                }
            } else if (query.report === 'seat-matrix') {
                const rows = await this.seatMatrixRepository.find({
                    where: {
                        collegeSeatId: In(seatIds),
                        sessionId: In(matchingSessionIds),
                    },
                    select: ['round', 'candidateCategory'],
                });
                for (const r of rows) {
                    roundSet.add(r.round);
                    categorySet.add(r.candidateCategory);
                }
            }
        }

        const quotas = new Set<string>();
        const states = new Map<string, string>();
        const institutes = new Map<string, string>();
        const instituteTypes = new Set<string>();
        const courses = new Set<string>();
        const courseTypes = new Map<string, string>();
        const degreeTypes = new Map<string, string>();

        const beds: number[] = [];
        const fees: number[] = [];
        const bondYearsList: number[] = [];

        for (const seat of seats) {
            quotas.add(seat.quotaName);
            states.set(getStateCode(seat.college.state), seat.college.state);
            institutes.set(seat.college.id, seat.college.name);
            instituteTypes.add(seat.college.instituteType);
            courses.add(seat.programName);
            if (seat.courseType) {
                courseTypes.set(
                    seat.courseType.trim().toUpperCase().replace(/\s+/g, '_'),
                    seat.courseType.trim(),
                );
            }
            const deg = seat.degreeType ?? inferDegreeType(seat.programName);
            if (deg) {
                degreeTypes.set(deg.trim().toUpperCase(), deg.trim());
            }

            if (typeof seat.college.bedsCount === 'number') {
                beds.push(seat.college.bedsCount);
            }
            fees.push(seat.annualTuitionFee);
            bondYearsList.push(seat.bondYears);
        }

        const minMax = (vals: number[], fallbackMin = 0, fallbackMax = 0) =>
            vals.length > 0
                ? { min: Math.min(...vals), max: Math.max(...vals) }
                : { min: fallbackMin, max: fallbackMax };

        const roundOptions = (
            roundSet.size > 0
                ? Array.from(roundSet)
                : [
                      CounsellingRound.ROUND_1,
                      CounsellingRound.ROUND_2,
                      CounsellingRound.ROUND_3,
                      CounsellingRound.ROUND_4,
                      CounsellingRound.ROUND_5,
                  ]
        )
            .sort()
            .map((r) => ({ id: r, label: getRoundLabel(r) }));

        const categoryOptions = (
            categorySet.size > 0
                ? Array.from(categorySet)
                : Object.values(CandidateCategory)
        )
            .sort()
            .map((c) => ({ id: c, label: getCategoryLabel(c) }));

        const rankRange = minMax(rankValues, 1, 2000000);
        const bedsRange = minMax(beds, 0, 10000);
        const feeRange = minMax(fees, 0, 10000000);
        const bondRange = minMax(bondYearsList, 0, 10);

        const allFacetDefs: Record<string, Record<string, unknown>> = {
            states: {
                key: 'states',
                label: 'State',
                type: 'multiSelect',
                searchable: false,
                options: Array.from(states.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([id, label]) => ({ id, label })),
            },
            instituteIds: {
                key: 'instituteIds',
                label: 'Institute',
                type: 'multiSelect',
                searchable: true,
                options: Array.from(institutes.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([id, label]) => ({ id, label })),
            },
            quotas: {
                key: 'quotas',
                label: 'Quota',
                type: 'multiSelect',
                searchable: false,
                options: Array.from(quotas)
                    .sort()
                    .map((q) => ({ id: q, label: q })),
            },
            courseIds: {
                key: 'courseIds',
                label: 'Course',
                type: 'multiSelect',
                searchable: true,
                options: Array.from(courses)
                    .sort()
                    .map((c) => ({ id: c, label: c })),
            },
            rounds: {
                key: 'rounds',
                label: 'Rounds',
                type: 'multiSelect',
                searchable: false,
                options: roundOptions,
            },
            categories: {
                key: 'categories',
                label: 'Category',
                type: 'multiSelect',
                searchable: false,
                options: categoryOptions,
            },
            instituteTypes: {
                key: 'instituteTypes',
                label: 'Institute type',
                type: 'multiSelect',
                searchable: false,
                options: (instituteTypes.size > 0
                    ? Array.from(instituteTypes)
                    : Object.values(InstituteType)
                )
                    .sort()
                    .map((t) => ({ id: t, label: getInstituteTypeLabel(t) })),
            },
            courseTypes: {
                key: 'courseTypes',
                label: 'Course type',
                type: 'multiSelect',
                searchable: false,
                options: Array.from(courseTypes.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([id, label]) => ({ id, label })),
            },
            degreeTypes: {
                key: 'degreeTypes',
                label: 'Degree type',
                type: 'multiSelect',
                searchable: false,
                options: Array.from(degreeTypes.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([id, label]) => ({ id, label })),
            },
            rank: {
                key: 'rank',
                label: 'Rank',
                type: 'range',
                min: rankRange.min,
                max: rankRange.max,
                step: 1000,
                unit: 'rank',
                rankTypes: [RankType.AIR, RankType.STATE],
            },
            fee: {
                key: 'fee',
                label: 'Fee',
                type: 'range',
                min: feeRange.min,
                max: feeRange.max,
                step: 1000,
                unit: 'INR',
            },
            bondYears: {
                key: 'bondYears',
                label: 'Bond',
                type: 'range',
                min: bondRange.min,
                max: bondRange.max,
                step: 1,
                unit: 'years',
            },
            beds: {
                key: 'beds',
                label: 'Beds',
                type: 'range',
                min: bedsRange.min,
                max: bedsRange.max,
                step: 100,
                unit: 'beds',
            },
        };

        const supportedFacets = REPORT_FILTER_FACETS[query.report];

        if (query.facet?.trim()) {
            const facetKey =
                query.facet.trim() === 'courses' ? 'courseIds' : query.facet.trim();
            const def = allFacetDefs[facetKey];
            if (!def || !supportedFacets.has(facetKey) || def.type !== 'multiSelect') {
                this.throwError(
                    HttpStatus.BAD_REQUEST,
                    'UNSUPPORTED_FILTER',
                    `Unsupported facet "${query.facet}" for ${query.report}.`,
                    { facet: query.facet, report: query.report },
                );
            }

            const search = query.search?.trim().toLowerCase();
            const allOptions = def.options as Array<{ id: string; label: string }>;
            const filtered = search
                ? allOptions.filter(
                      (o) =>
                          o.label.toLowerCase().includes(search) ||
                          o.id.toLowerCase().includes(search),
                  )
                : allOptions;

            const safeLimit = Math.min(Math.max(Number(query.limit) || 30, 1), 100);
            const safePage = Math.max(Number(query.page) || 1, 1);
            const start = (safePage - 1) * safeLimit;
            const paged = filtered.slice(start, start + safeLimit);

            return {
                data: {
                    report: query.report,
                    counsellingTypeId: ct.id,
                    session: sessionParam,
                    facet: facetKey,
                    page: safePage,
                    limit: safeLimit,
                    hasMore: start + paged.length < filtered.length,
                    options: paged,
                },
            };
        }

        const orderedKeys =
            query.report === 'fees-stipend-bond'
                ? ['states', 'instituteIds', 'quotas', 'courseIds', 'fee', 'bondYears', 'beds']
                : query.report === 'seat-matrix'
                  ? [
                        'rounds',
                        'quotas',
                        'categories',
                        'states',
                        'instituteIds',
                        'instituteTypes',
                        'beds',
                        'fee',
                        'bondYears',
                        'courseIds',
                        'courseTypes',
                        'degreeTypes',
                    ]
                  : [
                        'rounds',
                        'quotas',
                        'categories',
                        'states',
                        'instituteIds',
                        'instituteTypes',
                        'rank',
                        'beds',
                        'fee',
                        'bondYears',
                        'courseIds',
                        'courseTypes',
                        'degreeTypes',
                    ];

        const facets = orderedKeys.map((k) => {
            const def = allFacetDefs[k];
            if (def.type === 'multiSelect') {
                return {
                    ...def,
                    options: (def.options as Array<{ id: string; label: string }>).slice(
                        0,
                        30,
                    ),
                };
            }
            return def;
        });

        return {
            data: {
                report: query.report,
                counsellingTypeId: ct.id,
                session: sessionParam,
                facets,
            },
        };
    }

    async getRecordDetail(
        report: InsightsReportType,
        recordId: string,
        query: QueryInsightsDetailDto,
        userId?: string,
    ) {
        const sessionParam = this.validateSessionParam(report, query.session);
        const ct = await this.resolveCounsellingTypeOrThrow(query.counsellingTypeId);

        if (report === 'allotments') {
            const row = await this.allotmentRepository.findOne({
                where: { id: recordId },
                relations: {
                    collegeSeat: { college: true, course: true },
                    session: true,
                },
            });
            if (!row || row.collegeSeat.counsellingTypeId !== ct.id) {
                this.throwError(
                    HttpStatus.NOT_FOUND,
                    'NOT_FOUND',
                    'Allotment record not found.',
                    { report, recordId },
                );
            }
            const { closingRanksBySeat, choiceRefsBySeat } =
                await this.batchLoadSeatContext([row.collegeSeatId], userId, row.rankType);

            const stateCode = getStateCode(row.collegeSeat.college.state);
            return {
                data: {
                    ...this.formatSharedBase({
                        id: row.id,
                        seat: row.collegeSeat,
                        sessionYear: sessionParam,
                        round: row.round,
                        category: row.candidateCategory,
                        remarks: row.remarks,
                        updatedAt: row.updatedAt,
                    }),
                    allotmentRanks: [
                        {
                            rankType: row.rankType ?? RankType.AIR,
                            value: row.allottedRank,
                            stateId:
                                (row.rankType ?? RankType.AIR) === RankType.STATE
                                    ? (row.stateId ?? stateCode)
                                    : null,
                        },
                    ],
                    choiceNumber: row.choiceNumber ?? null,
                    counsellingTypeId: row.collegeSeat.counsellingTypeId,
                    instituteId: row.collegeSeat.college.id,
                    courseId: row.collegeSeat.programName,
                    quotaId: row.collegeSeat.quotaName,
                    categoryId: row.candidateCategory,
                    vacancies: row.vacancies ?? null,
                    closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                        (cr) => cr.categoryId === row.candidateCategory,
                    ),
                    choiceListReferences: choiceRefsBySeat.get(row.collegeSeatId) ?? [],
                },
            };
        }

        if (report === 'closing-ranks') {
            const row = await this.closingRankRepository.findOne({
                where: { id: recordId },
                relations: {
                    collegeSeat: { college: true, course: true },
                    session: true,
                },
            });
            if (!row || row.collegeSeat.counsellingTypeId !== ct.id) {
                this.throwError(
                    HttpStatus.NOT_FOUND,
                    'NOT_FOUND',
                    'Closing rank record not found.',
                    { report, recordId },
                );
            }
            const { closingRanksBySeat } = await this.batchLoadSeatContext(
                [row.collegeSeatId],
                undefined,
                row.rankType,
            );

            return {
                data: {
                    ...this.formatSharedBase({
                        id: row.id,
                        seat: row.collegeSeat,
                        sessionYear:
                            sessionParam === 'ALL'
                                ? toCanonicalSessionYear(row.session?.name ?? '')
                                : sessionParam,
                        round: row.round,
                        category: row.candidateCategory,
                        updatedAt: row.updatedAt,
                    }),
                    rankType: row.rankType ?? RankType.AIR,
                    vacancies: null,
                    closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                        (cr) => cr.categoryId === row.candidateCategory,
                    ),
                },
            };
        }

        if (report === 'seat-matrix') {
            const row = await this.seatMatrixRepository.findOne({
                where: { id: recordId },
                relations: {
                    collegeSeat: { college: true, course: true },
                    session: true,
                },
            });
            if (row && row.collegeSeat.counsellingTypeId === ct.id) {
                const { closingRanksBySeat } = await this.batchLoadSeatContext(
                    [row.collegeSeatId],
                );
                return {
                    data: {
                        ...this.formatSharedBase({
                            id: row.id,
                            seat: row.collegeSeat,
                            sessionYear: sessionParam,
                            round: row.round,
                            category: row.candidateCategory,
                            remarks: row.remarks,
                            updatedAt: row.updatedAt,
                        }),
                        seats: {
                            displayValue:
                                row.displayValue ??
                                (row.availableSeats !== null && row.availableSeats !== undefined
                                    ? String(row.availableSeats)
                                    : null),
                            sanctioned: row.totalSeats ?? null,
                            available: row.availableSeats ?? null,
                            allotted: row.allottedSeats ?? null,
                            actualVacancies: row.vacancies ?? null,
                        },
                        closingRanks: (closingRanksBySeat.get(row.collegeSeatId) ?? []).filter(
                            (cr) => cr.categoryId === row.candidateCategory,
                        ),
                    },
                };
            }
        }

        const seat = await this.seatRepository.findOne({
            where: { id: recordId, isActive: true, counsellingTypeId: ct.id },
            relations: { college: true, course: true },
        });
        if (!seat) {
            this.throwError(
                HttpStatus.NOT_FOUND,
                'NOT_FOUND',
                'Insights record not found.',
                { report, recordId },
            );
        }

        const { closingRanksBySeat } =
            report === 'seat-matrix'
                ? await this.batchLoadSeatContext([seat.id])
                : { closingRanksBySeat: new Map<string, ClosingRankHistoryItem[]>() };

        return {
            data: {
                ...this.formatSharedBase({
                    id: seat.id,
                    seat,
                    sessionYear: sessionParam,
                    round: null,
                    category: null,
                    updatedAt: seat.updatedAt,
                }),
                ...(report === 'seat-matrix'
                    ? {
                          seats: {
                              displayValue:
                                  seat.totalSeats !== null && seat.totalSeats !== undefined
                                      ? String(seat.totalSeats)
                                      : null,
                              sanctioned: seat.totalSeats ?? null,
                              available: null,
                              allotted: null,
                              actualVacancies: null,
                          },
                          closingRanks: closingRanksBySeat.get(seat.id) ?? [],
                      }
                    : {
                          vacancies: null,
                          closingRanks: [],
                      }),
            },
        };
    }

    private async resolveSeatForImport(d: Record<string, string>): Promise<CollegeSeat> {
        if (d.collegeseatId?.trim() || d.collegeseatid?.trim()) {
            const seatId = (d.collegeseatId ?? d.collegeseatid).trim();
            const seat = await this.seatRepository.findOne({ where: { id: seatId } });
            if (!seat) {
                throw new BadRequestException(`CollegeSeat "${seatId}" not found`);
            }
            return seat;
        }

        const existing = await this.seatRepository
            .createQueryBuilder('seat')
            .innerJoin('seat.college', 'college')
            .innerJoin('seat.course', 'course')
            .innerJoin('seat.counsellingType', 'ct')
            .where('LOWER(college.name) = LOWER(:collegeName)', {
                collegeName: d.collegename.trim(),
            })
            .andWhere('LOWER(college.state) = LOWER(:state)', {
                state: d.state.trim(),
            })
            .andWhere('LOWER(course.name) = LOWER(:course)', {
                course: d.course.trim(),
            })
            .andWhere('LOWER(seat.programName) = LOWER(:programName)', {
                programName: d.programname.trim(),
            })
            .andWhere('(LOWER(ct.name) = LOWER(:ct) OR ct.slug = LOWER(:ct))', {
                ct: d.counsellingtype.trim(),
            })
            .andWhere('LOWER(seat.quotaName) = LOWER(:quotaName)', {
                quotaName: d.quotaname.trim(),
            })
            .getOne();

        if (existing) {
            return existing;
        }

        if (!d.institutetype || !d.annualtuitionfee) {
            throw new BadRequestException(
                `College seat "${d.collegename} / ${d.programname} / ${d.quotaname}" not found. Import college first or include instituteType and annualTuitionFee.`,
            );
        }

        const instituteType = d.institutetype.toUpperCase() as InstituteType;
        if (!Object.values(InstituteType).includes(instituteType)) {
            throw new BadRequestException(`Invalid instituteType "${d.institutetype}"`);
        }

        const annualTuitionFee = Number(d.annualtuitionfee);
        if (!Number.isFinite(annualTuitionFee) || annualTuitionFee < 0) {
            throw new BadRequestException(`Invalid annualTuitionFee "${d.annualtuitionfee}"`);
        }

        const college = await this.collegesService.createCollege({
            name: d.collegename,
            state: d.state,
            instituteType,
        });

        return this.collegesService.createSeat(college.id, {
            course: d.course,
            programName: d.programname,
            counsellingType: d.counsellingtype,
            quotaName: d.quotaname,
            annualTuitionFee,
        });
    }

    async importInsights(
        buffer: Buffer,
        originalName: string,
        explicitType?: InsightsImportType,
    ): Promise<InsightsImportResult> {
        const { type, rows } = await parseInsightsImportFile(
            buffer,
            originalName,
            explicitType,
        );

        const result: InsightsImportResult = {
            type,
            totalRows: rows.length,
            processed: 0,
            skipped: 0,
            errors: [],
        };

        const validRounds = new Set<string>(Object.values(CounsellingRound));
        const validCategories = new Set<string>(Object.values(CandidateCategory));
        const validRankTypes = new Set<string>(Object.values(RankType));

        for (const row of rows) {
            const d = row.data;
            const addError = (reason: string) => {
                result.skipped++;
                result.errors.push({ row: row.rowNumber, reason });
            };

            const round = d.round?.trim().toUpperCase();
            const category = normalizeCandidateCategory(d.candidatecategory);
            if (
                !d.session?.trim() ||
                !round ||
                !validRounds.has(round) ||
                !category ||
                !validCategories.has(category)
            ) {
                addError('Invalid session, round, or candidateCategory');
                continue;
            }

            try {
                const [seat, session] = await Promise.all([
                    this.resolveSeatForImport(d),
                    this.sessionsService.findOrCreate(d.session.trim()),
                ]);

                if (type === 'allotments') {
                    const rankType = (d.ranktype?.trim().toUpperCase() ||
                        RankType.AIR) as RankType;
                    const allottedRank = Number(d.allottedrank);
                    const choiceNumber = d.choicenumber ? Number(d.choicenumber) : null;
                    const vacancies = d.vacancies ? Number(d.vacancies) : null;
                    const stateId = d.stateid?.trim().toUpperCase() || null;

                    if (
                        !validRankTypes.has(rankType) ||
                        !Number.isInteger(allottedRank) ||
                        allottedRank < 1 ||
                        (choiceNumber !== null &&
                            (!Number.isInteger(choiceNumber) || choiceNumber < 1)) ||
                        (vacancies !== null && (!Number.isInteger(vacancies) || vacancies < 0))
                    ) {
                        addError('Invalid rankType, allottedRank, choiceNumber, or vacancies');
                        continue;
                    }

                    let existing = await this.allotmentRepository.findOne({
                        where: {
                            collegeSeatId: seat.id,
                            sessionId: session.id,
                            round: round as CounsellingRound,
                            candidateCategory: category as CandidateCategory,
                            rankType,
                            allottedRank,
                        },
                    });

                    if (existing) {
                        existing.stateId = stateId ?? existing.stateId;
                        existing.choiceNumber = choiceNumber ?? existing.choiceNumber;
                        existing.vacancies = vacancies ?? existing.vacancies;
                        existing.remarks = d.remarks?.trim() || existing.remarks;
                        await this.allotmentRepository.save(existing);
                    } else {
                        existing = this.allotmentRepository.create({
                            collegeSeatId: seat.id,
                            sessionId: session.id,
                            round: round as CounsellingRound,
                            candidateCategory: category as CandidateCategory,
                            rankType,
                            stateId,
                            allottedRank,
                            choiceNumber,
                            vacancies,
                            remarks: d.remarks?.trim() || null,
                        });
                        await this.allotmentRepository.save(existing);
                    }
                } else {
                    const totalSeats = Number(d.totalseats);
                    const availableSeats = d.availableseats ? Number(d.availableseats) : null;
                    const allottedSeats = d.allottedseats ? Number(d.allottedseats) : null;
                    const vacancies = d.vacancies ? Number(d.vacancies) : null;
                    const displayValue = d.displayvalue?.trim() || null;

                    const invalidInt = [totalSeats, availableSeats, allottedSeats, vacancies].some(
                        (v) => v !== null && (!Number.isInteger(v) || v < 0),
                    );
                    if (invalidInt) {
                        addError('Invalid totalSeats/availableSeats/allottedSeats/vacancies');
                        continue;
                    }

                    let existing = await this.seatMatrixRepository.findOne({
                        where: {
                            collegeSeatId: seat.id,
                            sessionId: session.id,
                            round: round as CounsellingRound,
                            candidateCategory: category as CandidateCategory,
                        },
                    });

                    if (existing) {
                        existing.displayValue = displayValue ?? existing.displayValue;
                        existing.totalSeats = totalSeats;
                        existing.availableSeats = availableSeats ?? existing.availableSeats;
                        existing.allottedSeats = allottedSeats ?? existing.allottedSeats;
                        existing.vacancies = vacancies ?? existing.vacancies;
                        existing.remarks = d.remarks?.trim() || existing.remarks;
                        await this.seatMatrixRepository.save(existing);
                    } else {
                        existing = this.seatMatrixRepository.create({
                            collegeSeatId: seat.id,
                            sessionId: session.id,
                            round: round as CounsellingRound,
                            candidateCategory: category as CandidateCategory,
                            displayValue,
                            totalSeats,
                            availableSeats,
                            allottedSeats,
                            vacancies,
                            remarks: d.remarks?.trim() || null,
                        });
                        await this.seatMatrixRepository.save(existing);
                    }
                }

                result.processed++;
            } catch (err) {
                addError(err instanceof Error ? err.message : 'Failed to process row');
            }
        }

        return result;
    }
}
