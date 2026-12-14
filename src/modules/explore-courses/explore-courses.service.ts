import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MedicalCourse } from './entities/medical-course.entity.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import {
    CLINICAL_TYPE_OPTIONS,
    DEGREE_TERM_OPTIONS,
    DEGREE_TYPE_OPTIONS,
} from '../colleges/constants/counselling.constants.js';
import {
    formatClinicalTypeOption,
    formatDegreeTermOption,
    formatDegreeTypeOption,
    type OptionDto,
} from '../../common/utils/explore-query.util.js';
import type { QueryExploreCoursesDto } from './dto/query-explore-courses.dto.js';

@Injectable()
export class ExploreCoursesService {
    constructor(
        @InjectRepository(MedicalCourse)
        private readonly medicalCourseRepository: Repository<MedicalCourse>,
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

    private matchesOptionFilter(
        opt: OptionDto | null,
        rawCode: string,
        filterValues?: string[],
    ): boolean {
        if (!filterValues || filterValues.length === 0) {
            return true;
        }
        const normalizedFilters = filterValues.map((v) => v.trim().toLowerCase());
        if (normalizedFilters.includes(rawCode.trim().toLowerCase())) {
            return true;
        }
        if (
            opt &&
            (normalizedFilters.includes(opt.id.toLowerCase()) ||
                normalizedFilters.includes(opt.name.toLowerCase()))
        ) {
            return true;
        }
        return false;
    }

    async findAll(
        query: QueryExploreCoursesDto,
        userId?: string,
        userRole?: string,
    ) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 30, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

        const rows = await this.medicalCourseRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });

        const searchTerm = query.search?.trim().toLowerCase();

        const clinicalFilters = [
            ...(query.clinicalType ?? []),
            ...(query.clinicalTypes ?? []),
        ];
        const degreeTypeFilters = [
            ...(query.degreeType ?? []),
            ...(query.degreeTypes ?? []),
        ];
        const degreeTermFilters = [
            ...(query.degreeTerm ?? []),
            ...(query.degreeTerms ?? []),
        ];

        const filtered = rows.filter((row) => {
            if (
                scopedCourse &&
                row.courseTrack &&
                row.courseTrack.trim().toUpperCase() !== scopedCourse.toUpperCase()
            ) {
                return false;
            }

            if (searchTerm) {
                const haystack = `${row.name} ${row.degreeTerm}`.toLowerCase();
                if (!haystack.includes(searchTerm)) {
                    return false;
                }
            }

            const clinicalOpt = formatClinicalTypeOption(row.clinicalType);
            if (!this.matchesOptionFilter(clinicalOpt, row.clinicalType, clinicalFilters)) {
                return false;
            }

            const degreeTypeOpt = formatDegreeTypeOption(row.degreeType);
            if (!this.matchesOptionFilter(degreeTypeOpt, row.degreeType, degreeTypeFilters)) {
                return false;
            }

            const degreeTermOpt = formatDegreeTermOption(row.degreeTerm);
            if (!this.matchesOptionFilter(degreeTermOpt, row.degreeTerm, degreeTermFilters)) {
                return false;
            }

            return true;
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const pageItems = filtered.slice(start, start + safeLimit);

        return {
            data: pageItems.map((row) => ({
                id: row.id,
                name: row.name,
                clinicalType: formatClinicalTypeOption(row.clinicalType),
                degreeType: formatDegreeTypeOption(row.degreeType),
                degreeTerm: formatDegreeTermOption(row.degreeTerm),
                durationYears: row.durationYears ?? null,
            })),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getFilters() {
        const rows = await this.medicalCourseRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });

        const clinicalMap = new Map<string, OptionDto>(
            CLINICAL_TYPE_OPTIONS.map((c) => [c.id, { id: c.id, name: c.name }]),
        );
        const degreeTypeMap = new Map<string, OptionDto>(
            DEGREE_TYPE_OPTIONS.map((d) => [d.id, { id: d.id, name: d.name }]),
        );
        const degreeTermMap = new Map<string, OptionDto>(
            DEGREE_TERM_OPTIONS.map((t) => [t.id, { id: t.id, name: t.name }]),
        );

        for (const row of rows) {
            const c = formatClinicalTypeOption(row.clinicalType);
            if (c) clinicalMap.set(c.id, c);

            const dt = formatDegreeTypeOption(row.degreeType);
            if (dt) degreeTypeMap.set(dt.id, dt);

            const term = formatDegreeTermOption(row.degreeTerm);
            if (term) degreeTermMap.set(term.id, term);
        }

        const sortAlpha = (list: OptionDto[]) =>
            [...list].sort((a, b) => a.name.localeCompare(b.name));

        return {
            clinicalTypes: sortAlpha(Array.from(clinicalMap.values())),
            degreeTypes: sortAlpha(Array.from(degreeTypeMap.values())),
            degreeTerms: sortAlpha(Array.from(degreeTermMap.values())),
        };
    }
}
