import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { College } from './entities/college.entity.js';
import { CollegeSeat } from './entities/college-seat.entity.js';
import { ClosingRank } from './entities/closing-rank.entity.js';
import { University } from '../universities/entities/university.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import {
    CreateCollegeDto,
    CreateCollegeSeatDto,
    UpsertClosingRankDto,
} from './dto/create-college.dto.js';
import {
    BaseCollegeFilterDto,
    QueryCollegesDto,
    QueryCutoffsDto,
} from './dto/query-colleges.dto.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    CandidateCategory,
    CounsellingRound,
    InstituteType,
    RankType,
} from './constants/counselling.constants.js';
import {
    parseCollegeImportFile,
    ROUND_IMPORT_MAPPINGS,
} from './utils/college-import-parser.util.js';
import {
    normalizeCandidateCategory,
    normalizeRankTypeInput,
} from './utils/counselling-normalizer.util.js';

export interface CollegeImportResult {
    totalRows: number;
    processed: number;
    skipped: number;
    errors: { row: number; reason: string }[];
}

@Injectable()
export class CollegesService {
    constructor(
        @InjectRepository(College)
        private readonly collegeRepository: Repository<College>,
        @InjectRepository(CollegeSeat)
        private readonly seatRepository: Repository<CollegeSeat>,
        @InjectRepository(ClosingRank)
        private readonly closingRankRepository: Repository<ClosingRank>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly coursesService: CoursesService,
        private readonly sessionsService: SessionsService,
        private readonly counsellingTypesService: CounsellingTypesService,
        @Optional()
        @InjectRepository(University)
        private readonly universityRepository?: Repository<University>,
    ) {}

