import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SeatIncrease } from '../entities/seat-increase.entity.js';
import { College } from '../../colleges/entities/college.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { SessionsService } from '../../sessions/sessions.service.js';
import { CoursesService } from '../../courses/courses.service.js';
import {
    formatClinicalTypeOption,
    formatDegreeTypeOption,
    formatInstituteTypeOption,
    toStableId,
    type OptionDto,
} from '../../../common/utils/explore-query.util.js';
import {
    addOption,
    extractSessionYear,
    matchesOptionFilter,
    parseOptionalBooleanCell,
    resolveUserScopedCourseId,
    sortOptionsAlpha,
} from '../utils/tools-query.util.js';
import { parseToolsImportFile } from '../utils/tools-import-parser.util.js';
import type { ToolsImportResult } from './allotment-mapping.service.js';
import type {
    QuerySeatIncreasesDto,
    QuerySeatIncreasesOptionsDto,
} from '../dto/tools.dto.js';

@Injectable()
export class SeatIncreasesService {
    constructor(
        @InjectRepository(SeatIncrease)
        private readonly seatIncreaseRepository: Repository<SeatIncrease>,
        @InjectRepository(College)
        private readonly collegeRepository: Repository<College>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly sessionsService: SessionsService,
        private readonly coursesService: CoursesService,
    ) {}

    private async loadPublishedRows(scopedCourseId?: string) {
        const qb = this.seatIncreaseRepository
            .createQueryBuilder('row')
            .leftJoinAndSelect('row.session', 'session')
            .leftJoinAndSelect('row.college', 'college')
            .leftJoinAndSelect('row.collegeSeat', 'seat')
            .where('row.isPublished = :published', { published: true });

        if (scopedCourseId) {
            qb.andWhere('(row.courseId IS NULL OR row.courseId = :courseId)', {
                courseId: scopedCourseId,
            });
        }

        return qb.getMany();
    }

    async getOptions(
        query: QuerySeatIncreasesOptionsDto,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourseId = await resolveUserScopedCourseId(
            this.userRepository,
            userId,
            userRole,
        );
        const rows = await this.loadPublishedRows(scopedCourseId);

        const sessionSet = new Set<number>();
        for (const row of rows) {
            const yr = extractSessionYear(row.session);
            if (yr >= 2000) sessionSet.add(yr);
        }
        const sessions = Array.from(sessionSet).sort((a, b) => b - a);

        const scopedRows =
            typeof query.session === 'number'
                ? rows.filter((r) => extractSessionYear(r.session) === query.session)
                : rows;

        const stateMap = new Map<string, OptionDto>();
        const instituteMap = new Map<string, OptionDto>();
        const instituteTypeMap = new Map<string, OptionDto>();
        const courseMap = new Map<string, OptionDto>();
        const courseTypeMap = new Map<string, OptionDto>();
        const degreeTypeMap = new Map<string, OptionDto>();

        for (const row of scopedRows) {
            addOption(stateMap, 'state', undefined, row.state);
            const displayInst = row.instituteShortName?.trim() || row.instituteName;
            addOption(instituteMap, 'inst', row.collegeId ?? undefined, displayInst);

            const rawInstType = row.instituteType ?? row.college?.instituteType;
            if (rawInstType) {
                const instTypeOpt = formatInstituteTypeOption(rawInstType);
                instituteTypeMap.set(instTypeOpt.id, instTypeOpt);
            }

            addOption(courseMap, 'course', row.collegeSeatId ?? undefined, row.programName);

            const ctOpt = formatClinicalTypeOption(row.courseType);
            if (ctOpt) courseTypeMap.set(ctOpt.id, ctOpt);

            const dtOpt = formatDegreeTypeOption(row.degreeType);
            if (dtOpt) degreeTypeMap.set(dtOpt.id, dtOpt);
        }

        return {
            data: {
                sessions,
                filters: {
                    states: sortOptionsAlpha(stateMap),
                    institutes: sortOptionsAlpha(instituteMap),
                    instituteTypes: sortOptionsAlpha(instituteTypeMap),
                    courses: sortOptionsAlpha(courseMap),
                    courseTypes: sortOptionsAlpha(courseTypeMap),
                    degreeTypes: sortOptionsAlpha(degreeTypeMap),
                },
            },
        };
    }

