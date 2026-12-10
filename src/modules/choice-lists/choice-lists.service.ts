import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import ExcelJS from 'exceljs';
import { ChoiceList } from './entities/choice-list.entity.js';
import { ChoiceListItem } from './entities/choice-list-item.entity.js';
import { ChoiceItemErrorReport } from './entities/choice-item-error-report.entity.js';
import { ChoiceListFilterPreset } from './entities/choice-list-filter-preset.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { CounsellingTypesService } from '../counselling-types/counselling-types.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../notifications/constants/notification.constants.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    CandidateCategory,
    ChanceTag,
    ChoiceListStatus,
    CounsellingRound,
    RankType,
} from '../colleges/constants/counselling.constants.js';
import {
    normalizeInstituteTypes,
    normalizeStringList,
    resolveFlexibleSession,
} from '../colleges/utils/counselling-normalizer.util.js';
import {
    AddChoiceListItemsDto,
    AdminAssignChoiceListDto,
    AutoGenerateChoiceListDto,
    ChoiceListItemInputDto,
    CreateChoiceListDto,
    DuplicateChoiceListDto,
    QueryChoiceListDetailDto,
    ReorderChoiceListDto,
    ReportChoiceItemErrorDto,
    SaveChoiceListDto,
    SaveFilterPresetDto,
    UpdateChoiceListItemDto,
} from './dto/choice-list.dto.js';
import {
    computeChanceTag,
    isSeatEligibleForCriteria,
} from './utils/choice-list-chance.util.js';
import {
    buildChoiceListCsv,
    buildChoiceListPdf,
} from './utils/choice-list-export.util.js';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ChoiceListsService {
    private readonly logger = new Logger(ChoiceListsService.name);

    constructor(
        @InjectRepository(ChoiceList)
        private readonly choiceListRepository: Repository<ChoiceList>,
        @InjectRepository(ChoiceListItem)
        private readonly itemRepository: Repository<ChoiceListItem>,
        @InjectRepository(CollegeSeat)
        private readonly seatRepository: Repository<CollegeSeat>,
        @InjectRepository(ClosingRank)
        private readonly closingRankRepository: Repository<ClosingRank>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly coursesService: CoursesService,
        private readonly sessionsService: SessionsService,
        private readonly counsellingTypesService: CounsellingTypesService,
        private readonly dataSource: DataSource,
        @Optional() private readonly notificationsService?: NotificationsService,
        @Optional()
        @InjectRepository(ChoiceItemErrorReport)
        private readonly errorReportRepository?: Repository<ChoiceItemErrorReport>,
        @Optional()
        @InjectRepository(ChoiceListFilterPreset)
        private readonly filterPresetRepository?: Repository<ChoiceListFilterPreset>,
        @Optional()
        @InjectRepository(Session)
        private readonly sessionRepository?: Repository<Session>,
        @Optional()
        @InjectRepository(CounsellingType)
        private readonly counsellingTypeRepository?: Repository<CounsellingType>,
    ) {}

    private async resolveTargetUserAndCriteria(
        targetUserId: string,
        userRole?: string,
        courseOverride?: string,
        domicileOverride?: string | null,
    ) {
        const user = await this.userRepository.findOne({
            where: { id: targetUserId },
            relations: { course: true },
        });
        if (!user) {
            throw new NotFoundException('User not found');
        }

        const courseName =
            userRole === UserRole.ADMIN && courseOverride?.trim()
                ? courseOverride.trim()
                : user.course?.name || courseOverride?.trim();

        if (!courseName) {
            throw new BadRequestException('Course is required for choice list');
        }

        const course = await this.coursesService.findOrCreate(courseName);
        const domicileState =
            domicileOverride !== undefined
                ? domicileOverride?.trim() || null
                : user.state ?? null;

        return { user, course, domicileState };
    }

    private async resolveSessionEntity(rawSession?: string | null): Promise<Session> {
        const trimmed = rawSession?.trim();
        if (this.sessionRepository) {
            const matched = await resolveFlexibleSession(this.sessionRepository, trimmed);
            if (matched) {
                return matched;
            }
        }
        return this.sessionsService.findOrCreate(trimmed || '2025-26');
    }

    private async resolveCounsellingTypeEntity(
        counsellingTypeId?: string | null,
        counsellingTypeName?: string | null,
    ): Promise<CounsellingType | null> {
        const idOrSlug = counsellingTypeId?.trim();
        if (idOrSlug) {
            if (this.counsellingTypeRepository) {
                const where = UUID_REGEX.test(idOrSlug)
                    ? { id: idOrSlug, isActive: true }
                    : { slug: idOrSlug.toLowerCase(), isActive: true };
                const found = await this.counsellingTypeRepository.findOne({ where });
                if (!found) {
                    throw new NotFoundException('Counselling type not found');
                }
                return found;
            }

            if (typeof this.counsellingTypesService.findByIdOrSlugOrThrow === 'function') {
                return this.counsellingTypesService.findByIdOrSlugOrThrow(idOrSlug);
            }
        }

        const name = counsellingTypeName?.trim();
        if (name) {
            return this.counsellingTypesService.findOrCreate(name);
        }

        return null;
    }

    private async assertAccess(
        id: string,
        userId: string,
        userRole?: string,
        requireMutable = false,
    ): Promise<ChoiceList> {
        const list = await this.choiceListRepository.findOne({
            where: { id },
            relations: {
                course: true,
                session: true,
                counsellingType: true,
            },
        });

        if (!list) {
            throw new NotFoundException('Choice list not found');
        }

        if (userRole !== UserRole.ADMIN && list.userId !== userId) {
            throw new ForbiddenException('You do not have access to this choice list');
        }

        if (requireMutable && list.status === ChoiceListStatus.LOCKED) {
            throw new BadRequestException('Choice list is locked and cannot be modified');
        }

        return list;
    }

    private async resolveSeatIdsFromInputs(
        inputs: ChoiceListItemInputDto[],
        defaultCounsellingTypeId?: string | null,
    ): Promise<Array<ChoiceListItemInputDto & { collegeSeatId: string }>> {
        const resolved: Array<ChoiceListItemInputDto & { collegeSeatId: string }> = [];

        for (const input of inputs) {
            if (input.collegeSeatId) {
                resolved.push({ ...input, collegeSeatId: input.collegeSeatId });
                continue;
            }

            const instituteId = input.instituteId?.trim();
            const programOrCourse = (
                input.programName ??
                input.course ??
                input.courseId
            )?.trim();
            const quota = (input.quotaName ?? input.quota ?? input.quotaId)?.trim();
            const ctId = input.counsellingTypeId?.trim() || defaultCounsellingTypeId || undefined;

            if (!instituteId || !programOrCourse || !quota) {
                throw new BadRequestException(
                    'Each item must include collegeSeatId or instituteId, course/programName, and quota',
                );
            }

            const qb = this.seatRepository
                .createQueryBuilder('seat')
                .innerJoin('seat.course', 'course')
                .where('seat.collegeId = :instituteId', { instituteId })
                .andWhere('seat.isActive = :seatActive', { seatActive: true })
                .andWhere('LOWER(seat.quotaName) = LOWER(:quota)', { quota });

            if (UUID_REGEX.test(programOrCourse)) {
                qb.andWhere('seat.courseId = :courseId', { courseId: programOrCourse });
            } else {
                qb.andWhere(
                    '(LOWER(seat.programName) = LOWER(:programOrCourse) OR LOWER(course.name) = LOWER(:programOrCourse))',
                    { programOrCourse },
                );
            }

            if (ctId) {
                qb.andWhere('seat.counsellingTypeId = :ctId', { ctId });
            }

            const matchedSeat = await qb.getOne();
            if (!matchedSeat) {
                throw new BadRequestException(
                    `No active seat found for institute "${instituteId}", course "${programOrCourse}", and quota "${quota}"`,
                );
            }

            resolved.push({ ...input, collegeSeatId: matchedSeat.id });
        }

        return resolved;
    }

    private async validateSeatsAndBuildRankMap(
        seatIds: string[],
        courseId: string,
        sessionId: string,
        round: CounsellingRound,
        candidateCategory?: CandidateCategory | null,
    ) {
        if (seatIds.length === 0) {
            return new Map<string, number>();
        }

        const uniqueSeatIds = Array.from(new Set(seatIds));
        const seats = await this.seatRepository.find({
            where: { id: In(uniqueSeatIds), isActive: true },
        });

        if (seats.length !== uniqueSeatIds.length) {
            throw new BadRequestException('One or more collegeSeatId values are invalid or inactive');
        }

        const invalidCourseSeat = seats.find((s) => s.courseId !== courseId);
        if (invalidCourseSeat) {
            throw new BadRequestException(
                'All selected college seats must match the choice list course',
            );
        }

        if (!candidateCategory) {
            return new Map<string, number>();
        }

        const closingRanks = await this.closingRankRepository.find({
            where: {
                collegeSeatId: In(uniqueSeatIds),
                sessionId,
                round,
                candidateCategory,
            },
        });

        return new Map(closingRanks.map((cr) => [cr.collegeSeatId, cr.closingRank]));
    }

    private async replaceItemsInTransaction(
        manager: EntityManager,
        choiceListId: string,
        rawItems: Array<ChoiceListItemInputDto & { collegeSeatId: string }>,
        neetRank: number | null,
        rankMap: Map<string, number>,
        existingOverrides?: Map<string, ChanceTag | null>,
    ) {
        await manager.delete(ChoiceListItem, { choiceListId });

        if (rawItems.length === 0) {
            return;
        }

        // Deduplicate by collegeSeatId preserving ordered sequence
        const seen = new Set<string>();
        const ordered = [...rawItems]
            .sort(
                (a, b) =>
                    (a.priorityOrder ?? Number.MAX_SAFE_INTEGER) -
                    (b.priorityOrder ?? Number.MAX_SAFE_INTEGER),
            )
            .filter((item) => {
                if (seen.has(item.collegeSeatId)) return false;
                seen.add(item.collegeSeatId);
                return true;
            });

        const itemRepo = manager.getRepository(ChoiceListItem);
        const entities = ordered.map((item, idx) =>
            itemRepo.create({
                choiceListId,
                collegeSeatId: item.collegeSeatId,
                priorityOrder: idx + 1,
                chanceTag: computeChanceTag(neetRank, rankMap.get(item.collegeSeatId)),
                userChanceTag: existingOverrides?.get(item.collegeSeatId) ?? null,
                notes: item.notes?.trim() || null,
            }),
        );

        await itemRepo.save(entities);
    }

    private async loadDetailedChoiceList(id: string) {
        const list = await this.choiceListRepository.findOne({
            where: { id },
            relations: {
                course: true,
                session: true,
                counsellingType: true,
                items: {
                    collegeSeat: {
                        college: true,
                        course: true,
                        counsellingType: true,
                    },
                },
            },
        });

        if (!list) {
            throw new NotFoundException('Choice list not found');
        }

        const sortedItems = [...(list.items ?? [])].sort(
            (a, b) => a.priorityOrder - b.priorityOrder,
        );

        const seatIds = sortedItems.map((item) => item.collegeSeatId);
        const allClosingRanks = seatIds.length
            ? await this.closingRankRepository.find({
                  where: { collegeSeatId: In(seatIds) },
                  relations: { session: true },
              })
            : [];

        const currentRankMap = new Map<string, ClosingRank>();
        const historyMap = new Map<string, Array<{
            session: string;
            round: CounsellingRound;
            candidateCategory: CandidateCategory;
            openingRank: number | null;
            closingRank: number;
            closingScore: number | null;
        }>>();

        for (const cr of allClosingRanks) {
            const isMatchingCurrent =
                (!cr.sessionId || cr.sessionId === list.sessionId) &&
                (!cr.round || cr.round === list.round) &&
                (!cr.candidateCategory ||
                    !list.candidateCategory ||
                    cr.candidateCategory === list.candidateCategory);

            if (isMatchingCurrent && !currentRankMap.has(cr.collegeSeatId)) {
                currentRankMap.set(cr.collegeSeatId, cr);
            }

            if (
                !list.candidateCategory ||
                !cr.candidateCategory ||
                cr.candidateCategory === list.candidateCategory
            ) {
                const entries = historyMap.get(cr.collegeSeatId) ?? [];
                entries.push({
                    session: cr.session?.name || list.session?.name || '',
                    round: cr.round ?? list.round,
                    candidateCategory:
                        cr.candidateCategory ?? list.candidateCategory ?? CandidateCategory.GEN,
                    openingRank: cr.openingRank ?? null,
                    closingRank: cr.closingRank,
                    closingScore: cr.closingScore ?? null,
                });
                historyMap.set(cr.collegeSeatId, entries);
            }
        }

        for (const entries of historyMap.values()) {
            entries.sort((a, b) => {
                const sessionCmp = b.session.localeCompare(a.session);
                if (sessionCmp !== 0) return sessionCmp;
                return a.round.localeCompare(b.round);
            });
        }

        return {
            id: list.id,
            userId: list.userId,
            createdByAdvisorId: list.createdByAdvisorId,
            title: list.title,
            course: list.course?.name || '',
            session: list.session?.name || '',
            counsellingTypeId: list.counsellingTypeId ?? null,
            counsellingType: list.counsellingType?.name || null,
            round: list.round,
            neetRank: list.neetRank ?? null,
            rankType: list.rankType ?? RankType.AIR,
            candidateCategory: list.candidateCategory ?? null,
            domicileState: list.domicileState ?? null,
            maxAnnualBudget: list.maxAnnualBudget ?? null,
            selectedCourses: list.selectedCourses ?? null,
            selectedInstituteTypes: list.selectedInstituteTypes ?? null,
            selectedInstituteStates: list.selectedInstituteStates ?? null,
            selectedQuotas: list.selectedQuotas ?? null,
            status: list.status,
            version: list.version,
            itemCount: sortedItems.length,
            lastSavedAt: list.lastSavedAt,
            createdAt: list.createdAt,
            updatedAt: list.updatedAt,
            items: sortedItems.map((item) => {
                const cutoff = currentRankMap.get(item.collegeSeatId);
                const college = item.collegeSeat.college;
                const address = [college.city, college.state].filter(Boolean).join(', ');
                return {
                    id: item.id,
                    collegeSeatId: item.collegeSeatId,
                    priorityOrder: item.priorityOrder,
                    chanceTag: item.chanceTag,
                    userChanceTag: item.userChanceTag ?? null,
                    notes: item.notes,
                    collegeId: college.id,
                    collegeName: college.name,
                    state: college.state,
                    city: college.city,
                    address,
                    instituteType: college.instituteType,
                    bedsCount: college.bedsCount ?? null,
                    course: item.collegeSeat.course?.name || list.course?.name || '',
                    programName: item.collegeSeat.programName,
                    counsellingTypeId: item.collegeSeat.counsellingTypeId,
                    counsellingType: item.collegeSeat.counsellingType?.name || '',
                    quotaName: item.collegeSeat.quotaName,
                    seatCategory: list.candidateCategory ?? null,
                    annualTuitionFee: item.collegeSeat.annualTuitionFee,
                    bondYears: item.collegeSeat.bondYears,
                    bondPenalty: item.collegeSeat.bondPenalty ?? null,
                    stipendAmount: item.collegeSeat.stipendAmount ?? null,
                    openingRank: cutoff?.openingRank ?? null,
                    closingRank: cutoff?.closingRank ?? null,
                    closingRanks: historyMap.get(item.collegeSeatId) ?? [],
                };
            }),
        };
    }

    private applyDetailFiltersAndSort(
        detail: Awaited<ReturnType<ChoiceListsService['loadDetailedChoiceList']>>,
        query?: QueryChoiceListDetailDto,
    ) {
        if (!query) {
            return detail;
        }

        const toSet = (arr?: string[]) =>
            arr && arr.length > 0 ? new Set(arr.map((v) => v.trim().toLowerCase())) : null;

        const chanceSet = toSet(query.chanceLevels);
        const quotaSet = toSet(query.quotas);
        const categorySet = toSet(query.categories);
        const stateSet = toSet(query.states);
        const instituteSet = toSet(query.institutes);
        const instituteTypeSet = toSet(normalizeInstituteTypes(query.instituteTypes));
        const courseSet = toSet(query.courses);

        let items = detail.items.filter((item) => {
            const effectiveChance = (item.userChanceTag || item.chanceTag).toLowerCase();
            if (chanceSet && !chanceSet.has(effectiveChance) && !chanceSet.has(item.chanceTag.toLowerCase())) {
                return false;
            }
            if (quotaSet && !quotaSet.has(item.quotaName.toLowerCase())) {
                return false;
            }
            if (categorySet && (!item.seatCategory || !categorySet.has(item.seatCategory.toLowerCase()))) {
                return false;
            }
            if (stateSet && !stateSet.has(item.state.toLowerCase())) {
                return false;
            }
            if (
                instituteSet &&
                !instituteSet.has(item.collegeId.toLowerCase()) &&
                !instituteSet.has(item.collegeName.toLowerCase())
            ) {
                return false;
            }
            if (instituteTypeSet && !instituteTypeSet.has(item.instituteType.toLowerCase())) {
                return false;
            }
            if (
                courseSet &&
                !courseSet.has(item.programName.toLowerCase()) &&
                !courseSet.has(item.course.toLowerCase())
            ) {
                return false;
            }
            if (typeof query.minBeds === 'number' && (item.bedsCount ?? 0) < query.minBeds) {
                return false;
            }
            if (typeof query.maxBeds === 'number' && (item.bedsCount ?? 0) > query.maxBeds) {
                return false;
            }
            if (typeof query.minFee === 'number' && item.annualTuitionFee < query.minFee) {
                return false;
            }
            if (typeof query.maxFee === 'number' && item.annualTuitionFee > query.maxFee) {
                return false;
            }
            if (typeof query.minBondYears === 'number' && item.bondYears < query.minBondYears) {
                return false;
            }
            if (typeof query.maxBondYears === 'number' && item.bondYears > query.maxBondYears) {
                return false;
            }
            const penaltyNum = item.bondPenalty ? Number(item.bondPenalty) : 0;
            if (typeof query.minBondPenalty === 'number' && penaltyNum < query.minBondPenalty) {
                return false;
            }
            if (typeof query.maxBondPenalty === 'number' && penaltyNum > query.maxBondPenalty) {
                return false;
            }
            return true;
        });

        if (query.sortBy === 'collegeName') {
            const dir = query.sortOrder === 'desc' ? -1 : 1;
            items = [...items].sort(
                (a, b) => a.collegeName.localeCompare(b.collegeName) * dir,
            );
        } else if (query.sortBy === 'priorityOrder' && query.sortOrder === 'desc') {
            items = [...items].sort((a, b) => b.priorityOrder - a.priorityOrder);
        }

        return {
            ...detail,
            items,
        };
    }

    async findAllForUser(userId: string) {
        const lists = await this.choiceListRepository.find({
            where: { userId },
            relations: {
                course: true,
                session: true,
                counsellingType: true,
                items: true,
            },
            order: { updatedAt: 'DESC' },
        });

        return {
            data: lists.map((list) => ({
                id: list.id,
                title: list.title,
                course: list.course?.name || '',
                session: list.session?.name || '',
                counsellingTypeId: list.counsellingTypeId ?? null,
                counsellingType: list.counsellingType?.name || null,
                round: list.round,
                neetRank: list.neetRank ?? null,
                rankType: list.rankType ?? RankType.AIR,
                candidateCategory: list.candidateCategory ?? null,
                domicileState: list.domicileState ?? null,
                maxAnnualBudget: list.maxAnnualBudget ?? null,
                status: list.status,
                version: list.version,
                itemCount: list.items?.length ?? 0,
                lastSavedAt: list.lastSavedAt,
                createdAt: list.createdAt,
                updatedAt: list.updatedAt,
            })),
        };
    }

    async create(
        userId: string,
        userRole: string | undefined,
        dto: CreateChoiceListDto,
        createdByAdvisorId: string | null = null,
        forcedStatus?: 'SAVED' | 'REVIEWED',
        preferenceSnapshot?: {
            selectedCourses?: string[];
            selectedInstituteTypes?: string[];
            selectedInstituteStates?: string[];
            selectedQuotas?: string[];
        },
    ) {
        const { course, domicileState } = await this.resolveTargetUserAndCriteria(
            userId,
            userRole,
            dto.course,
            dto.domicileState,
        );

        const [session, counsellingType] = await Promise.all([
            this.resolveSessionEntity(dto.session),
            this.resolveCounsellingTypeEntity(dto.counsellingTypeId, dto.counsellingType),
        ]);

        const round = dto.round ?? CounsellingRound.ROUND_1;
        const resolvedItems = await this.resolveSeatIdsFromInputs(
            dto.items ?? [],
            counsellingType?.id ?? null,
        );
        const rankMap = await this.validateSeatsAndBuildRankMap(
            resolvedItems.map((i) => i.collegeSeatId),
            course.id,
            session.id,
            round,
            dto.candidateCategory ?? null,
        );

        const hasItems = resolvedItems.length > 0;
        const now = new Date();

        const createdId = await this.dataSource.transaction(async (manager) => {
            const listRepo = manager.getRepository(ChoiceList);
            const list = listRepo.create({
                userId,
                createdByAdvisorId,
                title: dto.title.trim(),
                courseId: course.id,
                sessionId: session.id,
                counsellingTypeId: counsellingType?.id ?? null,
                round,
                neetRank: dto.neetRank ?? null,
                rankType: dto.rankType ?? RankType.AIR,
                candidateCategory: dto.candidateCategory ?? null,
                domicileState,
                maxAnnualBudget: dto.maxAnnualBudget ?? null,
                selectedCourses: preferenceSnapshot?.selectedCourses ?? null,
                selectedInstituteTypes: preferenceSnapshot?.selectedInstituteTypes ?? null,
                selectedInstituteStates: preferenceSnapshot?.selectedInstituteStates ?? null,
                selectedQuotas: preferenceSnapshot?.selectedQuotas ?? null,
                status: forcedStatus ?? (hasItems ? ChoiceListStatus.SAVED : ChoiceListStatus.DRAFT),
                version: 1,
                lastSavedAt: hasItems || forcedStatus ? now : null,
            });

            const savedList = await listRepo.save(list);
            if (hasItems) {
                await this.replaceItemsInTransaction(
                    manager,
                    savedList.id,
                    resolvedItems,
                    dto.neetRank ?? null,
                    rankMap,
                );
            }

            return savedList.id;
        });

        return this.loadDetailedChoiceList(createdId);
    }

    async adminAssign(advisorId: string, dto: AdminAssignChoiceListDto) {
        const created = await this.create(
            dto.userId,
            UserRole.ADMIN,
            dto,
            advisorId,
            dto.status ?? ChoiceListStatus.REVIEWED,
        );

        if (this.notificationsService) {
            try {
                await this.notificationsService.createSystemNotification({
                    type: NotificationType.CHOICE_LIST,
                    title: 'New choice list assigned',
                    message: `Your advisor assigned choice list "${created.title}".`,
                    targetUserId: dto.userId,
                    metadata: {
                        choiceListId: created.id,
                        round: created.round,
                    },
                });
            } catch (error) {
                this.logger.error(
                    `Failed to notify user ${dto.userId} for assigned choice list ${created.id}`,
                    error instanceof Error ? error.stack : String(error),
                );
            }
        }

        return created;
    }

    async findOne(
        id: string,
        userId: string,
        userRole?: string,
        query?: QueryChoiceListDetailDto,
    ) {
        await this.assertAccess(id, userId, userRole, false);
        const detail = await this.loadDetailedChoiceList(id);
        return this.applyDetailFiltersAndSort(detail, query);
    }

    /**
     * Explicit cross-device Save/Sync & Draft Metadata update endpoint:
     * updates metadata and optionally replaces ordered items atomically.
     */
    async save(
        id: string,
        userId: string,
        userRole: string | undefined,
        dto: SaveChoiceListDto,
    ) {
        const list = await this.assertAccess(id, userId, userRole, true);

        if (typeof dto.version === 'number' && dto.version !== list.version) {
            throw new ConflictException(
                'Choice list was modified on another device. Refresh and try saving again.',
            );
        }

        const nextRank = dto.neetRank !== undefined ? dto.neetRank : list.neetRank;
        const nextCategory =
            dto.candidateCategory !== undefined
                ? dto.candidateCategory
                : list.candidateCategory;
        const nextRound = dto.round ?? list.round;
        const nextSession = dto.session?.trim()
            ? await this.resolveSessionEntity(dto.session)
            : list.session;
        const nextCourse = dto.course?.trim()
            ? await this.coursesService.findOrCreate(dto.course.trim())
            : list.course;
        const nextCounsellingType =
            dto.counsellingTypeId !== undefined || dto.counsellingType !== undefined
                ? await this.resolveCounsellingTypeEntity(
                      dto.counsellingTypeId,
                      dto.counsellingType,
                  )
                : list.counsellingType;

        const nextSessionId = nextSession?.id ?? list.sessionId;
        const nextCourseId = nextCourse?.id ?? list.courseId;
        const nextCounsellingTypeId =
            dto.counsellingTypeId !== undefined || dto.counsellingType !== undefined
                ? nextCounsellingType?.id ?? null
                : nextCounsellingType?.id ?? list.counsellingTypeId ?? null;

        const hasItemsUpdate = Array.isArray(dto.items);
        const resolvedItems = hasItemsUpdate
            ? await this.resolveSeatIdsFromInputs(
                  dto.items!,
                  nextCounsellingTypeId,
              )
            : [];

        const existingItems =
            (await this.itemRepository.find({
                where: { choiceListId: list.id },
                order: { priorityOrder: 'ASC' },
            })) ?? [];
        const existingOverrides = new Map(
            existingItems.map((it) => [it.collegeSeatId, it.userChanceTag ?? null]),
        );

        const seatIdsForValidation = hasItemsUpdate
            ? resolvedItems.map((i) => i.collegeSeatId)
            : existingItems.map((i) => i.collegeSeatId);

        const rankMap = await this.validateSeatsAndBuildRankMap(
            seatIdsForValidation,
            nextCourseId,
            nextSessionId,
            nextRound,
            nextCategory,
        );

        const shouldRecalculateExistingChance =
            !hasItemsUpdate &&
            (dto.neetRank !== undefined ||
                dto.candidateCategory !== undefined ||
                dto.round !== undefined ||
                dto.session !== undefined);

        await this.dataSource.transaction(async (manager) => {
            const listRepo = manager.getRepository(ChoiceList);
            await listRepo.update(
                { id: list.id },
                {
                    title: dto.title?.trim() ?? list.title,
                    courseId: nextCourseId,
                    sessionId: nextSessionId,
                    counsellingTypeId: nextCounsellingTypeId,
                    round: nextRound,
                    neetRank: nextRank ?? null,
                    rankType: dto.rankType ?? list.rankType ?? RankType.AIR,
                    candidateCategory: nextCategory ?? null,
                    domicileState:
                        dto.domicileState !== undefined
                            ? dto.domicileState?.trim() || null
                            : list.domicileState,
                    maxAnnualBudget:
                        dto.maxAnnualBudget !== undefined
                            ? dto.maxAnnualBudget
                            : list.maxAnnualBudget,
                    status: dto.status ?? ChoiceListStatus.SAVED,
                    lastSavedAt: new Date(),
                    version: list.version + 1,
                },
            );

            if (hasItemsUpdate) {
                await this.replaceItemsInTransaction(
                    manager,
                    list.id,
                    resolvedItems,
                    nextRank ?? null,
                    rankMap,
                    existingOverrides,
                );
            } else if (shouldRecalculateExistingChance) {
                const itemRepo = manager.getRepository(ChoiceListItem);
                for (const item of existingItems) {
                    await itemRepo.update(
                        { id: item.id, choiceListId: list.id },
                        {
                            chanceTag: computeChanceTag(
                                nextRank ?? null,
                                rankMap.get(item.collegeSeatId),
                            ),
                        },
                    );
                }
            }
        });

        return this.loadDetailedChoiceList(id);
    }

    async autoGenerate(
        userId: string,
        userRole: string | undefined,
        dto: AutoGenerateChoiceListDto,
    ) {
        const { course, domicileState } = await this.resolveTargetUserAndCriteria(
            userId,
            userRole,
            dto.course,
            dto.domicileState,
        );

        const [session, counsellingType] = await Promise.all([
            this.resolveSessionEntity(dto.session),
            this.resolveCounsellingTypeEntity(dto.counsellingTypeId, dto.counsellingType),
        ]);

        const round = dto.round ?? CounsellingRound.ROUND_1;
        const safeLimit = Math.min(Math.max(Number(dto.limit) || 50, 1), 100);
        const minDreamRank = Math.max(1, Math.floor(dto.neetRank * 0.5));

        const selectedCourses = normalizeStringList(dto.courses);
        const selectedInstituteTypes = normalizeInstituteTypes(dto.instituteTypes);
        const selectedInstituteStates = normalizeStringList(dto.instituteStates);
        const selectedQuotas = normalizeStringList(dto.quotas);

        const qb = this.closingRankRepository
            .createQueryBuilder('cr')
            .innerJoinAndSelect('cr.collegeSeat', 'seat')
            .innerJoinAndSelect('seat.college', 'college')
            .innerJoinAndSelect('seat.counsellingType', 'counsellingType')
            .where('seat.courseId = :courseId', { courseId: course.id })
            .andWhere('seat.isActive = :seatActive', { seatActive: true })
            .andWhere('college.isActive = :collegeActive', { collegeActive: true })
            .andWhere('cr.sessionId = :sessionId', { sessionId: session.id })
            .andWhere('cr.round = :round', { round })
            .andWhere('cr.candidateCategory = :category', { category: dto.candidateCategory })
            .andWhere('cr.closingRank >= :minDreamRank', { minDreamRank })
            .orderBy('cr.closingRank', 'ASC');

        if (counsellingType) {
            qb.andWhere('seat.counsellingTypeId = :counsellingTypeId', {
                counsellingTypeId: counsellingType.id,
            });
        }

        if (selectedCourses.length > 0) {
            qb.andWhere('LOWER(seat.programName) IN (:...selectedCourses)', {
                selectedCourses: selectedCourses.map((c) => c.toLowerCase()),
            });
        }

        if (selectedInstituteTypes.length > 0) {
            qb.andWhere('UPPER(college.instituteType) IN (:...selectedInstituteTypes)', {
                selectedInstituteTypes,
            });
        }

        const hasAllIndiaState = selectedInstituteStates.some(
            (s) => s.toLowerCase() === 'all india',
        );
        if (selectedInstituteStates.length > 0 && !hasAllIndiaState) {
            qb.andWhere('LOWER(college.state) IN (:...selectedInstituteStates)', {
                selectedInstituteStates: selectedInstituteStates.map((s) => s.toLowerCase()),
            });
        }

        if (selectedQuotas.length > 0) {
            qb.andWhere('LOWER(seat.quotaName) IN (:...selectedQuotas)', {
                selectedQuotas: selectedQuotas.map((q) => q.toLowerCase()),
            });
        }

        if (typeof dto.maxAnnualBudget === 'number') {
            qb.andWhere('seat.annualTuitionFee <= :maxBudget', {
                maxBudget: dto.maxAnnualBudget,
            });
        }

        const candidateCutoffs = await qb.getMany();
        const shouldApplyDomicileEligibility =
            selectedInstituteStates.length === 0 && Boolean(domicileState);

        const eligibleCutoffs = candidateCutoffs
            .filter((cr) => {
                if (!shouldApplyDomicileEligibility) {
                    return true;
                }
                return isSeatEligibleForCriteria(
                    {
                        annualTuitionFee: cr.collegeSeat.annualTuitionFee,
                        isOpenState: cr.collegeSeat.isOpenState,
                        collegeState: cr.collegeSeat.college.state,
                        counsellingTypeSlug: cr.collegeSeat.counsellingType?.slug,
                        counsellingTypeName: cr.collegeSeat.counsellingType?.name,
                    },
                    {
                        domicileState: domicileState!,
                        maxAnnualBudget: dto.maxAnnualBudget,
                    },
                );
            })
            .slice(0, safeLimit);

        const defaultTitle =
            dto.title?.trim() ||
            `${course.name} ${round.replace('_', ' ')} (${dto.candidateCategory})`;

        const detail = await this.create(
            userId,
            userRole,
            {
                title: defaultTitle,
                course: course.name,
                session: session.name,
                counsellingTypeId: counsellingType?.id,
                counsellingType: counsellingType?.name,
                round,
                neetRank: dto.neetRank,
                rankType: dto.rankType ?? RankType.AIR,
                candidateCategory: dto.candidateCategory,
                domicileState,
                maxAnnualBudget: dto.maxAnnualBudget,
                items: eligibleCutoffs.map((cr, idx) => ({
                    collegeSeatId: cr.collegeSeatId,
                    priorityOrder: idx + 1,
                })),
            },
            null,
            ChoiceListStatus.SAVED,
            {
                selectedCourses,
                selectedInstituteTypes,
                selectedInstituteStates,
                selectedQuotas,
            },
        );

        return {
            ...detail,
            data: {
                list: {
                    id: detail.id,
                    title: detail.title,
                    counsellingTypeId: detail.counsellingTypeId,
                    counsellingType: detail.counsellingType,
                    course: detail.course,
                    session: detail.session,
                    round: detail.round,
                    neetRank: detail.neetRank,
                    rankType: detail.rankType,
                    candidateCategory: detail.candidateCategory,
                    status: detail.status,
                    itemCount: detail.items.length,
                    createdAt: detail.createdAt,
                    updatedAt: detail.updatedAt,
                },
                items: detail.items,
            },
        };
    }

    async addItems(
        id: string,
        userId: string,
        userRole: string | undefined,
        dto: AddChoiceListItemsDto,
    ) {
        const list = await this.assertAccess(id, userId, userRole, true);
        const existingItems = await this.itemRepository.find({
            where: { choiceListId: list.id },
            order: { priorityOrder: 'ASC' },
        });

        const resolvedInputs = await this.resolveSeatIdsFromInputs(
            dto.items,
            list.counsellingTypeId,
        );

        const existingSeatIds = new Set(existingItems.map((i) => i.collegeSeatId));
        const newItems = resolvedInputs.filter((i) => !existingSeatIds.has(i.collegeSeatId));

        if (newItems.length === 0) {
            return this.loadDetailedChoiceList(id);
        }

        const rankMap = await this.validateSeatsAndBuildRankMap(
            newItems.map((i) => i.collegeSeatId),
            list.courseId,
            list.sessionId,
            list.round,
            list.candidateCategory,
        );

        await this.dataSource.transaction(async (manager) => {
            const itemRepo = manager.getRepository(ChoiceListItem);
            const startOrder = existingItems.length;
            const entities = newItems.map((item, idx) =>
                itemRepo.create({
                    choiceListId: list.id,
                    collegeSeatId: item.collegeSeatId,
                    priorityOrder: item.priorityOrder ?? startOrder + idx + 1,
                    chanceTag: computeChanceTag(
                        list.neetRank,
                        rankMap.get(item.collegeSeatId),
                    ),
                    notes: item.notes?.trim() || null,
                }),
            );
            await itemRepo.save(entities);

            await manager.getRepository(ChoiceList).update(
                { id: list.id },
                {
                    status: ChoiceListStatus.SAVED,
                    lastSavedAt: new Date(),
                    version: list.version + 1,
                },
            );
        });

        return this.loadDetailedChoiceList(id);
    }

    async updateItem(
        id: string,
        itemId: string,
        userId: string,
        userRole: string | undefined,
        dto: UpdateChoiceListItemDto,
    ) {
        const list = await this.assertAccess(id, userId, userRole, true);
        const item = await this.itemRepository.findOne({
            where: { id: itemId, choiceListId: list.id },
        });

        if (!item) {
            throw new NotFoundException('Choice list item not found');
        }

        const updatePayload: Partial<ChoiceListItem> = {};
        if (dto.userChanceTag !== undefined) {
            updatePayload.userChanceTag = dto.userChanceTag ?? null;
        }
        if (dto.notes !== undefined) {
            updatePayload.notes = dto.notes?.trim() || null;
        }

        if (Object.keys(updatePayload).length > 0) {
            await this.dataSource.transaction(async (manager) => {
                await manager
                    .getRepository(ChoiceListItem)
                    .update({ id: item.id, choiceListId: list.id }, updatePayload);
                await manager.getRepository(ChoiceList).update(
                    { id: list.id },
                    {
                        lastSavedAt: new Date(),
                        version: list.version + 1,
                    },
                );
            });
        }

        const detail = await this.loadDetailedChoiceList(id);
        const updatedItem = detail.items.find((i) => i.id === itemId);
        return {
            data: updatedItem ?? null,
        };
    }

    async reorder(
        id: string,
        userId: string,
        userRole: string | undefined,
        dto: ReorderChoiceListDto,
    ) {
        const list = await this.assertAccess(id, userId, userRole, true);

        if (typeof dto.version === 'number' && dto.version !== list.version) {
            throw new ConflictException(
                'Choice list was modified on another device. Refresh and try reordering again.',
            );
        }

        const existingItems = await this.itemRepository.find({
            where: { choiceListId: list.id },
        });
        const existingMap = new Map(existingItems.map((item) => [item.id, item]));

        if (
            dto.orderedItemIds.length !== existingItems.length ||
            dto.orderedItemIds.some((itemId) => !existingMap.has(itemId))
        ) {
            throw new BadRequestException(
                'orderedItemIds must contain every item ID in the choice list exactly once',
            );
        }

        await this.dataSource.transaction(async (manager) => {
            const itemRepo = manager.getRepository(ChoiceListItem);
            for (let idx = 0; idx < dto.orderedItemIds.length; idx++) {
                await itemRepo.update(
                    { id: dto.orderedItemIds[idx], choiceListId: list.id },
                    { priorityOrder: idx + 1 },
                );
            }

            await manager.getRepository(ChoiceList).update(
                { id: list.id },
                {
                    status: ChoiceListStatus.SAVED,
                    lastSavedAt: new Date(),
                    version: list.version + 1,
                },
            );
        });

        return this.loadDetailedChoiceList(id);
    }

    async removeItem(
        id: string,
        itemId: string,
        userId: string,
        userRole?: string,
    ) {
        const list = await this.assertAccess(id, userId, userRole, true);
        const existingItems = await this.itemRepository.find({
            where: { choiceListId: list.id },
            order: { priorityOrder: 'ASC' },
        });

        const target = existingItems.find((item) => item.id === itemId);
        if (!target) {
            throw new NotFoundException('Choice list item not found');
        }

        const remaining = existingItems.filter((item) => item.id !== itemId);

        await this.dataSource.transaction(async (manager) => {
            const itemRepo = manager.getRepository(ChoiceListItem);
            await itemRepo.delete({ id: itemId, choiceListId: list.id });

            for (let idx = 0; idx < remaining.length; idx++) {
                await itemRepo.update(
                    { id: remaining[idx].id },
                    { priorityOrder: idx + 1 },
                );
            }

            await manager.getRepository(ChoiceList).update(
                { id: list.id },
                {
                    lastSavedAt: new Date(),
                    version: list.version + 1,
                },
            );
        });

        return this.loadDetailedChoiceList(id);
    }

    async duplicate(
        id: string,
        userId: string,
        userRole: string | undefined,
        dto: DuplicateChoiceListDto,
    ) {
        const source = await this.assertAccess(id, userId, userRole, false);
        const sourceItems = await this.itemRepository.find({
            where: { choiceListId: source.id },
            order: { priorityOrder: 'ASC' },
        });

        return this.create(source.userId, UserRole.ADMIN, {
            title: dto.title?.trim() || `${source.title} (Copy)`,
            course: source.course.name,
            session: dto.session?.trim() || source.session.name,
            counsellingTypeId: source.counsellingTypeId ?? undefined,
            counsellingType: source.counsellingType?.name,
            round: dto.round ?? source.round,
            neetRank: source.neetRank,
            rankType: source.rankType ?? RankType.AIR,
            candidateCategory: source.candidateCategory,
            domicileState: source.domicileState,
            maxAnnualBudget: source.maxAnnualBudget ?? undefined,
            items: sourceItems.map((item) => ({
                collegeSeatId: item.collegeSeatId,
                priorityOrder: item.priorityOrder,
                notes: item.notes ?? undefined,
            })),
        });
    }

    async getFilterOptions(id: string, userId: string, userRole?: string) {
        await this.assertAccess(id, userId, userRole, false);
        const detail = await this.loadDetailedChoiceList(id);

        const quotas = new Set<string>();
        const categories = new Set<string>();
        const states = new Set<string>();
        const institutes = new Map<string, string>();
        const instituteTypes = new Set<string>();
        const courses = new Set<string>();
        const chanceLevels = new Set<string>();

        const beds: number[] = [];
        const fees: number[] = [];
        const bondYearsList: number[] = [];
        const bondPenalties: number[] = [];

        for (const item of detail.items) {
            if (item.quotaName) quotas.add(item.quotaName);
            if (item.seatCategory) categories.add(item.seatCategory);
            if (item.state) states.add(item.state);
            if (item.collegeId) institutes.set(item.collegeId, item.collegeName);
            if (item.instituteType) instituteTypes.add(item.instituteType);
            if (item.programName) courses.add(item.programName);
            chanceLevels.add(item.userChanceTag || item.chanceTag);

            if (typeof item.bedsCount === 'number') beds.push(item.bedsCount);
            fees.push(item.annualTuitionFee);
            bondYearsList.push(item.bondYears);
            if (item.bondPenalty !== null && item.bondPenalty !== undefined) {
                const parsedPenalty = Number(item.bondPenalty);
                if (Number.isFinite(parsedPenalty)) {
                    bondPenalties.push(parsedPenalty);
                }
            }
        }

        const minMax = (values: number[]) =>
            values.length > 0
                ? { min: Math.min(...values), max: Math.max(...values) }
                : { min: 0, max: 0 };

        return {
            data: {
                quota: Array.from(quotas)
                    .sort()
                    .map((name) => ({ id: name, name })),
                category: (categories.size > 0
                    ? Array.from(categories)
                    : Object.values(CandidateCategory)
                )
                    .sort()
                    .map((name) => ({ id: name, name })),
                states: Array.from(states)
                    .sort()
                    .map((name) => ({ id: name, name })),
                institutes: Array.from(institutes.entries())
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([instId, name]) => ({ id: instId, name })),
                instituteTypes: Array.from(instituteTypes)
                    .sort()
                    .map((name) => ({ id: name, name })),
                courses: Array.from(courses)
                    .sort()
                    .map((name) => ({ id: name, name })),
                chanceLevels:
                    chanceLevels.size > 0
                        ? Array.from(chanceLevels)
                        : Object.values(ChanceTag),
                ranges: {
                    bedsCount: minMax(beds),
                    annualTuitionFee: minMax(fees),
                    bondYears: minMax(bondYearsList),
                    bondPenalty: minMax(bondPenalties),
                },
            },
        };
    }

    async getFilterPreset(id: string, userId: string, userRole?: string) {
        await this.assertAccess(id, userId, userRole, false);
        const preset = await this.filterPresetRepository?.findOne({
            where: { userId, choiceListId: id },
        });
        return {
            data: {
                choiceListId: id,
                filters: preset?.filters ?? {},
                updatedAt: preset?.updatedAt ?? null,
            },
        };
    }

    async saveFilterPreset(
        id: string,
        userId: string,
        userRole: string | undefined,
        dto: SaveFilterPresetDto,
    ) {
        if (!this.filterPresetRepository) {
            throw new Error('Filter preset repository is not configured');
        }
        await this.assertAccess(id, userId, userRole, false);

        let preset = await this.filterPresetRepository.findOne({
            where: { userId, choiceListId: id },
        });
        if (!preset) {
            preset = this.filterPresetRepository.create({
                userId,
                choiceListId: id,
                filters: dto.filters,
            });
        } else {
            preset.filters = dto.filters;
        }

        const saved = await this.filterPresetRepository.save(preset);
        return {
            data: {
                choiceListId: id,
                filters: saved.filters,
                updatedAt: saved.updatedAt,
            },
        };
    }

    async reportItemError(
        id: string,
        itemId: string,
        userId: string,
        userRole: string | undefined,
        dto: ReportChoiceItemErrorDto,
    ) {
        if (!this.errorReportRepository) {
            throw new Error('Error report repository is not configured');
        }
        await this.assertAccess(id, userId, userRole, false);

        const item = await this.itemRepository.findOne({
            where: { id: itemId, choiceListId: id },
        });
        if (!item) {
            throw new NotFoundException('Choice list item not found');
        }

        const report = this.errorReportRepository.create({
            userId,
            choiceListId: id,
            choiceListItemId: item.id,
            collegeSeatId: item.collegeSeatId,
            category: dto.category?.trim() || null,
            message: dto.message.trim(),
            status: 'pending',
        });

        const saved = await this.errorReportRepository.save(report);
        return {
            data: saved,
        };
    }

    async exportExcel(id: string, userId: string, userRole?: string) {
        const result = await this.exportChoiceList(id, userId, userRole, 'xlsx');
        return {
            fileName: result.fileName,
            buffer: result.buffer,
        };
    }

    async exportChoiceList(
        id: string,
        userId: string,
        userRole: string | undefined,
        format: 'xlsx' | 'csv' | 'pdf' = 'xlsx',
    ) {
        const detail = await this.findOne(id, userId, userRole);
        const safeFileName =
            detail.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'choice-list';

        if (format === 'csv') {
            return {
                fileName: `${safeFileName}.csv`,
                contentType: 'text/csv; charset=utf-8',
                buffer: buildChoiceListCsv(detail),
            };
        }

        if (format === 'pdf') {
            return {
                fileName: `${safeFileName}.pdf`,
                contentType: 'application/pdf',
                buffer: buildChoiceListPdf(detail),
            };
        }

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Choice List');

        sheet.columns = [
            { header: 'Priority', key: 'priorityOrder', width: 10 },
            { header: 'College Name', key: 'collegeName', width: 42 },
            { header: 'State', key: 'state', width: 18 },
            { header: 'Institute Type', key: 'instituteType', width: 16 },
            { header: 'Program', key: 'programName', width: 22 },
            { header: 'Counselling Type', key: 'counsellingType', width: 22 },
            { header: 'Quota', key: 'quotaName', width: 18 },
            { header: 'Annual Fee', key: 'annualTuitionFee', width: 15 },
            { header: 'Bond (Years)', key: 'bondYears', width: 14 },
            { header: 'Closing Rank', key: 'closingRank', width: 14 },
            { header: 'Chance', key: 'chanceTag', width: 14 },
            { header: 'Notes', key: 'notes', width: 30 },
        ];

        for (const item of detail.items) {
            sheet.addRow({
                priorityOrder: item.priorityOrder,
                collegeName: item.collegeName,
                state: item.state,
                instituteType: item.instituteType,
                programName: item.programName,
                counsellingType: item.counsellingType,
                quotaName: item.quotaName,
                annualTuitionFee: item.annualTuitionFee,
                bondYears: item.bondYears,
                closingRank: item.closingRank ?? '-',
                chanceTag: item.userChanceTag || item.chanceTag,
                notes: item.notes ?? '',
            });
        }

        const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
        return {
            fileName: `${safeFileName}.xlsx`,
            contentType:
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer,
        };
    }
}
