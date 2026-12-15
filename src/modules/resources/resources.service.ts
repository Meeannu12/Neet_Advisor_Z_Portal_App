import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResourceSet } from './entities/resource-set.entity.js';
import {
    ResourceEntry,
    type ResourceLinkItem,
} from './entities/resource-entry.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import { toCanonicalSessionYear } from '../colleges/utils/counselling-normalizer.util.js';
import { parseResourcesImportFile } from './utils/resources-import-parser.util.js';
import type {
    CreateResourceEntryDto,
    CreateResourceSetDto,
    QueryResourceSetsDto,
} from './dto/resources.dto.js';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ResourcesImportResult {
    totalRows: number;
    processed: number;
    skipped: number;
    errors: Array<{ row: number; reason: string }>;
}

@Injectable()
export class ResourcesService {
    constructor(
        @InjectRepository(ResourceSet)
        private readonly resourceSetRepository: Repository<ResourceSet>,
        @InjectRepository(ResourceEntry)
        private readonly resourceEntryRepository: Repository<ResourceEntry>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly coursesService: CoursesService,
    ) {}

    private async resolveScopedCourseId(
        queryCourse?: string,
        userId?: string,
        userRole?: string,
    ): Promise<string | undefined> {
        if (userId && userRole !== UserRole.ADMIN) {
            const user = await this.userRepository.findOne({
                where: { id: userId },
                select: ['id', 'courseId'],
            });
            return user?.courseId ?? undefined;
        }
        if (queryCourse?.trim()) {
            const course = await this.coursesService.findByName(queryCourse);
            return course?.id;
        }
        return undefined;
    }

    private normalizeSessions(rawSessions: string[]): string[] {
        const clean = new Set<string>();
        for (const item of rawSessions) {
            const canonical = toCanonicalSessionYear(item);
            if (canonical) clean.add(canonical);
        }
        return Array.from(clean);
    }

    private async loadActiveSets(scopedCourseId?: string): Promise<ResourceSet[]> {
        const qb = this.resourceSetRepository
            .createQueryBuilder('set')
            .where('set.isActive = :active', { active: true })
            .orderBy('set.displayOrder', 'ASC')
            .addOrderBy('set.createdAt', 'ASC');

        if (scopedCourseId) {
            qb.andWhere('(set.courseId IS NULL OR set.courseId = :courseId)', {
                courseId: scopedCourseId,
            });
        }

        return qb.getMany();
    }

    private async findSetByIdOrSlugOrThrow(setId: string): Promise<ResourceSet> {
        const trimmed = setId.trim();
        const where = UUID_REGEX.test(trimmed)
            ? { id: trimmed, isActive: true }
            : { slug: trimmed.toLowerCase(), isActive: true };

        const set = await this.resourceSetRepository.findOne({
            where,
            relations: { entries: true },
        });
        if (!set) {
            throw new NotFoundException('Resource set not found');
        }
        return set;
    }

    private serializeEntry(entry: ResourceEntry) {
        const item: Record<string, unknown> = {};
        if (entry.date?.trim()) item.date = entry.date.trim();
        if (entry.title?.trim()) item.title = entry.title.trim();
        if (entry.description?.trim()) item.description = entry.description.trim();
        if (Array.isArray(entry.links) && entry.links.length > 0) {
            item.links = entry.links.map((l) => ({
                label: l.label,
                url: l.url,
            }));
        }
        return item;
    }

    async getSessions(userId?: string, userRole?: string) {
        const scopedCourseId = await this.resolveScopedCourseId(
            undefined,
            userId,
            userRole,
        );
        const sets = await this.loadActiveSets(scopedCourseId);

        const sessionSet = new Set<string>();
        for (const s of sets) {
            for (const year of s.sessions ?? []) {
                const canonical = toCanonicalSessionYear(year);
                if (canonical) sessionSet.add(canonical);
            }
        }

        const sessions = Array.from(sessionSet).sort((a, b) =>
            b.localeCompare(a, undefined, { numeric: true }),
        );

        return {
            success: true,
            data: {
                sessions,
            },
        };
    }

