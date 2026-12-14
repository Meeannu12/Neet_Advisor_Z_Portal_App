import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { University } from './entities/university.entity.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import { UNIVERSITY_TYPE_OPTIONS } from '../colleges/constants/counselling.constants.js';
import { InstitutesService } from '../institutes/institutes.service.js';
import {
    formatStateOption,
    formatUniversityTypeOption,
    matchesStateFilter,
    sortStateOptions,
    type OptionDto,
} from '../../common/utils/explore-query.util.js';
import type {
    CreateUniversityDto,
    QueryUniversitiesDto,
    QueryUniversityInstitutesDto,
} from './dto/query-universities.dto.js';

@Injectable()
export class UniversitiesService {
    constructor(
        @InjectRepository(University)
        private readonly universityRepository: Repository<University>,
        @InjectRepository(College)
        private readonly collegeRepository: Repository<College>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly institutesService: InstitutesService,
    ) {}

    private generateSlug(name: string): string {
        return name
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

    private filterActiveCollegesByCourse(
        colleges: College[] = [],
        scopedCourse?: string,
    ): College[] {
        const activeColleges = colleges.filter((c) => c.isActive);
        if (!scopedCourse) {
            return activeColleges;
        }
        const upper = scopedCourse.toUpperCase();
        return activeColleges.filter((college) =>
            (college.seats ?? []).some(
                (seat) => seat.isActive && seat.course?.name?.trim().toUpperCase() === upper,
            ),
        );
    }

    async upsertUniversity(dto: CreateUniversityDto): Promise<University> {
        const trimmedName = dto.name.trim();
        const slug = this.generateSlug(trimmedName);

        const existing = await this.universityRepository.findOne({
            where: [{ slug }, { name: trimmedName }],
        });
        if (existing) {
            existing.name = trimmedName;
            existing.universityType = dto.universityType?.trim() ?? existing.universityType;
            existing.state = dto.state?.trim() ?? existing.state;
            existing.websiteUrl = dto.websiteUrl?.trim() ?? existing.websiteUrl;
            return this.universityRepository.save(existing);
        }

        const created = this.universityRepository.create({
            name: trimmedName,
            slug,
            universityType: dto.universityType?.trim() || null,
            state: dto.state?.trim() || null,
            websiteUrl: dto.websiteUrl?.trim() || null,
            isActive: true,
        });
        return this.universityRepository.save(created);
    }

    async findAll(
        query: QueryUniversitiesDto,
        userId?: string,
        userRole?: string,
    ) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

        const universities = await this.universityRepository.find({
            where: { isActive: true },
            relations: {
                colleges: {
                    seats: {
                        course: true,
                    },
                },
            },
            order: { name: 'ASC' },
        });

        const searchTerm = query.search?.trim().toLowerCase();
        const typeFilters = query.universityType?.map((v) => v.trim().toLowerCase()) ?? [];
        const stateFilters = query.state ?? [];

        const filtered = universities.filter((univ) => {
            const typeOption = formatUniversityTypeOption(univ.universityType);
            const stateOption = formatStateOption(univ.state);

            if (searchTerm) {
                const haystack = [
                    univ.name,
                    typeOption?.name,
                    typeOption?.id,
                    stateOption.name,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(searchTerm)) {
                    return false;
                }
            }

            if (typeFilters.length > 0) {
                if (
                    !typeOption ||
                    (!typeFilters.includes(typeOption.id.toLowerCase()) &&
                        !typeFilters.includes(typeOption.name.toLowerCase()))
                ) {
                    return false;
                }
            }

            if (stateFilters.length > 0 && !matchesStateFilter(univ.state, stateFilters)) {
                return false;
            }

            return true;
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const pageItems = filtered.slice(start, start + safeLimit);

        return {
            data: pageItems.map((univ) => ({
                id: univ.id,
                name: univ.name,
                universityType: formatUniversityTypeOption(univ.universityType),
                state: formatStateOption(univ.state),
                websiteUrl: univ.websiteUrl ?? null,
                instituteCount: this.filterActiveCollegesByCourse(
                    univ.colleges,
                    scopedCourse,
                ).length,
            })),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getFilters() {
        const universities = await this.universityRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });

        const typeMap = new Map<string, OptionDto>(
            UNIVERSITY_TYPE_OPTIONS.map((opt) => [opt.id, { id: opt.id, name: opt.name }]),
        );
        const stateMap = new Map<string, OptionDto>();

        for (const univ of universities) {
            const typeOpt = formatUniversityTypeOption(univ.universityType);
            if (typeOpt) {
                typeMap.set(typeOpt.id, typeOpt);
            }
            const stateOpt = formatStateOption(univ.state);
            stateMap.set(stateOpt.id, stateOpt);
        }

        return {
            universityTypes: Array.from(typeMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
            states: sortStateOptions(Array.from(stateMap.values())),
        };
    }

    async findOne(
        universityId: string,
        userId?: string,
        userRole?: string,
    ) {
        const scopedCourse = await this.resolveScopedCourse(undefined, userId, userRole);
        const univ = await this.universityRepository.findOne({
            where: { id: universityId, isActive: true },
            relations: {
                colleges: {
                    seats: {
                        course: true,
                    },
                },
            },
        });

        if (!univ) {
            throw new NotFoundException('University not found');
        }

        return {
            id: univ.id,
            name: univ.name,
            universityType: formatUniversityTypeOption(univ.universityType),
            state: formatStateOption(univ.state),
            websiteUrl: univ.websiteUrl ?? null,
            instituteCount: this.filterActiveCollegesByCourse(
                univ.colleges,
                scopedCourse,
            ).length,
        };
    }

    async findUniversityInstitutes(
        universityId: string,
        query: QueryUniversityInstitutesDto,
        userId?: string,
        userRole?: string,
    ) {
        const univ = await this.universityRepository.findOne({
            where: { id: universityId, isActive: true },
        });
        if (!univ) {
            throw new NotFoundException('University not found');
        }

        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const scopedCourse = await this.resolveScopedCourse(query.course, userId, userRole);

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
            .andWhere('college.universityId = :universityId', { universityId })
            .orderBy('college.name', 'ASC')
            .getMany();

        const searchTerm = query.search?.trim().toLowerCase();
        const filtered = colleges.filter((college) => {
            if (scopedCourse) {
                const hasCourse = (college.seats ?? []).some(
                    (s) => s.course?.name?.trim().toUpperCase() === scopedCourse.toUpperCase(),
                );
                if (!hasCourse) return false;
            }
            if (searchTerm) {
                const haystack = [college.name, college.shortName, college.city, college.state]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(searchTerm)) {
                    return false;
                }
            }
            return true;
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const pageItems = filtered.slice(start, start + safeLimit);

        return {
            data: pageItems.map((college) => {
                const scopedSeats = scopedCourse
                    ? (college.seats ?? []).filter(
                          (s) => s.course?.name?.trim().toUpperCase() === scopedCourse.toUpperCase(),
                      )
                    : (college.seats ?? []);
                return this.institutesService.toInstituteSummary(college, scopedSeats);
            }),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }
}
