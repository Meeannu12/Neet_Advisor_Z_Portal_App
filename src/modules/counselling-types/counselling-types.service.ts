import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CounsellingType } from './entities/counselling-type.entity.js';
import { UserCounsellingPreference } from './entities/user-counselling-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';
import {
    CandidateCategory,
    InstituteType,
    RankType,
} from '../colleges/constants/counselling.constants.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    createLookupOrThrow,
    findActiveLookupOrThrow,
} from '../../common/utils/lookup-entity.util.js';
import {
    normalizeInstituteTypes,
    normalizeStringList,
    resolveFlexibleSession,
    toCanonicalSessionYear,
} from '../colleges/utils/counselling-normalizer.util.js';
import type { UpsertCounsellingPreferenceDto } from './dto/counselling-preference.dto.js';
import type { QueryChoiceOptionsDto } from './dto/query-choice-options.dto.js';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class CounsellingTypesService {
    constructor(
        @InjectRepository(CounsellingType)
        private readonly counsellingTypeRepository: Repository<CounsellingType>,
        @Optional()
        @InjectRepository(UserCounsellingPreference)
        private readonly preferenceRepository?: Repository<UserCounsellingPreference>,
        @Optional()
        @InjectRepository(CollegeSeat)
        private readonly seatRepository?: Repository<CollegeSeat>,
        @Optional()
        @InjectRepository(ClosingRank)
        private readonly closingRankRepository?: Repository<ClosingRank>,
        @Optional()
        @InjectRepository(Session)
        private readonly sessionRepository?: Repository<Session>,
        @Optional()
        @InjectRepository(User)
        private readonly userRepository?: Repository<User>,
    ) {}

    private generateSlug(name: string): string {
        return name
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/[\s_-]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    async findOrCreate(name: string): Promise<CounsellingType> {
        const normalized = name.trim();
        const slug = this.generateSlug(normalized);

        let counsellingType = await this.counsellingTypeRepository.findOne({
            where: [{ name: normalized }, { slug }],
        });

        if (!counsellingType) {
            counsellingType = this.counsellingTypeRepository.create({
                name: normalized,
                slug,
                isActive: true,
            });
            counsellingType = await this.counsellingTypeRepository.save(counsellingType);
        }

        return counsellingType;
    }

    async create(name: string): Promise<CounsellingType> {
        return createLookupOrThrow(
            this.counsellingTypeRepository,
            name,
            'CounsellingType',
            { withSlug: true },
        );
    }

    private inferSection(name: string, slug: string): string {
        const key = `${name} ${slug}`.toLowerCase();
        if (
            key.includes('all india') ||
            key.includes('aiq') ||
            key.includes('deemed') ||
            key.includes('central') ||
            key.includes('afms') ||
            key.includes('esic') ||
            key.includes('aiims')
        ) {
            return 'Central';
        }
        if (key.includes('open') || key.includes('management') || key.includes('nri')) {
            return 'Open States';
        }
        return 'State';
    }

    async findAll(): Promise<CounsellingType[]> {
        return this.counsellingTypeRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });
    }

    async findAllWithMetadata() {
        const types = await this.findAll();
        const [sessions, seatCourseRows] = await Promise.all([
            this.sessionRepository
                ? this.sessionRepository.find({
                      where: { isActive: true },
                      order: { name: 'DESC' },
                  })
                : Promise.resolve([]),
            this.seatRepository
                ? this.seatRepository
                      .createQueryBuilder('seat')
                      .innerJoin('seat.course', 'course')
                      .select('seat.counsellingTypeId', 'counsellingTypeId')
                      .addSelect('course.name', 'courseName')
                      .where('seat.isActive = :active', { active: true })
                      .distinct(true)
                      .getRawMany<{ counsellingTypeId: string; courseName: string }>()
                : Promise.resolve([]),
        ]);

        const courseMap = new Map<string, string[]>();
        for (const row of seatCourseRows) {
            const list = courseMap.get(row.counsellingTypeId) ?? [];
            if (row.courseName && !list.includes(row.courseName)) {
                list.push(row.courseName);
            }
            courseMap.set(row.counsellingTypeId, list);
        }

        const applicableSessions = sessions.map((s) => s.name);
        const canonicalSessions = Array.from(
            new Set([
                ...sessions.map((s) => toCanonicalSessionYear(s.name)),
                '2024',
                '2025',
                '2026',
            ]),
        )
            .filter((s) => /^\d{4}$/.test(s))
            .sort();

        return {
            data: types.map((ct) => {
                const section = ct.section || this.inferSection(ct.name, ct.slug);
                const courseLevels = courseMap.get(ct.id) ?? [];
                return {
                    ...ct,
                    section,
                    subtitle: section,
                    courseLevel: courseLevels.length > 0 ? courseLevels.join(' / ') : null,
                    courseLevels,
                    sessions: canonicalSessions,
                    applicableSessions,
                };
            }),
        };
    }

    async findExistingOrThrow(nameOrSlug: string): Promise<CounsellingType> {
        return findActiveLookupOrThrow(
            this.counsellingTypeRepository,
            nameOrSlug,
            'CounsellingType',
            true,
        );
    }

    async findByIdOrSlugOrThrow(idOrSlug: string): Promise<CounsellingType> {
        const trimmed = idOrSlug.trim();
        const where = UUID_REGEX.test(trimmed)
            ? { id: trimmed, isActive: true }
            : { slug: trimmed.toLowerCase(), isActive: true };

        const found = await this.counsellingTypeRepository.findOne({ where });
        if (!found) {
            throw new NotFoundException('Counselling type not found');
        }
        return found;
    }

    private async resolveScopedCourseId(
        userId: string,
        userRole?: string,
    ): Promise<string | undefined> {
        if (!this.userRepository || userRole === UserRole.ADMIN) {
            return undefined;
        }
        const user = await this.userRepository.findOne({
            where: { id: userId },
            select: ['id', 'courseId'],
        });
        return user?.courseId ?? undefined;
    }

    private async loadActiveSeatsForCounselling(
        counsellingTypeId: string,
        scopedCourseId?: string,
    ): Promise<CollegeSeat[]> {
        if (!this.seatRepository) {
            return [];
        }

        const qb = this.seatRepository
            .createQueryBuilder('seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.course', 'course')
            .where('seat.counsellingTypeId = :counsellingTypeId', { counsellingTypeId })
            .andWhere('seat.isActive = :seatActive', { seatActive: true })
            .andWhere('college.isActive = :collegeActive', { collegeActive: true });

        if (scopedCourseId) {
            qb.andWhere('seat.courseId = :scopedCourseId', { scopedCourseId });
        }

        return qb.getMany();
    }

    async getPreferences(
        userId: string,
        userRole: string | undefined,
        counsellingTypeId: string,
    ) {
        const ct = await this.findByIdOrSlugOrThrow(counsellingTypeId);
        const scopedCourseId = await this.resolveScopedCourseId(userId, userRole);

        const [pref, seats, latestSession] = await Promise.all([
            this.preferenceRepository?.findOne({
                where: { userId, counsellingTypeId: ct.id },
            }) ?? Promise.resolve(null),
            this.loadActiveSeatsForCounselling(ct.id, scopedCourseId),
            this.sessionRepository
                ? resolveFlexibleSession(this.sessionRepository, null)
                : Promise.resolve(null),
        ]);

        const programSet = new Set<string>();
        const instituteTypeSet = new Set<string>();
        const stateSet = new Set<string>();
        const quotaSet = new Set<string>();

        for (const seat of seats) {
            if (seat.programName) programSet.add(seat.programName);
            if (seat.college?.instituteType) instituteTypeSet.add(seat.college.instituteType);
            if (seat.college?.state) stateSet.add(seat.college.state);
            if (seat.quotaName) quotaSet.add(seat.quotaName);
        }

        const courses = pref?.courses ?? [];
        const instituteTypes = pref?.instituteTypes ?? [];
        const instituteStates = pref?.instituteStates ?? [];
        const quotas = pref?.quotas ?? [];
        const rankValue = pref?.rankValue ?? null;
        const category = pref?.candidateCategory ?? null;

        const configuredSections = [
            rankValue !== null && rankValue > 0,
            courses.length > 0,
            instituteTypes.length > 0,
            instituteStates.length > 0,
            quotas.length > 0,
            Boolean(category),
        ].filter(Boolean).length;

        const sortedStates = Array.from(stateSet).sort((a, b) => a.localeCompare(b));

        return {
            data: {
                counsellingTypeId: ct.id,
                counsellingType: ct.name,
                session: pref?.session ?? latestSession?.name ?? null,
                isConfigured: configuredSections === 6,
                configuredSections,
                preferences: {
                    rank: {
                        value: rankValue,
                        type: pref?.rankType ?? RankType.AIR,
                    },
                    courses,
                    instituteTypes,
                    instituteStates,
                    quotas,
                    category,
                },
                availableOptions: {
                    courses: Array.from(programSet).sort((a, b) => a.localeCompare(b)),
                    instituteTypes:
                        instituteTypeSet.size > 0
                            ? Array.from(instituteTypeSet).sort()
                            : Object.values(InstituteType),
                    instituteStates: ['All India', ...sortedStates],
                    quotas: Array.from(quotaSet).sort((a, b) => a.localeCompare(b)),
                    categories: Object.values(CandidateCategory),
                    rankTypes: Object.values(RankType),
                },
            },
        };
    }

    async upsertPreferences(
        userId: string,
        userRole: string | undefined,
        counsellingTypeId: string,
        dto: UpsertCounsellingPreferenceDto,
    ) {
        if (!this.preferenceRepository) {
            throw new Error('Preference repository is not configured');
        }

        const ct = await this.findByIdOrSlugOrThrow(counsellingTypeId);
        let pref = await this.preferenceRepository.findOne({
            where: { userId, counsellingTypeId: ct.id },
        });

        if (!pref) {
            pref = this.preferenceRepository.create({
                userId,
                counsellingTypeId: ct.id,
                rankType: RankType.AIR,
                courses: [],
                instituteTypes: [],
                instituteStates: [],
                quotas: [],
            });
        }

        if (dto.session !== undefined) {
            pref.session = dto.session?.trim() || null;
        }

        const incomingRankValue =
            dto.rank !== undefined ? dto.rank.value : dto.rankValue;
        if (incomingRankValue !== undefined) {
            pref.rankValue = incomingRankValue ?? null;
        }

        const incomingRankType =
            dto.rank?.type ?? dto.rankType;
        if (incomingRankType !== undefined) {
            pref.rankType = incomingRankType;
        }

        if (dto.courses !== undefined) {
            pref.courses = normalizeStringList(dto.courses);
        }

        if (dto.instituteTypes !== undefined) {
            pref.instituteTypes = normalizeInstituteTypes(dto.instituteTypes);
        }

        if (dto.instituteStates !== undefined) {
            pref.instituteStates = normalizeStringList(dto.instituteStates);
        }

        if (dto.quotas !== undefined) {
            pref.quotas = normalizeStringList(dto.quotas);
        }

        const incomingCategory =
            dto.category !== undefined ? dto.category : dto.candidateCategory;
        if (incomingCategory !== undefined) {
            pref.candidateCategory = incomingCategory ?? null;
        }

        await this.preferenceRepository.save(pref);
        return this.getPreferences(userId, userRole, ct.id);
    }

    async getChoiceOptions(
        counsellingTypeId: string,
        userId: string,
        userRole: string | undefined,
        query: QueryChoiceOptionsDto,
    ) {
        const ct = await this.findByIdOrSlugOrThrow(counsellingTypeId);
        const scopedCourseId = await this.resolveScopedCourseId(userId, userRole);
        const allSeats = await this.loadActiveSeatsForCounselling(ct.id, scopedCourseId);

        const courseFilter = (query.programName ?? query.course ?? query.courseId)?.trim().toLowerCase();
        const quotaFilter = (query.quota ?? query.quotaId)?.trim().toLowerCase();
        const search = query.search?.trim().toLowerCase();

        const filteredSeats = allSeats.filter((seat) => {
            if (query.instituteId && seat.collegeId !== query.instituteId) {
                return false;
            }
            if (
                courseFilter &&
                seat.programName.toLowerCase() !== courseFilter &&
                seat.courseId.toLowerCase() !== courseFilter &&
                seat.course?.name?.toLowerCase() !== courseFilter
            ) {
                return false;
            }
            if (quotaFilter && seat.quotaName.toLowerCase() !== quotaFilter) {
                return false;
            }
            return true;
        });

        const field = query.field ?? 'institute';
        let items: Array<Record<string, unknown>> = [];

        if (field === 'institute') {
            const seen = new Map<string, Record<string, unknown>>();
            for (const seat of filteredSeats) {
                const c = seat.college;
                if (!c || seen.has(c.id)) continue;
                if (
                    search &&
                    !c.name.toLowerCase().includes(search) &&
                    !(c.shortName?.toLowerCase().includes(search) ?? false) &&
                    !(c.city?.toLowerCase().includes(search) ?? false) &&
                    !c.state.toLowerCase().includes(search)
                ) {
                    continue;
                }
                seen.set(c.id, {
                    id: c.id,
                    name: c.name,
                    shortName: c.shortName,
                    state: c.state,
                    city: c.city,
                    instituteType: c.instituteType,
                });
            }
            items = Array.from(seen.values()).sort((a, b) =>
                String(a.name).localeCompare(String(b.name)),
            );
        } else if (field === 'course') {
            const seen = new Map<string, Record<string, unknown>>();
            for (const seat of filteredSeats) {
                const key = seat.programName.toLowerCase();
                if (seen.has(key)) continue;
                if (search && !key.includes(search)) {
                    continue;
                }
                seen.set(key, {
                    id: seat.programName,
                    name: seat.programName,
                    course: seat.course?.name ?? '',
                    courseId: seat.courseId,
                });
            }
            items = Array.from(seen.values()).sort((a, b) =>
                String(a.name).localeCompare(String(b.name)),
            );
        } else if (field === 'quota') {
            const seen = new Map<string, Record<string, unknown>>();
            for (const seat of filteredSeats) {
                const key = seat.quotaName.toLowerCase();
                if (seen.has(key)) continue;
                if (search && !key.includes(search)) {
                    continue;
                }
                seen.set(key, {
                    id: seat.quotaName,
                    name: seat.quotaName,
                });
            }
            items = Array.from(seen.values()).sort((a, b) =>
                String(a.name).localeCompare(String(b.name)),
            );
        } else if (field === 'category') {
            let categories: string[] = [];
            if (this.closingRankRepository && filteredSeats.length > 0) {
                const seatIds = filteredSeats.map((s) => s.id);
                const ranks = await this.closingRankRepository.find({
                    where: { collegeSeatId: In(seatIds) },
                    select: ['candidateCategory'],
                });
                categories = Array.from(new Set(ranks.map((r) => r.candidateCategory)));
            }
            if (categories.length === 0) {
                categories = Object.values(CandidateCategory);
            }
            items = categories
                .filter((cat) => !search || cat.toLowerCase().includes(search))
                .sort()
                .map((cat) => ({ id: cat, name: cat }));
        }

        const safeLimit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const start = (safePage - 1) * safeLimit;
        const paged = items.slice(start, start + safeLimit);

        return {
            data: paged,
            total: items.length,
            page: safePage,
            limit: safeLimit,
        };
    }
}