    async getSets(
        query: QueryResourceSetsDto,
        userId?: string,
        userRole?: string,
    ) {
        const targetSession = toCanonicalSessionYear(query.session);
        if (!targetSession || !/^\d{4}$/.test(targetSession)) {
            throw new BadRequestException('Invalid session year');
        }

        const scopedCourseId = await this.resolveScopedCourseId(
            query.course,
            userId,
            userRole,
        );
        const sets = await this.loadActiveSets(scopedCourseId);

        const matching = sets.filter((set) =>
            (set.sessions ?? []).some(
                (year) => toCanonicalSessionYear(year) === targetSession,
            ),
        );

        return {
            success: true,
            data: {
                sets: matching.map((set) => ({
                    id: set.id,
                    title: set.title,
                    description: set.description ?? null,
                })),
            },
        };
    }

    async getSetDetail(setId: string, userId?: string, userRole?: string) {
        const set = await this.findSetByIdOrSlugOrThrow(setId);
        const scopedCourseId = await this.resolveScopedCourseId(
            undefined,
            userId,
            userRole,
        );

        if (scopedCourseId && set.courseId && set.courseId !== scopedCourseId) {
            throw new NotFoundException('Resource set not found');
        }

        const activeEntries = (set.entries ?? [])
            .filter((e) => e.isActive)
            .sort(
                (a, b) =>
                    a.groupOrder - b.groupOrder ||
                    a.entryOrder - b.entryOrder ||
                    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
            );

        const groupsMap = new Map<string, ReturnType<ResourcesService['serializeEntry']>[]>();
        const ungroupedEntries: ReturnType<ResourcesService['serializeEntry']>[] = [];

        for (const entry of activeEntries) {
            const serialized = this.serializeEntry(entry);
            const groupName = entry.groupTitle?.trim();
            if (groupName) {
                const list = groupsMap.get(groupName) ?? [];
                list.push(serialized);
                groupsMap.set(groupName, list);
            } else {
                ungroupedEntries.push(serialized);
            }
        }

        const groups = Array.from(groupsMap.entries()).map(([title, entries]) => ({
            title,
            entries,
        }));

        const data: Record<string, unknown> = {
            id: set.id,
            title: set.detailTitle?.trim() || set.title,
            description: set.description ?? null,
        };

        if (groups.length > 0) {
            data.groups = groups;
        }
        if (ungroupedEntries.length > 0 || groups.length === 0) {
            data.entries = ungroupedEntries;
        }

        return {
            success: true,
            data,
        };
    }

    async upsertSet(dto: CreateResourceSetDto) {
        const slug = dto.slug.trim().toLowerCase();
        const sessions = this.normalizeSessions(dto.sessions);
        if (sessions.length === 0) {
            throw new BadRequestException('At least one valid session is required');
        }

        const course = dto.course?.trim()
            ? await this.coursesService.findOrCreate(dto.course)
            : null;

        let set = await this.resourceSetRepository.findOne({ where: { slug } });
        if (set) {
            set.title = dto.title.trim();
            set.detailTitle = dto.detailTitle?.trim() ?? set.detailTitle;
            set.description = dto.description?.trim() ?? set.description;
            set.sessions = sessions;
            set.courseId = course?.id ?? set.courseId;
            set.displayOrder = dto.displayOrder ?? set.displayOrder;
            set.isActive = true;
            set = await this.resourceSetRepository.save(set);
        } else {
            set = await this.resourceSetRepository.save(
                this.resourceSetRepository.create({
                    slug,
                    title: dto.title.trim(),
                    detailTitle: dto.detailTitle?.trim() || null,
                    description: dto.description?.trim() || null,
                    sessions,
                    courseId: course?.id ?? null,
                    displayOrder: dto.displayOrder ?? 0,
                    isActive: true,
                }),
            );
        }

        if (dto.entries && dto.entries.length > 0) {
            for (const entryDto of dto.entries) {
                await this.addEntry(set.id, entryDto);
            }
        }

        return {
            success: true,
            data: {
                id: set.id,
                slug: set.slug,
                title: set.title,
                description: set.description,
                sessions: set.sessions,
                displayOrder: set.displayOrder,
            },
        };
    }

