import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { College } from '../colleges/entities/college.entity.js';
import type { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    CLINICAL_TYPE_OPTIONS,
    RankType,
} from '../colleges/constants/counselling.constants.js';
import {
    normalizeCandidateCategory,
    toCanonicalSessionYear,
} from '../colleges/utils/counselling-normalizer.util.js';
import {
    formatCourseClassificationCode,
    formatInstituteTypeOption,
    formatManagementTypeOption,
    formatRoundShortLabel,
    formatStateOption,
    matchesStateFilter,
    parseRoundNumber,
    resolveInstituteTypeDbValues,
    sortStateOptions,
    toStableId,
    type OptionDto,
} from '../../common/utils/explore-query.util.js';
import type {
    QueryInstituteClosingRanksDto,
    QueryInstituteFeeDetailsDto,
    QueryInstitutesDto,
} from './dto/query-institutes.dto.js';

@Injectable()
export class InstitutesService {
    constructor(
        @InjectRepository(College)
        private readonly collegeRepository: Repository<College>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    private async resolveScopedCourse(
        queryCourse?: string,
        userId?: string,
        userRole?: string,
    ): Promise<string | undefined> {
        if (userId && userRole !== UserRole.ADMIN) {
            const user = await this.userRepository.findOne({
                where: { id: userId },
                relations: { course: true },
            });
            return user?.course?.name?.trim() || undefined;
        }
        return queryCourse?.trim() || undefined;
    }

    private filterSeatsByCourse(seats: CollegeSeat[] = [], scopedCourse?: string): CollegeSeat[] {
        const active = seats.filter((s) => s.isActive);
        if (!scopedCourse) {
            return active;
        }
        const upper = scopedCourse.toUpperCase();
        return active.filter((s) => s.course?.name?.trim().toUpperCase() === upper);
    }

    private computeFeeRange(
        seats: CollegeSeat[],
        preferredSession?: number,
    ): { min: number; max: number; currency: 'INR'; session: number } | undefined {
        const validFees = seats
            .map((s) => s.annualTuitionFee)
            .filter((fee): fee is number => typeof fee === 'number' && Number.isFinite(fee));
        if (validFees.length === 0) {
            return undefined;
        }

        const sessionYears = seats
            .flatMap((s) => [
                s.feeUpdatedFor,
                ...(s.closingRanks ?? []).map((cr) => {
                    const parsed = Number(toCanonicalSessionYear(cr.session?.name ?? ''));
                    return Number.isFinite(parsed) ? parsed : undefined;
                }),
            ])
            .filter((y): y is number => typeof y === 'number' && y >= 2000);

        const session =
            preferredSession ??
            (sessionYears.length > 0 ? Math.max(...sessionYears) : new Date().getFullYear());

        return {
            min: Math.min(...validFees),
            max: Math.max(...validFees),
            currency: 'INR',
            session,
        };
    }

    toInstituteSummary(
        college: College,
        scopedSeats: CollegeSeat[],
        preferredSession?: number,
    ) {
        const feeRange = this.computeFeeRange(scopedSeats, preferredSession);
        const universityOption = college.university
            ? { id: college.university.id, name: college.university.name }
            : college.universityName?.trim()
              ? {
                    id: college.universityId ?? toStableId('univ', college.universityName),
                    name: college.universityName.trim(),
                }
              : null;

        const distinctPrograms = new Set(
            scopedSeats.map((s) => s.programName.trim().toLowerCase()).filter(Boolean),
        );

        const summary: Record<string, unknown> = {
            id: college.id,
            name: college.name,
            shortName: college.shortName,
            city: college.city,
            state: formatStateOption(college.state),
            instituteType: formatInstituteTypeOption(college.instituteType),
            managementType: formatManagementTypeOption(college.managementType),
            university: universityOption,
            beds: college.bedsCount ?? null,
            localDistinction: college.localDistinction ?? null,
            courseCount: distinctPrograms.size,
        };

        if (feeRange) {
            summary.feeRange = feeRange;
        }

        return summary;
    }

    private async loadActiveInstitutesWithSeats(scopedCourse?: string): Promise<College[]> {
        const colleges = await this.collegeRepository
            .createQueryBuilder('college')
            .leftJoinAndSelect('college.university', 'university')
            .leftJoinAndSelect('college.seats', 'seat', 'seat.isActive = :seatActive', {
                seatActive: true,
            })
            .leftJoinAndSelect('seat.course', 'course')
            .leftJoinAndSelect('seat.closingRanks', 'cr')
            .leftJoinAndSelect('cr.session', 'session')
            .where('college.isActive = :collegeActive', { collegeActive: true })
            .getMany();

        if (!scopedCourse) {
            return colleges;
        }

        const upper = scopedCourse.toUpperCase();
        return colleges.filter((college) =>
            (college.seats ?? []).some(
                (seat) => seat.course?.name?.trim().toUpperCase() === upper,
            ),
        );
    }

    async findInstitutes(
        query: QueryInstitutesDto,
        userId?: string,
        userRole?: string,
    ) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

        const colleges = await this.loadActiveInstitutesWithSeats(scopedCourse);
        const searchTerm = query.search?.trim().toLowerCase();
        const instituteTypeFilter = query.instituteType?.length
            ? new Set(resolveInstituteTypeDbValues(query.instituteType))
            : null;
        const managementTypeFilter = query.managementType?.length
            ? new Set(query.managementType.map((v) => v.trim().toLowerCase()))
            : null;
        const stateFilter = query.state ?? [];
        const universityFilter = query.universityId?.length
            ? new Set(query.universityId.map((v) => v.trim().toLowerCase()))
            : null;

        const filtered = colleges.filter((college) => {
            if (searchTerm) {
                const haystack = [
                    college.name,
                    college.shortName,
                    college.city,
                    college.state,
                    college.university?.name ?? college.universityName,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(searchTerm)) {
                    return false;
                }
            }

            if (
                instituteTypeFilter &&
                !instituteTypeFilter.has(college.instituteType.toUpperCase())
            ) {
                return false;
            }

            if (managementTypeFilter) {
                const mgmt = formatManagementTypeOption(college.managementType);
                if (
                    !mgmt ||
                    (!managementTypeFilter.has(mgmt.id.toLowerCase()) &&
                        !managementTypeFilter.has(mgmt.name.toLowerCase()))
                ) {
                    return false;
                }
            }

            if (stateFilter.length > 0 && !matchesStateFilter(college.state, stateFilter)) {
                return false;
            }

            if (universityFilter) {
                const univId = college.universityId?.toLowerCase();
                const stableUnivId = college.universityName
                    ? toStableId('univ', college.universityName).toLowerCase()
                    : undefined;
                if (
                    (!univId || !universityFilter.has(univId)) &&
                    (!stableUnivId || !universityFilter.has(stableUnivId))
                ) {
                    return false;
                }
            }

            return true;
        });

        const entries = filtered.map((college) => {
            const scopedSeats = this.filterSeatsByCourse(college.seats, scopedCourse);
            const summary = this.toInstituteSummary(college, scopedSeats);
            const minFee = (summary.feeRange as { min?: number } | undefined)?.min ?? null;
            return { college, summary, minFee };
        });

        entries.sort((a, b) => {
            const sortMode = query.sort ?? 'name_asc';
            if (sortMode === 'name_desc') {
                return b.college.name.localeCompare(a.college.name);
            }
            if (sortMode === 'beds_desc') {
                const bedsA = a.college.bedsCount ?? -1;
                const bedsB = b.college.bedsCount ?? -1;
                return bedsB - bedsA || a.college.name.localeCompare(b.college.name);
            }
            if (sortMode === 'fee_asc') {
                if (a.minFee === null && b.minFee === null) {
                    return a.college.name.localeCompare(b.college.name);
                }
                if (a.minFee === null) return 1;
                if (b.minFee === null) return -1;
                return a.minFee - b.minFee || a.college.name.localeCompare(b.college.name);
            }
            if (sortMode === 'fee_desc') {
                if (a.minFee === null && b.minFee === null) {
                    return a.college.name.localeCompare(b.college.name);
                }
                if (a.minFee === null) return 1;
                if (b.minFee === null) return -1;
                return b.minFee - a.minFee || a.college.name.localeCompare(b.college.name);
            }
            return a.college.name.localeCompare(b.college.name);
        });

        const total = entries.length;
        const start = (safePage - 1) * safeLimit;
        const paged = entries.slice(start, start + safeLimit).map((e) => e.summary);

        return {
            data: paged,
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getFilters(userId?: string, userRole?: string) {
        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const colleges = await this.loadActiveInstitutesWithSeats(scopedCourse);

        const instituteTypeMap = new Map<string, OptionDto>();
        const managementTypeMap = new Map<string, OptionDto>();
        const stateMap = new Map<string, OptionDto>();
        const universityMap = new Map<string, OptionDto>();

        for (const college of colleges) {
            const instOpt = formatInstituteTypeOption(college.instituteType);
            instituteTypeMap.set(instOpt.id, instOpt);

            const mgmtOpt = formatManagementTypeOption(college.managementType);
            if (mgmtOpt) {
                managementTypeMap.set(mgmtOpt.id, mgmtOpt);
            }

            const stateOpt = formatStateOption(college.state);
            stateMap.set(stateOpt.id, stateOpt);

            if (college.university) {
                universityMap.set(college.university.id, {
                    id: college.university.id,
                    name: college.university.name,
                });
            } else if (college.universityName?.trim()) {
                const fallbackId =
                    college.universityId ?? toStableId('univ', college.universityName);
                universityMap.set(fallbackId, {
                    id: fallbackId,
                    name: college.universityName.trim(),
                });
            }
        }

        const sortAlpha = (opts: OptionDto[]) =>
            [...opts].sort((a, b) => a.name.localeCompare(b.name));

        return {
            instituteTypes: sortAlpha(Array.from(instituteTypeMap.values())),
            managementTypes: sortAlpha(Array.from(managementTypeMap.values())),
            states: sortStateOptions(Array.from(stateMap.values())),
            universities: sortAlpha(Array.from(universityMap.values())),
        };
    }

    private async loadActiveInstituteById(
        instituteId: string,
        scopedCourse?: string,
    ): Promise<{ college: College; seats: CollegeSeat[] }> {
        const college = await this.collegeRepository.findOne({
            where: { id: instituteId, isActive: true },
            relations: {
                university: true,
                seats: {
                    course: true,
                    counsellingType: true,
                    closingRanks: {
                        session: true,
                    },
                },
            },
        });

        if (!college) {
            throw new NotFoundException('Institute not found');
        }

        const seats = this.filterSeatsByCourse(college.seats, scopedCourse);
        return { college, seats };
    }

    async findInstituteProfile(
        instituteId: string,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const { college, seats } = await this.loadActiveInstituteById(
            instituteId,
            scopedCourse,
        );

        const availableSessionsSet = new Set<number>();
        for (const seat of seats) {
            if (seat.feeUpdatedFor) {
                availableSessionsSet.add(seat.feeUpdatedFor);
            }
            for (const cr of seat.closingRanks ?? []) {
                const yr = Number(toCanonicalSessionYear(cr.session?.name ?? ''));
                if (Number.isFinite(yr) && yr >= 2000) {
                    availableSessionsSet.add(yr);
                }
            }
        }
        const availableSessions = Array.from(availableSessionsSet).sort((a, b) => a - b);
        const latestSession =
            availableSessions.length > 0
                ? availableSessions[availableSessions.length - 1]
                : new Date().getFullYear();

        const summary = this.toInstituteSummary(college, seats, latestSession);

        const sortedSeats = [...seats].sort((a, b) =>
            a.programName.localeCompare(b.programName),
        );
        const primarySeat =
            sortedSeats.find((s) => (s.closingRanks?.length ?? 0) > 0) ?? sortedSeats[0];

        let closingRankPreview: Record<string, unknown> | null = null;
        if (primarySeat) {
            const ct = primarySeat.counsellingType;
            const previewSeats = sortedSeats.filter(
                (s) =>
                    s.counsellingTypeId === primarySeat.counsellingTypeId &&
                    s.quotaName === primarySeat.quotaName,
            );
            const allRanks = (primarySeat.closingRanks ?? []).filter(
                (cr) => cr.rankType === RankType.AIR,
            );
            const fallbackRanks = allRanks.length > 0 ? allRanks : primarySeat.closingRanks ?? [];
            const defaultCategory =
                fallbackRanks.find((r) => r.candidateCategory === 'GEN')?.candidateCategory ??
                fallbackRanks[0]?.candidateCategory ??
                'GEN';

            const series = fallbackRanks
                .filter((r) => r.candidateCategory === defaultCategory)
                .map((r) => ({
                    session: Number(toCanonicalSessionYear(r.session?.name ?? '')) || latestSession,
                    round: parseRoundNumber(r.round),
                    rank: r.closingRank,
                    rankType: r.rankType === RankType.STATE ? 'STATE_RANK' : 'AIR',
                }))
                .sort((a, b) => a.session - b.session || a.round - b.round);

            closingRankPreview = {
                counselling: ct ? { id: ct.id, name: ct.name } : null,
                quota: {
                    id: toStableId('quota', primarySeat.quotaName),
                    name: primarySeat.quotaName,
                },
                category: { id: defaultCategory.toLowerCase(), name: defaultCategory },
                courseIds: previewSeats.slice(0, 5).map((s) => s.id),
                series,
            };
        }

        let feePreview: Record<string, unknown> | null = null;
        if (primarySeat) {
            const previewFeeSeats = sortedSeats
                .filter(
                    (s) =>
                        s.counsellingTypeId === primarySeat.counsellingTypeId &&
                        s.quotaName === primarySeat.quotaName,
                )
                .slice(0, 5);

            feePreview = {
                session: latestSession,
                counsellingId: primarySeat.counsellingTypeId,
                quotaId: toStableId('quota', primarySeat.quotaName),
                courses: previewFeeSeats.map((s) => ({
                    courseId: s.id,
                    courseName: s.programName,
                    feeRecordId: s.id,
                    tuitionFee: s.annualTuitionFee,
                    stipendYear1: s.stipendAmount ?? null,
                    bondYears: s.bondYears,
                    bondPenalty: s.bondPenalty !== null ? Number(s.bondPenalty) : null,
                    currency: 'INR',
                })),
            };
        }

        return {
            ...summary,
            availableSessions,
            closingRankPreview,
            feePreview,
        };
    }

    private matchesCounsellingFilter(seat: CollegeSeat, counsellingId?: string): boolean {
        const filter = counsellingId?.trim().toLowerCase();
        if (!filter) {
            return true;
        }
        return (
            seat.counsellingTypeId?.toLowerCase() === filter ||
            seat.counsellingType?.slug?.toLowerCase() === filter
        );
    }

    private extractInstituteFiltersCatalog(
        seats: CollegeSeat[],
        options: { requireClosingRanks: boolean },
    ) {
        const counsellingMap = new Map<string, OptionDto>();
        const quotaMap = new Map<string, OptionDto>();
        const categoryMap = new Map<string, OptionDto>();
        const sessionSet = new Set<number>();

        for (const seat of seats) {
            const hasClosingRanks = (seat.closingRanks?.length ?? 0) > 0;
            if (!options.requireClosingRanks || hasClosingRanks) {
                if (seat.counsellingType) {
                    counsellingMap.set(seat.counsellingType.id, {
                        id: seat.counsellingType.id,
                        name: seat.counsellingType.name,
                    });
                }
                if (seat.quotaName) {
                    const quotaId = toStableId('quota', seat.quotaName);
                    quotaMap.set(quotaId, { id: quotaId, name: seat.quotaName });
                }
            }

            if (!options.requireClosingRanks) {
                if (seat.feeUpdatedFor && seat.feeUpdatedFor >= 2000) {
                    sessionSet.add(seat.feeUpdatedFor);
                }
                if (seat.bondUpdatedFor && seat.bondUpdatedFor >= 2000) {
                    sessionSet.add(seat.bondUpdatedFor);
                }
                if (seat.stipendUpdatedFor && seat.stipendUpdatedFor >= 2000) {
                    sessionSet.add(seat.stipendUpdatedFor);
                }
            }

            for (const cr of seat.closingRanks ?? []) {
                if (cr.candidateCategory) {
                    categoryMap.set(cr.candidateCategory.toLowerCase(), {
                        id: cr.candidateCategory.toLowerCase(),
                        name: cr.candidateCategory,
                    });
                }
                const yr = Number(toCanonicalSessionYear(cr.session?.name ?? ''));
                if (Number.isFinite(yr) && yr >= 2000) {
                    sessionSet.add(yr);
                }
            }
        }

        return {
            counsellings: Array.from(counsellingMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
            quotas: Array.from(quotaMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
            categories: Array.from(categoryMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
            sessions: Array.from(sessionSet).sort((a, b) => a - b),
            courseClassifications: CLINICAL_TYPE_OPTIONS.map((c) => c.code),
        };
    }

    async findInstituteClosingRanks(
        instituteId: string,
        query: QueryInstituteClosingRanksDto,
        userId?: string,
        userRole?: string,
    ) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const { seats } = await this.loadActiveInstituteById(instituteId, scopedCourse);

        const filters = this.extractInstituteFiltersCatalog(seats, {
            requireClosingRanks: true,
        });
        const searchTerm = query.search?.trim().toLowerCase();
        const quotaFilter = query.quotaId?.trim().toLowerCase();
        const categoryFilter = query.categoryId?.trim()
            ? normalizeCandidateCategory(query.categoryId).toLowerCase()
            : undefined;
        const sessionFilter = query.session?.trim().toLowerCase();
        const classificationFilter =
            query.courseClassification && query.courseClassification !== 'ALL'
                ? query.courseClassification
                : undefined;

        const roundColumnsMap = new Map<
            string,
            { session: number; round: number; label: string }
        >();

        type GroupedRow = {
            seat: CollegeSeat;
            minRank: number | null;
            airValues: Map<string, { session: number; round: number; rank: number; count: number | null }>;
            srValues: Map<string, { session: number; round: number; rank: number; count: number | null }>;
        };

        const grouped: GroupedRow[] = [];

        for (const seat of seats) {
            if (searchTerm && !seat.programName.toLowerCase().includes(searchTerm)) {
                continue;
            }
            if (!this.matchesCounsellingFilter(seat, query.counsellingId)) {
                continue;
            }
            if (quotaFilter) {
                const seatQuotaId = toStableId('quota', seat.quotaName).toLowerCase();
                if (
                    seatQuotaId !== quotaFilter &&
                    seat.quotaName.trim().toLowerCase() !== quotaFilter
                ) {
                    continue;
                }
            }
            const seatClassification = formatCourseClassificationCode(seat.courseType);
            if (classificationFilter && seatClassification !== classificationFilter) {
                continue;
            }

            const airValues = new Map<
                string,
                { session: number; round: number; rank: number; count: number | null }
            >();
            const srValues = new Map<
                string,
                { session: number; round: number; rank: number; count: number | null }
            >();

            let bestRank: number | null = null;

            for (const cr of seat.closingRanks ?? []) {
                if (
                    categoryFilter &&
                    cr.candidateCategory.trim().toLowerCase() !== categoryFilter
                ) {
                    continue;
                }

                const yr = Number(toCanonicalSessionYear(cr.session?.name ?? ''));
                if (!Number.isFinite(yr) || yr < 2000) {
                    continue;
                }

                if (sessionFilter && sessionFilter !== 'all' && String(yr) !== sessionFilter) {
                    continue;
                }

                const roundNum = parseRoundNumber(cr.round);
                const cellKey = `${yr}_${roundNum}`;
                roundColumnsMap.set(cellKey, {
                    session: yr,
                    round: roundNum,
                    label: formatRoundShortLabel(yr, roundNum),
                });

                const entry = {
                    session: yr,
                    round: roundNum,
                    rank: cr.closingRank,
                    count: cr.displayCount ?? null,
                };

                if (cr.rankType === RankType.STATE) {
                    srValues.set(cellKey, entry);
                } else {
                    airValues.set(cellKey, entry);
                }

                if (bestRank === null || cr.closingRank < bestRank) {
                    bestRank = cr.closingRank;
                }
            }

            if (airValues.size === 0 && srValues.size === 0) {
                continue;
            }

            grouped.push({ seat, minRank: bestRank, airValues, srValues });
        }

        const rounds = Array.from(roundColumnsMap.values()).sort(
            (a, b) => a.session - b.session || a.round - b.round,
        );

        grouped.sort((a, b) => {
            const sort = query.sort ?? 'course_asc';
            if (sort === 'course_desc') {
                return b.seat.programName.localeCompare(a.seat.programName);
            }
            if (sort === 'rank_asc') {
                if (a.minRank === null && b.minRank === null) {
                    return a.seat.programName.localeCompare(b.seat.programName);
                }
                if (a.minRank === null) return 1;
                if (b.minRank === null) return -1;
                return a.minRank - b.minRank;
            }
            if (sort === 'rank_desc') {
                if (a.minRank === null && b.minRank === null) {
                    return a.seat.programName.localeCompare(b.seat.programName);
                }
                if (a.minRank === null) return 1;
                if (b.minRank === null) return -1;
                return b.minRank - a.minRank;
            }
            return a.seat.programName.localeCompare(b.seat.programName);
        });

        const total = grouped.length;
        const start = (safePage - 1) * safeLimit;
        const pageItems = grouped.slice(start, start + safeLimit);

        const buildValues = (
            map: Map<
                string,
                { session: number; round: number; rank: number; count: number | null }
            >,
        ) =>
            rounds.map((col) => {
                const found = map.get(`${col.session}_${col.round}`);
                return (
                    found ?? {
                        session: col.session,
                        round: col.round,
                        rank: null,
                        count: null,
                    }
                );
            });

        const data = pageItems.map(({ seat, airValues, srValues }) => {
            const rankTypes: Array<Record<string, unknown>> = [];
            if (airValues.size > 0) {
                rankTypes.push({
                    type: 'AIR',
                    label: 'AIR',
                    values: buildValues(airValues),
                });
            }
            if (srValues.size > 0) {
                rankTypes.push({
                    type: 'STATE_RANK',
                    label: 'SR',
                    values: buildValues(srValues),
                });
            }

            return {
                course: {
                    id: seat.id,
                    name: seat.programName,
                    classification: formatCourseClassificationCode(seat.courseType),
                },
                rankTypes,
            };
        });

        return {
            filters,
            rounds,
            data,
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    private resolveSeatSessionYear(seat: CollegeSeat, defaultSession: number): number {
        if (seat.feeUpdatedFor && seat.feeUpdatedFor >= 2000) {
            return seat.feeUpdatedFor;
        }
        const years = (seat.closingRanks ?? [])
            .map((cr) => Number(toCanonicalSessionYear(cr.session?.name ?? '')))
            .filter((y) => Number.isFinite(y) && y >= 2000);
        return years.length > 0 ? Math.max(...years) : defaultSession;
    }

    async findInstituteFeeDetails(
        instituteId: string,
        query: QueryInstituteFeeDetailsDto,
        userId?: string,
        userRole?: string,
    ) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const { seats } = await this.loadActiveInstituteById(instituteId, scopedCourse);

        const feeCatalog = this.extractInstituteFiltersCatalog(seats, {
            requireClosingRanks: false,
        });
        const sortedSessions = feeCatalog.sessions;
        const latestSession =
            sortedSessions.length > 0
                ? sortedSessions[sortedSessions.length - 1]
                : new Date().getFullYear();

        const rawSession = query.session?.trim().toLowerCase();
        const targetSession =
            rawSession === 'all'
                ? undefined
                : rawSession
                  ? Number(rawSession)
                  : latestSession;
        const searchTerm = query.search?.trim().toLowerCase();
        const quotaFilter = query.quotaId?.trim().toLowerCase();
        const classificationFilter =
            query.courseClassification && query.courseClassification !== 'ALL'
                ? query.courseClassification
                : undefined;

        const matching = seats.filter((seat) => {
            if (searchTerm && !seat.programName.toLowerCase().includes(searchTerm)) {
                return false;
            }
            if (!this.matchesCounsellingFilter(seat, query.counsellingId)) {
                return false;
            }
            if (quotaFilter) {
                const seatQuotaId = toStableId('quota', seat.quotaName).toLowerCase();
                if (
                    seatQuotaId !== quotaFilter &&
                    seat.quotaName.trim().toLowerCase() !== quotaFilter
                ) {
                    return false;
                }
            }
            const classification = formatCourseClassificationCode(seat.courseType);
            if (classificationFilter && classification !== classificationFilter) {
                return false;
            }
            if (targetSession && Number.isFinite(targetSession)) {
                const seatSession = this.resolveSeatSessionYear(seat, latestSession);
                if (seatSession !== targetSession) {
                    return false;
                }
            }
            return true;
        });

        matching.sort((a, b) => a.programName.localeCompare(b.programName));

        const total = matching.length;
        const start = (safePage - 1) * safeLimit;
        const pageItems = matching.slice(start, start + safeLimit);

        return {
            filters: {
                sessions: sortedSessions,
                counsellings: feeCatalog.counsellings,
                quotas: feeCatalog.quotas,
                courseClassifications: feeCatalog.courseClassifications,
            },
            data: pageItems.map((seat) => {
                const seatSession = targetSession || this.resolveSeatSessionYear(seat, latestSession);
                return {
                    feeRecordId: seat.id,
                    course: {
                        id: seat.id,
                        name: seat.programName,
                        classification: formatCourseClassificationCode(seat.courseType),
                        degreeType: seat.degreeType ?? 'Degree',
                        durationYears: seat.durationYears ?? null,
                    },
                    session: seatSession,
                    counselling: seat.counsellingType
                        ? { id: seat.counsellingType.id, name: seat.counsellingType.name }
                        : null,
                    quota: {
                        id: toStableId('quota', seat.quotaName),
                        name: seat.quotaName,
                    },
                    tuitionFee: seat.annualTuitionFee,
                    stipendYear1: seat.stipendAmount ?? null,
                    bondYears: seat.bondYears,
                    bondPenalty:
                        seat.bondPenalty !== null ? Number(seat.bondPenalty) : null,
                    currency: 'INR',
                    updatedFor: seat.feeUpdatedFor ?? seatSession,
                };
            }),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async findInstituteFeeRecordDetail(
        instituteId: string,
        feeRecordId: string,
        userId?: string,
        userRole?: string,
    ) {
        if (!feeRecordId) {
            throw new BadRequestException('Invalid feeRecordId');
        }

        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const { seats } = await this.loadActiveInstituteById(instituteId, scopedCourse);

        const seat = seats.find((s) => s.id === feeRecordId);
        if (!seat) {
            throw new NotFoundException('Fee record not found for this institute');
        }

        const session = this.resolveSeatSessionYear(seat, new Date().getFullYear());
        const hasHostel =
            seat.hostelFeeMin !== null ||
            seat.hostelFeeMax !== null ||
            seat.hostelFee !== null ||
            Boolean(seat.hostelFeeDescription);

        return {
            feeRecordId: seat.id,
            course: {
                id: seat.id,
                name: seat.programName,
                classification: formatCourseClassificationCode(seat.courseType),
                degreeType: seat.degreeType ?? 'Degree',
                durationYears: seat.durationYears ?? null,
            },
            session,
            counselling: seat.counsellingType
                ? { id: seat.counsellingType.id, name: seat.counsellingType.name }
                : null,
            quota: {
                id: toStableId('quota', seat.quotaName),
                name: seat.quotaName,
            },
            fee: {
                tuition: seat.annualTuitionFee,
                hostel: hasHostel
                    ? {
                          min: seat.hostelFeeMin ?? seat.hostelFee ?? null,
                          max: seat.hostelFeeMax ?? seat.hostelFee ?? null,
                          period: seat.hostelFeePeriod ?? 'YEAR',
                          description: seat.hostelFeeDescription ?? null,
                      }
                    : null,
                remarks: seat.feeRemarks ?? seat.remarks ?? null,
                updatedFor: seat.feeUpdatedFor ?? session,
            },
            bond: {
                years: seat.bondYears,
                penalty: seat.bondPenalty !== null ? Number(seat.bondPenalty) : null,
                remarks: seat.bondRemarks ?? null,
                updatedFor: seat.bondUpdatedFor ?? session,
            },
            stipend: {
                year1: seat.stipendAmount ?? null,
                year2: seat.stipendYear2 ?? null,
                year3: seat.stipendYear3 ?? null,
                remarks: seat.stipendRemarks ?? null,
                updatedFor: seat.stipendUpdatedFor ?? session,
            },
            deductions: (seat.deductionDetails ?? []).map((item) => ({
                label: item.label,
                description: item.value,
            })),
            currency: 'INR',
        };
    }
}