    private generateSlug(name: string, state: string): string {
        return `${name}-${state}`
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/[\s_-]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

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

    private applySeatFilters<T extends CollegeSeat | ClosingRank>(
        qb: SelectQueryBuilder<T>,
        query: BaseCollegeFilterDto,
        scopedCourse?: string,
    ): SelectQueryBuilder<T> {
        qb.andWhere('college.isActive = :collegeActive', { collegeActive: true })
            .andWhere('seat.isActive = :seatActive', { seatActive: true });

        if (scopedCourse) {
            qb.andWhere('UPPER(course.name) = UPPER(:scopedCourse)', { scopedCourse });
        }

        if (query.state?.trim()) {
            qb.andWhere('LOWER(college.state) = LOWER(:state)', {
                state: query.state.trim(),
            });
        }

        if (query.instituteType) {
            qb.andWhere('college.instituteType = :instituteType', {
                instituteType: query.instituteType,
            });
        }

        if (query.counsellingType?.trim()) {
            qb.andWhere(
                '(counsellingType.slug = :counsellingType OR LOWER(counsellingType.name) = LOWER(:counsellingType))',
                { counsellingType: query.counsellingType.trim() },
            );
        }

        if (query.programName?.trim()) {
            qb.andWhere('seat.programName ILIKE :programName', {
                programName: `%${query.programName.trim()}%`,
            });
        }

        if (typeof query.maxFee === 'number') {
            qb.andWhere('seat.annualTuitionFee <= :maxFee', { maxFee: query.maxFee });
        }

        if (typeof query.isOpenState === 'boolean') {
            qb.andWhere('seat.isOpenState = :isOpenState', { isOpenState: query.isOpenState });
        }

        if (query.search?.trim()) {
            qb.andWhere(
                '(college.name ILIKE :search OR college.city ILIKE :search OR college.state ILIKE :search OR seat.programName ILIKE :search)',
                { search: `%${query.search.trim()}%` },
            );
        }

        return qb;
    }

    private generateUniversitySlug(name: string): string {
        return name
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/[\s_-]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    private async findOrCreateUniversity(
        name?: string,
        state?: string,
        universityType?: string,
    ): Promise<University | null> {
        const trimmedName = name?.trim();
        if (!trimmedName || !this.universityRepository) {
            return null;
        }

        const slug = this.generateUniversitySlug(trimmedName);
        const existing = await this.universityRepository.findOne({
            where: [{ slug }, { name: trimmedName }],
        });
        if (existing) {
            let dirty = false;
            if (!existing.state && state?.trim()) {
                existing.state = state.trim();
                dirty = true;
            }
            if (!existing.universityType && universityType?.trim()) {
                existing.universityType = universityType.trim();
                dirty = true;
            }
            return dirty ? this.universityRepository.save(existing) : existing;
        }

        const created = this.universityRepository.create({
            name: trimmedName,
            slug,
            state: state?.trim() || null,
            universityType: universityType?.trim() || null,
            isActive: true,
        });
        return this.universityRepository.save(created);
    }

    async createCollege(dto: CreateCollegeDto): Promise<College> {
        const slug = this.generateSlug(dto.name, dto.state);
        const university = await this.findOrCreateUniversity(
            dto.universityName,
            dto.state,
            dto.universityType,
        );
        const existing = await this.collegeRepository.findOne({ where: { slug } });
        if (existing) {
            existing.shortName = dto.shortName?.trim() ?? existing.shortName;
            existing.city = dto.city?.trim() ?? existing.city;
            existing.instituteType = dto.instituteType;
            existing.managementType = dto.managementType?.trim() ?? existing.managementType;
            existing.localDistinction = dto.localDistinction?.trim() ?? existing.localDistinction;
            existing.establishedYear = dto.establishedYear ?? existing.establishedYear;
            existing.bedsCount = dto.bedsCount ?? existing.bedsCount;
            existing.universityName = dto.universityName?.trim() ?? existing.universityName;
            existing.universityId = university?.id ?? existing.universityId;
            existing.website = dto.website?.trim() ?? existing.website;
            return this.collegeRepository.save(existing);
        }

        const college = this.collegeRepository.create({
            name: dto.name.trim(),
            shortName: dto.shortName?.trim() || null,
            slug,
            state: dto.state.trim(),
            city: dto.city?.trim() || null,
            instituteType: dto.instituteType,
            managementType: dto.managementType?.trim() || null,
            localDistinction: dto.localDistinction?.trim() || null,
            establishedYear: dto.establishedYear ?? null,
            bedsCount: dto.bedsCount ?? null,
            universityName: dto.universityName?.trim() || null,
            universityId: university?.id ?? null,
            website: dto.website?.trim() || null,
            isActive: true,
        });

        return this.collegeRepository.save(college);
    }

    async createSeat(collegeId: string, dto: CreateCollegeSeatDto): Promise<CollegeSeat> {
        const college = await this.collegeRepository.findOne({ where: { id: collegeId } });
        if (!college) {
            throw new NotFoundException('College not found');
        }

        const [course, counsellingType] = await Promise.all([
            this.coursesService.findOrCreate(dto.course),
            this.counsellingTypesService.findOrCreate(dto.counsellingType),
        ]);

        const programName = dto.programName.trim();
        const quotaName = dto.quotaName.trim();

        const existing = await this.seatRepository.findOne({
            where: {
                collegeId: college.id,
                courseId: course.id,
                programName,
                counsellingTypeId: counsellingType.id,
                quotaName,
            },
        });

        if (existing) {
            existing.annualTuitionFee = dto.annualTuitionFee;
            existing.hostelFee = dto.hostelFee ?? existing.hostelFee;
            existing.hostelFeeDescription =
                dto.hostelFeeDescription?.trim() ?? existing.hostelFeeDescription;
            existing.hostelFeeMin = dto.hostelFeeMin ?? existing.hostelFeeMin;
            existing.hostelFeeMax = dto.hostelFeeMax ?? existing.hostelFeeMax;
            existing.hostelFeePeriod = dto.hostelFeePeriod?.trim() ?? existing.hostelFeePeriod;
            existing.totalSeats = dto.totalSeats ?? existing.totalSeats;
            existing.bondYears = dto.bondYears ?? existing.bondYears;
            existing.bondPenalty = dto.bondPenalty ?? existing.bondPenalty;
            existing.stipendAmount = dto.stipendAmount ?? existing.stipendAmount;
            existing.stipendYear2 = dto.stipendYear2 ?? existing.stipendYear2;
            existing.stipendYear3 = dto.stipendYear3 ?? existing.stipendYear3;
            existing.courseType = dto.courseType?.trim() ?? existing.courseType;
            existing.degreeType = dto.degreeType?.trim() ?? existing.degreeType;
            existing.degreeTerm = dto.degreeTerm?.trim() ?? existing.degreeTerm;
            existing.durationYears = dto.durationYears ?? existing.durationYears;
            existing.feeUpdatedFor = dto.feeUpdatedFor ?? existing.feeUpdatedFor;
            existing.bondUpdatedFor = dto.bondUpdatedFor ?? existing.bondUpdatedFor;
            existing.stipendUpdatedFor = dto.stipendUpdatedFor ?? existing.stipendUpdatedFor;
            existing.feeRemarks = dto.feeRemarks?.trim() ?? existing.feeRemarks;
            existing.stipendRemarks = dto.stipendRemarks?.trim() ?? existing.stipendRemarks;
            existing.bondRemarks = dto.bondRemarks?.trim() ?? existing.bondRemarks;
            existing.deductionDetails = dto.deductionDetails ?? existing.deductionDetails;
            existing.remarks = dto.remarks?.trim() ?? existing.remarks;
            existing.isOpenState = dto.isOpenState ?? existing.isOpenState;
            return this.seatRepository.save(existing);
        }

        const seat = this.seatRepository.create({
            collegeId: college.id,
            courseId: course.id,
            programName,
            counsellingTypeId: counsellingType.id,
            quotaName,
            annualTuitionFee: dto.annualTuitionFee,
            hostelFee: dto.hostelFee ?? null,
            hostelFeeDescription: dto.hostelFeeDescription?.trim() || null,
            hostelFeeMin: dto.hostelFeeMin ?? null,
            hostelFeeMax: dto.hostelFeeMax ?? null,
            hostelFeePeriod: dto.hostelFeePeriod?.trim() || null,
            totalSeats: dto.totalSeats ?? null,
            bondYears: dto.bondYears ?? 0,
            bondPenalty: dto.bondPenalty ?? null,
            stipendAmount: dto.stipendAmount ?? null,
            stipendYear2: dto.stipendYear2 ?? null,
            stipendYear3: dto.stipendYear3 ?? null,
            courseType: dto.courseType?.trim() || null,
            degreeType: dto.degreeType?.trim() || null,
            degreeTerm: dto.degreeTerm?.trim() || null,
            durationYears: dto.durationYears ?? null,
            feeUpdatedFor: dto.feeUpdatedFor ?? null,
            bondUpdatedFor: dto.bondUpdatedFor ?? null,
            stipendUpdatedFor: dto.stipendUpdatedFor ?? null,
            feeRemarks: dto.feeRemarks?.trim() || null,
            stipendRemarks: dto.stipendRemarks?.trim() || null,
            bondRemarks: dto.bondRemarks?.trim() || null,
            deductionDetails: dto.deductionDetails ?? null,
            remarks: dto.remarks?.trim() || null,
            isOpenState: dto.isOpenState ?? false,
            isActive: true,
        });

        return this.seatRepository.save(seat);
    }

    async upsertClosingRank(seatId: string, dto: UpsertClosingRankDto): Promise<ClosingRank> {
        const seat = await this.seatRepository.findOne({ where: { id: seatId } });
        if (!seat) {
            throw new NotFoundException('College seat not found');
        }

        const session = await this.sessionsService.findOrCreate(dto.session);
        const rankType = dto.rankType ?? RankType.AIR;

        const existing = await this.closingRankRepository.findOne({
            where: {
                collegeSeatId: seat.id,
                sessionId: session.id,
                round: dto.round,
                candidateCategory: dto.candidateCategory,
                rankType,
            },
        });

        if (existing) {
            existing.stateId = dto.stateId?.trim().toUpperCase() ?? existing.stateId;
            existing.openingRank = dto.openingRank ?? existing.openingRank;
            existing.closingRank = dto.closingRank;
            existing.displayCount = dto.displayCount ?? existing.displayCount;
            existing.closingScore = dto.closingScore ?? existing.closingScore;
            return this.closingRankRepository.save(existing);
        }

        const record = this.closingRankRepository.create({
            collegeSeatId: seat.id,
            sessionId: session.id,
            round: dto.round,
            candidateCategory: dto.candidateCategory,
            rankType,
            stateId: dto.stateId?.trim().toUpperCase() || null,
            openingRank: dto.openingRank ?? null,
            closingRank: dto.closingRank,
            displayCount: dto.displayCount ?? null,
            closingScore: dto.closingScore ?? null,
        });

        return this.closingRankRepository.save(record);
    }

    async findColleges(query: QueryCollegesDto, userId?: string, userRole?: string) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

        const qb = this.seatRepository
            .createQueryBuilder('seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.course', 'course')
            .innerJoinAndSelect('seat.counsellingType', 'counsellingType');

        this.applySeatFilters(qb, query, scopedCourse);

        qb.orderBy('college.name', 'ASC')
            .addOrderBy('seat.annualTuitionFee', 'ASC')
            .skip(skip)
            .take(safeLimit);

        const [seats, total] = await qb.getManyAndCount();

        return {
            data: seats.map((seat) => ({
                collegeSeatId: seat.id,
                collegeId: seat.college.id,
                collegeName: seat.college.name,
                shortName: seat.college.shortName,
                state: seat.college.state,
                city: seat.college.city,
                instituteType: seat.college.instituteType,
                course: seat.course?.name || '',
                programName: seat.programName,
                counsellingType: seat.counsellingType?.name || '',
                quotaName: seat.quotaName,
                annualTuitionFee: seat.annualTuitionFee,
                hostelFee: seat.hostelFee,
                totalSeats: seat.totalSeats,
                bondYears: seat.bondYears,
                bondPenalty: seat.bondPenalty,
                stipendAmount: seat.stipendAmount,
                isOpenState: seat.isOpenState,
            })),
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async findCollegeById(id: string) {
        const college = await this.collegeRepository.findOne({
            where: { id, isActive: true },
            relations: {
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
            throw new NotFoundException('College not found');
        }

        return {
            id: college.id,
            name: college.name,
            shortName: college.shortName,
            slug: college.slug,
            state: college.state,
            city: college.city,
            instituteType: college.instituteType,
            establishedYear: college.establishedYear,
            bedsCount: college.bedsCount,
            universityName: college.universityName,
            website: college.website,
            seats: (college.seats ?? [])
                .filter((s) => s.isActive)
                .map((seat) => ({
                    id: seat.id,
                    course: seat.course?.name || '',
                    programName: seat.programName,
                    counsellingType: seat.counsellingType?.name || '',
                    quotaName: seat.quotaName,
                    annualTuitionFee: seat.annualTuitionFee,
                    hostelFee: seat.hostelFee,
                    totalSeats: seat.totalSeats,
                    bondYears: seat.bondYears,
                    bondPenalty: seat.bondPenalty,
                    stipendAmount: seat.stipendAmount,
                    isOpenState: seat.isOpenState,
                    closingRanks: (seat.closingRanks ?? []).map((cr) => ({
                        id: cr.id,
                        session: cr.session?.name || '',
                        round: cr.round,
                        candidateCategory: cr.candidateCategory,
                        openingRank: cr.openingRank,
                        closingRank: cr.closingRank,
                        closingScore: cr.closingScore,
                    })),
                })),
        };
    }

    async findCutoffs(query: QueryCutoffsDto, userId?: string, userRole?: string) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

        const qb = this.closingRankRepository
            .createQueryBuilder('cr')
            .innerJoinAndSelect('cr.session', 'session')
            .innerJoinAndSelect('cr.collegeSeat', 'seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.course', 'course')
            .innerJoinAndSelect('seat.counsellingType', 'counsellingType');

        this.applySeatFilters(qb, query, scopedCourse);

        if (query.session?.trim()) {
            qb.andWhere('LOWER(session.name) = LOWER(:session)', {
                session: query.session.trim(),
            });
        }

        if (query.round) {
            qb.andWhere('cr.round = :round', { round: query.round });
        }

        if (query.candidateCategory) {
            qb.andWhere('cr.candidateCategory = :candidateCategory', {
                candidateCategory: query.candidateCategory,
            });
        }

        if (typeof query.userRank === 'number') {
            const minScan = Math.max(1, Math.floor(query.userRank * 0.5));
            const maxScan = Math.ceil(query.userRank * 1.5);
            qb.andWhere('cr.closingRank BETWEEN :minScan AND :maxScan', { minScan, maxScan });
        } else {
            if (typeof query.minRank === 'number') {
                qb.andWhere('cr.closingRank >= :minRank', { minRank: query.minRank });
            }
            if (typeof query.maxRank === 'number') {
                qb.andWhere('cr.closingRank <= :maxRank', { maxRank: query.maxRank });
            }
        }

        qb.orderBy('cr.closingRank', 'ASC')
            .skip(skip)
            .take(safeLimit);

        const [records, total] = await qb.getManyAndCount();

        return {
            data: records.map((cr) => ({
                id: cr.id,
                collegeSeatId: cr.collegeSeat.id,
                collegeId: cr.collegeSeat.college.id,
                collegeName: cr.collegeSeat.college.name,
                state: cr.collegeSeat.college.state,
                instituteType: cr.collegeSeat.college.instituteType,
                course: cr.collegeSeat.course?.name || '',
                programName: cr.collegeSeat.programName,
                counsellingType: cr.collegeSeat.counsellingType?.name || '',
                quotaName: cr.collegeSeat.quotaName,
                annualTuitionFee: cr.collegeSeat.annualTuitionFee,
                bondYears: cr.collegeSeat.bondYears,
                stipendAmount: cr.collegeSeat.stipendAmount,
                isOpenState: cr.collegeSeat.isOpenState,
                session: cr.session?.name || '',
                round: cr.round,
                candidateCategory: cr.candidateCategory,
                openingRank: cr.openingRank,
                closingRank: cr.closingRank,
                closingScore: cr.closingScore,
            })),
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    private parseImportInteger(
        raw: string | undefined,
        min: number,
        fieldLabel: string,
    ): { value?: number; error?: string } {
        const trimmed = raw?.trim();
        if (!trimmed) {
            return {};
        }

        const parsed = Number(trimmed);
        if (!Number.isInteger(parsed) || parsed < min) {
            return { error: `Invalid ${fieldLabel} "${trimmed}"` };
        }

        return { value: parsed };
    }

    private parseDeductionDetails(
        raw?: string,
    ): Array<{ label: string; value: string }> | undefined {
        const trimmed = raw?.trim();
        if (!trimmed) {
            return undefined;
        }
        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed) as unknown;
                if (Array.isArray(parsed)) {
                    const cleaned = parsed
                        .filter(
                            (item): item is { label: unknown; value: unknown } =>
                                Boolean(item) && typeof item === 'object' && 'label' in item && 'value' in item,
                        )
                        .map((item) => ({
                            label: String(item.label).trim(),
                            value: String(item.value).trim(),
                        }))
                        .filter((item) => item.label && item.value);
                    return cleaned.length > 0 ? cleaned : undefined;
                }
            } catch {
                // Fall back to pipe-delimited parsing below
            }
        }

        const pairs = trimmed
            .split('|')
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part) => {
                const colonIdx = part.indexOf(':');
                if (colonIdx === -1) {
                    return { label: 'Deduction', value: part };
                }
                return {
                    label: part.slice(0, colonIdx).trim(),
                    value: part.slice(colonIdx + 1).trim(),
                };
            })
            .filter((item) => item.label && item.value);

        return pairs.length > 0 ? pairs : undefined;
    }

    private extractRowCutoffs(
        d: Record<string, string>,
        validRounds: Set<string>,
        validCategories: Set<string>,
    ): { cutoffs: UpsertClosingRankDto[]; error?: string } {
        const rawEntries: Array<{
            round: CounsellingRound;
            closingRaw: string;
            openingRaw?: string;
            scoreRaw?: string;
            displayCountRaw?: string;
            labelPrefix: string;
        }> = [];

        const hasLegacyRoundTarget = Boolean(d.round || d.closingrank);

        for (const { prefix, round } of ROUND_IMPORT_MAPPINGS) {
            const closingRaw = d[`${prefix}closingrank`] || d[prefix] || '';
            const perRoundOpeningRaw = d[`${prefix}openingrank`] || '';
            const perRoundScoreRaw = d[`${prefix}closingscore`] || '';
            const perRoundDisplayCountRaw = d[`${prefix}displaycount`] || '';

            if (!closingRaw && !perRoundOpeningRaw && !perRoundScoreRaw && !perRoundDisplayCountRaw) {
                continue;
            }

            if (!closingRaw) {
                return {
                    cutoffs: [],
                    error: `${prefix}ClosingRank is required when ${prefix}OpeningRank, ${prefix}ClosingScore, or ${prefix}DisplayCount is provided`,
                };
            }

            rawEntries.push({
                round,
                closingRaw,
                openingRaw: perRoundOpeningRaw || (!hasLegacyRoundTarget ? d.openingrank : ''),
                scoreRaw: perRoundScoreRaw || (!hasLegacyRoundTarget ? d.closingscore : ''),
                displayCountRaw: perRoundDisplayCountRaw || (!hasLegacyRoundTarget ? d.displaycount : ''),
                labelPrefix: prefix,
            });
        }

        if (hasLegacyRoundTarget || (rawEntries.length === 0 && (d.openingrank || d.closingscore))) {
            const legacyRound = d.round?.toUpperCase();
            if (!legacyRound || !validRounds.has(legacyRound) || !d.closingrank) {
                return {
                    cutoffs: [],
                    error: 'Invalid cutoff round or closingRank',
                };
            }

            rawEntries.push({
                round: legacyRound as CounsellingRound,
                closingRaw: d.closingrank,
                openingRaw: d.openingrank,
                scoreRaw: d.closingscore,
                displayCountRaw: d.displaycount,
                labelPrefix: legacyRound,
            });
        }

        if (rawEntries.length === 0) {
            return { cutoffs: [] };
        }

        const session = d.session?.trim();
        const category = normalizeCandidateCategory(d.candidatecategory);
        if (!session || !category || !validCategories.has(category)) {
            return {
                cutoffs: [],
                error: 'Valid session and candidateCategory are required when round cutoffs are provided',
            };
        }

        const cutoffs: UpsertClosingRankDto[] = [];
        const seenRounds = new Set<CounsellingRound>();

        for (const entry of rawEntries) {
            if (seenRounds.has(entry.round)) {
                return {
                    cutoffs: [],
                    error: `Duplicate cutoff entry for ${entry.round} in the same row`,
                };
            }
            seenRounds.add(entry.round);

            const closingParsed = this.parseImportInteger(
                entry.closingRaw,
                1,
                `${entry.labelPrefix} closingRank`,
            );
            if (closingParsed.error || closingParsed.value === undefined) {
                return { cutoffs: [], error: closingParsed.error ?? 'Invalid closingRank' };
            }

            const openingParsed = this.parseImportInteger(
                entry.openingRaw,
                1,
                `${entry.labelPrefix} openingRank`,
            );
            if (openingParsed.error) {
                return { cutoffs: [], error: openingParsed.error };
            }

            const scoreParsed = this.parseImportInteger(
                entry.scoreRaw,
                0,
                `${entry.labelPrefix} closingScore`,
            );
            if (scoreParsed.error) {
                return { cutoffs: [], error: scoreParsed.error };
            }

            const displayCountParsed = this.parseImportInteger(
                entry.displayCountRaw,
                0,
                `${entry.labelPrefix} displayCount`,
            );
            if (displayCountParsed.error) {
                return { cutoffs: [], error: displayCountParsed.error };
            }

            cutoffs.push({
                session,
                round: entry.round,
                candidateCategory: category as CandidateCategory,
                openingRank: openingParsed.value,
                closingRank: closingParsed.value,
                displayCount: displayCountParsed.value,
                closingScore: scoreParsed.value,
            });
        }

        return { cutoffs };
    }

    async importColleges(buffer: Buffer, originalName: string): Promise<CollegeImportResult> {
        const parsedRows = await parseCollegeImportFile(buffer, originalName);
        const result: CollegeImportResult = {
            totalRows: parsedRows.length,
            processed: 0,
            skipped: 0,
            errors: [],
        };

        const validInstituteTypes = new Set<string>(Object.values(InstituteType));
        const validRounds = new Set<string>(Object.values(CounsellingRound));
        const validCategories = new Set<string>(Object.values(CandidateCategory));

        for (const row of parsedRows) {
            const d = row.data;
            const addError = (reason: string) => {
                result.skipped++;
                result.errors.push({ row: row.rowNumber, reason });
            };

            if (
                !d.collegename ||
                !d.state ||
                !d.course ||
                !d.programname ||
                !d.counsellingtype ||
                !d.quotaname
            ) {
                addError('Missing required college or seat fields');
                continue;
            }

            const instituteType = d.institutetype?.toUpperCase();
            if (!instituteType || !validInstituteTypes.has(instituteType)) {
                addError(`Invalid instituteType "${d.institutetype}"`);
                continue;
            }

            const annualTuitionFee = Number(d.annualtuitionfee);
            if (!d.annualtuitionfee || !Number.isFinite(annualTuitionFee) || annualTuitionFee < 0) {
                addError('Invalid annualTuitionFee');
                continue;
            }

            const { cutoffs, error: cutoffError } = this.extractRowCutoffs(
                d,
                validRounds,
                validCategories,
            );
            if (cutoffError) {
                addError(cutoffError);
                continue;
            }

            try {
                const college = await this.createCollege({
                    name: d.collegename,
                    shortName: d.shortname || undefined,
                    state: d.state,
                    city: d.city || undefined,
                    instituteType: instituteType as InstituteType,
                    managementType: d.managementtype || undefined,
                    localDistinction: d.localdistinction || undefined,
                    establishedYear: d.establishedyear ? Number(d.establishedyear) : undefined,
                    bedsCount: d.bedscount ? Number(d.bedscount) : undefined,
                    universityName: d.universityname || undefined,
                    universityType: d.universitytype || undefined,
                    website: d.website || undefined,
                });

                const seat = await this.createSeat(college.id, {
                    course: d.course,
                    programName: d.programname,
                    counsellingType: d.counsellingtype,
                    quotaName: d.quotaname,
                    annualTuitionFee,
                    hostelFee: d.hostelfee ? Number(d.hostelfee) : undefined,
                    hostelFeeDescription: d.hostelfeedescription || undefined,
                    hostelFeeMin: d.hostelfeemin ? Number(d.hostelfeemin) : undefined,
                    hostelFeeMax: d.hostelfeemax ? Number(d.hostelfeemax) : undefined,
                    hostelFeePeriod: d.hostelfeeperiod || undefined,
                    totalSeats: d.totalseats ? Number(d.totalseats) : undefined,
                    bondYears: d.bondyears ? Number(d.bondyears) : 0,
                    bondPenalty: d.bondpenalty || undefined,
                    stipendAmount: d.stipendamount ? Number(d.stipendamount) : undefined,
                    stipendYear2: d.stipendyear2 ? Number(d.stipendyear2) : undefined,
                    stipendYear3: d.stipendyear3 ? Number(d.stipendyear3) : undefined,
                    courseType: d.coursetype || undefined,
                    degreeType: d.degreetype || undefined,
                    degreeTerm: d.degreeterm || undefined,
                    durationYears: d.durationyears ? Number(d.durationyears) : undefined,
                    feeUpdatedFor: d.feeupdatedfor ? Number(d.feeupdatedfor) : undefined,
                    bondUpdatedFor: d.bondupdatedfor ? Number(d.bondupdatedfor) : undefined,
                    stipendUpdatedFor: d.stipendupdatedfor ? Number(d.stipendupdatedfor) : undefined,
                    feeRemarks: d.feeremarks || undefined,
                    stipendRemarks: d.stipendremarks || undefined,
                    bondRemarks: d.bondremarks || undefined,
                    deductionDetails: this.parseDeductionDetails(d.deductiondetails),
                    remarks: d.remarks || undefined,
                    isOpenState: d.isopenstate?.toLowerCase() === 'true',
                });

                const rowRankType = normalizeRankTypeInput(d.ranktype);

                for (const cutoff of cutoffs) {
                    await this.upsertClosingRank(seat.id, {
                        ...cutoff,
                        rankType: rowRankType,
                        stateId: d.stateid?.trim().toUpperCase() || undefined,
                        displayCount:
                            cutoff.displayCount ??
                            (d.displaycount ? Number(d.displaycount) : undefined),
                    });
                }

                result.processed++;
            } catch (err) {
                const message = err instanceof Error ? err.message : 'Failed to process row';
                addError(message);
            }
        }

        return result;
    }
}