    async addEntry(setId: string, dto: CreateResourceEntryDto) {
        const set = await this.findSetByIdOrSlugOrThrow(setId);
        const entity = this.resourceEntryRepository.create({
            resourceSetId: set.id,
            groupTitle: dto.groupTitle?.trim() || null,
            groupOrder: dto.groupOrder ?? 0,
            entryOrder: dto.entryOrder ?? 0,
            date: dto.date?.trim() || null,
            title: dto.title?.trim() || null,
            description: dto.description?.trim() || null,
            links: (dto.links ?? []).map((l) => ({
                label: l.label.trim(),
                url: l.url.trim(),
            })),
            isActive: true,
        });
        const saved = await this.resourceEntryRepository.save(entity);
        return {
            success: true,
            data: {
                id: saved.id,
                ...this.serializeEntry(saved),
            },
        };
    }

    private parseLinksCell(raw?: string): ResourceLinkItem[] {
        const trimmed = raw?.trim();
        if (!trimmed) return [];

        if (trimmed.startsWith('[')) {
            const parsed = JSON.parse(trimmed) as unknown;
            if (!Array.isArray(parsed)) {
                throw new BadRequestException('links JSON must be an array');
            }
            return parsed
                .map((item) => {
                    if (!item || typeof item !== 'object') return null;
                    const rec = item as Record<string, unknown>;
                    const label = String(rec.label ?? '').trim();
                    const url = String(rec.url ?? '').trim();
                    return label && url ? { label, url } : null;
                })
                .filter((x): x is ResourceLinkItem => x !== null);
        }

        return trimmed
            .split('|')
            .map((segment) => {
                const sepIdx = segment.indexOf('::');
                if (sepIdx === -1) return null;
                const label = segment.slice(0, sepIdx).trim();
                const url = segment.slice(sepIdx + 2).trim();
                return label && url ? { label, url } : null;
            })
            .filter((x): x is ResourceLinkItem => x !== null);
    }

    async importResources(
        buffer: Buffer,
        originalName: string,
    ): Promise<ResourcesImportResult> {
        const rows = await parseResourcesImportFile(buffer, originalName);
        const result: ResourcesImportResult = {
            totalRows: rows.length,
            processed: 0,
            skipped: 0,
            errors: [],
        };

        for (const row of rows) {
            const d = row.data;
            const addError = (reason: string) => {
                result.skipped++;
                result.errors.push({ row: row.rowNumber, reason });
            };

            if (!d.setslug || !d.settitle || !d.sessions) {
                addError('setSlug, setTitle, and sessions are required');
                continue;
            }

            try {
                const sessions = d.sessions
                    .split(/[|,]/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                const links = this.parseLinksCell(d.links);
                const isActive =
                    d.isactive?.trim().toLowerCase() === 'false' ? false : true;
                if (!isActive) {
                    result.processed++;
                    continue;
                }

                const setRes = await this.upsertSet({
                    slug: d.setslug,
                    title: d.settitle,
                    detailTitle: d.detailtitle || undefined,
                    description: d.setdescription || undefined,
                    sessions,
                    course: d.course || undefined,
                    displayOrder: d.displayorder ? Number(d.displayorder) : 0,
                });

                const hasEntryContent = Boolean(
                    d.grouptitle ||
                        d.date ||
                        d.entrytitle ||
                        d.entrydescription ||
                        links.length > 0,
                );

                if (hasEntryContent) {
                    await this.addEntry(setRes.data.id, {
                        groupTitle: d.grouptitle || undefined,
                        groupOrder: d.grouporder ? Number(d.grouporder) : 0,
                        entryOrder: d.entryorder ? Number(d.entryorder) : 0,
                        date: d.date || undefined,
                        title: d.entrytitle || undefined,
                        description: d.entrydescription || undefined,
                        links,
                    });
                }

                result.processed++;
            } catch (err) {
                addError(err instanceof Error ? err.message : 'Failed to import row');
            }
        }

        return result;
    }
}