    async getRecords(
        query: QuerySeatIncreasesDto,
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

        const rows = await this.loadPublishedRows(scopedCourseId);
        const searchTerm = query.search?.trim().toLowerCase();

        const filtered = rows
            .filter((row) => extractSessionYear(row.session) === query.session)
            .map((row) => {
                const instTypeOpt = row.instituteType
                    ? formatInstituteTypeOption(row.instituteType)
                    : row.college?.instituteType
                      ? formatInstituteTypeOption(row.college.instituteType)
                      : null;
                const ctOpt = formatClinicalTypeOption(row.courseType);
                const dtOpt = formatDegreeTypeOption(row.degreeType);
                const instId = row.collegeId ?? toStableId('inst', row.instituteName);
                const courseId = row.collegeSeatId ?? toStableId('course', row.programName);
                const shortName = row.instituteShortName?.trim() || row.instituteName;

                return { row, instTypeOpt, ctOpt, dtOpt, instId, courseId, shortName };
            })
            .filter(({ row, instTypeOpt, ctOpt, dtOpt, instId, courseId, shortName }) => {
                if (
                    query.states?.length &&
                    !matchesOptionFilter(
                        toStableId('state', row.state),
                        row.state,
                        query.states,
                    )
                ) {
                    return false;
                }
                if (
                    query.instituteIds?.length &&
                    !matchesOptionFilter(instId, shortName, query.instituteIds) &&
                    !matchesOptionFilter(instId, row.instituteName, query.instituteIds)
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(
                        instTypeOpt?.id,
                        instTypeOpt?.name,
                        query.instituteTypes,
                    )
                ) {
                    return false;
                }
                if (
                    !matchesOptionFilter(courseId, row.programName, query.courseIds)
                ) {
                    return false;
                }
                if (!matchesOptionFilter(ctOpt?.id, ctOpt?.name, query.courseTypes)) {
                    return false;
                }
                if (!matchesOptionFilter(dtOpt?.id, dtOpt?.name, query.degreeTypes)) {
                    return false;
                }
                if (searchTerm) {
                    const haystack = [
                        row.instituteName,
                        row.instituteShortName,
                        row.state,
                        row.programName,
                        row.remarks,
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

        filtered.sort(
            (a, b) =>
                b.row.increase - a.row.increase ||
                a.row.instituteName.localeCompare(b.row.instituteName) ||
                a.row.programName.localeCompare(b.row.programName) ||
                a.row.id.localeCompare(b.row.id),
        );

        const total = filtered.length;
        const totalSeatIncrease = filtered.reduce(
            (sum, item) => sum + (item.row.toSeats - item.row.fromSeats),
            0,
        );
        const start = (safePage - 1) * safeLimit;
        const paged = filtered.slice(start, start + safeLimit);

        return {
            data: {
                session: query.session,
                total,
                totalSeatIncrease,
                page: safePage,
                limit: safeLimit,
                hasMore: start + safeLimit < total,
                records: paged.map(
                    ({ row, instTypeOpt, ctOpt, dtOpt, instId, courseId, shortName }) => ({
                        id: row.id,
                        state: row.state,
                        institute: {
                            id: instId,
                            name: shortName,
                            fullName: row.instituteName,
                            type: instTypeOpt?.name ?? null,
                        },
                        course: {
                            id: courseId,
                            name: row.programName,
                            courseType: ctOpt?.name ?? row.courseType ?? null,
                            degreeType: dtOpt?.name ?? row.degreeType ?? null,
                        },
                        fromSeats: row.fromSeats,
                        toSeats: row.toSeats,
                        increase: row.toSeats - row.fromSeats,
                        remarks: row.remarks ?? null,
                    }),
                ),
            },
        };
    }

    async importSeatIncreases(
        buffer: Buffer,
        originalName: string,
    ): Promise<ToolsImportResult> {
        const parsedRows = await parseToolsImportFile(
            buffer,
            originalName,
            'seat-increases',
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

            const fromSeats = Number(d.fromseats);
            const toSeats = Number(d.toseats);
            if (
                !d.session ||
                !d.state ||
                !d.institutename ||
                !d.programname ||
                !Number.isInteger(fromSeats) ||
                fromSeats < 0 ||
                !Number.isInteger(toSeats) ||
                toSeats < 0
            ) {
                addError('Invalid session, state, instituteName, programName, or seat counts');
                continue;
            }

            try {
                const [session, course, college] = await Promise.all([
                    this.sessionsService.findOrCreate(d.session),
                    d.course ? this.coursesService.findOrCreate(d.course) : Promise.resolve(null),
                    this.collegeRepository.findOne({
                        where: {
                            name: d.institutename.trim(),
                            state: d.state.trim(),
                        },
                    }),
                ]);

                const entity = this.seatIncreaseRepository.create({
                    sessionId: session.id,
                    courseId: course?.id ?? null,
                    collegeId: college?.id ?? null,
                    state: d.state.trim(),
                    instituteName: d.institutename.trim(),
                    instituteShortName:
                        d.instituteshortname?.trim() || college?.shortName || null,
                    instituteType:
                        d.institutetype?.trim().toUpperCase() ||
                        college?.instituteType ||
                        null,
                    programName: d.programname.trim(),
                    courseType: d.coursetype?.trim() || null,
                    degreeType: d.degreetype?.trim() || null,
                    fromSeats,
                    toSeats,
                    increase: toSeats - fromSeats,
                    remarks: d.remarks?.trim() || null,
                    isPublished: parseOptionalBooleanCell(d.ispublished) ?? true,
                });

                await this.seatIncreaseRepository.save(entity);
                result.processed++;
            } catch (err) {
                addError(err instanceof Error ? err.message : 'Failed to import row');
            }
        }

        return result;
    }
}
