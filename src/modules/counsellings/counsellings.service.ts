import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { CounsellingEvent } from './entities/counselling-event.entity.js';
import { CounsellingAnnouncement } from './entities/counselling-announcement.entity.js';
import { UserCounsellingNotificationPreference } from './entities/user-counselling-notification-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Video } from '../videos/entities/video.entity.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import { COUNSELLING_CATEGORY_OPTIONS } from '../colleges/constants/counselling.constants.js';
import {
    formatCodeLabel,
    sortStateOptions,
    toStableId,
    type OptionDto,
} from '../../common/utils/explore-query.util.js';
import type {
    CreateCounsellingAnnouncementDto,
    CreateCounsellingEventDto,
    QueryCounsellingAnnouncementsDto,
    QueryCounsellingEventsDto,
    QueryCounsellingsDto,
    UpdateCounsellingNotificationPreferencesDto,
} from './dto/counsellings.dto.js';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class CounsellingsService {
    constructor(
        @InjectRepository(CounsellingType)
        private readonly counsellingTypeRepository: Repository<CounsellingType>,
        @InjectRepository(CounsellingEvent)
        private readonly eventRepository: Repository<CounsellingEvent>,
        @InjectRepository(CounsellingAnnouncement)
        private readonly announcementRepository: Repository<CounsellingAnnouncement>,
        @InjectRepository(UserCounsellingNotificationPreference)
        private readonly notifPrefRepository: Repository<UserCounsellingNotificationPreference>,
        @InjectRepository(CollegeSeat)
        private readonly seatRepository: Repository<CollegeSeat>,
        @InjectRepository(Video)
        private readonly videoRepository: Repository<Video>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    private async findCounsellingOrThrow(idOrSlug: string): Promise<CounsellingType> {
        const trimmed = idOrSlug.trim();
        const where = UUID_REGEX.test(trimmed)
            ? { id: trimmed, isActive: true }
            : { slug: trimmed.toLowerCase(), isActive: true };

        const ct = await this.counsellingTypeRepository.findOne({ where });
        if (!ct) {
            throw new NotFoundException('Counselling not found');
        }
        return ct;
    }

    private formatRegionOption(ct: CounsellingType): OptionDto {
        const raw = ct.region?.trim() || ct.section?.trim();
        if (!raw) {
            const lower = ct.name.toLowerCase();
            if (lower.includes('all india') || lower.includes('deemed') || lower.includes('central')) {
                return { id: 'central', name: 'Central' };
            }
            if (lower.includes('afms') || lower.includes('sponsored')) {
                return { id: 'sponsored', name: 'Sponsored' };
            }
            return { id: 'state_unclassified', name: 'State' };
        }
        const lower = raw.toLowerCase();
        if (lower === 'central') return { id: 'central', name: 'Central' };
        if (lower === 'sponsored') return { id: 'sponsored', name: 'Sponsored' };
        return { id: toStableId('state', raw), name: raw };
    }

    private formatCounsellingCategoryOption(ct: CounsellingType): OptionDto {
        const raw = ct.counsellingCategory?.trim();
        if (raw) {
            const lower = raw.toLowerCase();
            const found = COUNSELLING_CATEGORY_OPTIONS.find(
                (o) => o.id.toLowerCase() === lower || o.name.toLowerCase() === lower,
            );
            if (found) {
                return { id: found.id, name: found.name };
            }
            return {
                id: lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
                name: formatCodeLabel(raw),
            };
        }

        const key = `${ct.name} ${ct.slug}`.toLowerCase();
        if (key.includes('afms')) return { id: 'afms', name: 'AFMS' };
        if (key.includes('dnb')) return { id: 'dnb_post_mbbs', name: 'DNB Post MBBS' };
        if (key.includes('cps')) return { id: 'cps', name: 'CPS' };
        if (key.includes('management') || key.includes('nri') || key.includes('private')) {
            return { id: 'management_quota', name: 'Management Quota' };
        }
        if (key.includes('state') || key.includes('government')) {
            return { id: 'government_quota', name: 'Government Quota' };
        }
        return { id: 'all_india', name: 'All India' };
    }

    private formatEventItem(event: CounsellingEvent) {
        return {
            id: event.id,
            title: event.title,
            description: event.description ?? null,
            startAt: event.startAt.toISOString(),
            endAt: event.endAt ? event.endAt.toISOString() : null,
            status: event.status,
            eventType: event.eventType ?? null,
            roundLabel: event.roundLabel ?? null,
            officialUrl: event.officialUrl ?? null,
        };
    }

    private formatAnnouncementItem(item: CounsellingAnnouncement) {
        return {
            id: item.id,
            publishedAt: item.publishedAt.toISOString(),
            title: item.title,
            summary: item.summary ?? null,
            category: item.category ?? null,
            officialUrl: item.officialUrl ?? null,
        };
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

    async findAll(query: QueryCounsellingsDto) {
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);

        const items = await this.counsellingTypeRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });

        const searchTerm = query.search?.trim().toLowerCase();
        const typeFilters = query.counsellingType?.map((v) => v.trim().toLowerCase()) ?? [];
        const stateFilters = query.state?.map((v) => v.trim().toLowerCase()) ?? [];

        const filtered = items.filter((ct) => {
            const region = this.formatRegionOption(ct);
            const category = this.formatCounsellingCategoryOption(ct);

            if (searchTerm) {
                const haystack = `${ct.name} ${region.name} ${category.name}`.toLowerCase();
                if (!haystack.includes(searchTerm)) {
                    return false;
                }
            }

            if (
                typeFilters.length > 0 &&
                !typeFilters.includes(category.id.toLowerCase()) &&
                !typeFilters.includes(category.name.toLowerCase())
            ) {
                return false;
            }

            if (
                stateFilters.length > 0 &&
                !stateFilters.includes(region.id.toLowerCase()) &&
                !stateFilters.includes(region.name.toLowerCase())
            ) {
                return false;
            }

            return true;
        });

        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const paged = filtered.slice(start, start + safeLimit);

        return {
            data: paged.map((ct) => ({
                id: ct.id,
                displayName: ct.name,
                region: this.formatRegionOption(ct),
                counsellingType: this.formatCounsellingCategoryOption(ct),
                iconUrl: ct.iconUrl ?? null,
            })),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getFilters() {
        const items = await this.counsellingTypeRepository.find({
            where: { isActive: true },
            order: { name: 'ASC' },
        });

        const typeMap = new Map<string, OptionDto>(
            COUNSELLING_CATEGORY_OPTIONS.map((o) => [o.id, { id: o.id, name: o.name }]),
        );
        const stateMap = new Map<string, OptionDto>([
            ['central', { id: 'central', name: 'Central' }],
            ['sponsored', { id: 'sponsored', name: 'Sponsored' }],
        ]);

        for (const ct of items) {
            const cat = this.formatCounsellingCategoryOption(ct);
            typeMap.set(cat.id, cat);

            const region = this.formatRegionOption(ct);
            stateMap.set(region.id, region);
        }

        const priorityIds = new Set(['central', 'sponsored']);
        const states = sortStateOptions(Array.from(stateMap.values())).sort((a, b) => {
            const aPri = priorityIds.has(a.id);
            const bPri = priorityIds.has(b.id);
            if (aPri && !bPri) return -1;
            if (!aPri && bPri) return 1;
            return a.name.localeCompare(b.name);
        });

        return {
            counsellingTypes: Array.from(typeMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
            states,
        };
    }

    async findOne(counsellingId: string, userId?: string, userRole?: string) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const scopedCourseId = await this.resolveScopedCourseId(userId, userRole);

        const videoQb = this.videoRepository
            .createQueryBuilder('video')
            .leftJoinAndSelect('video.category', 'category')
            .where('video.counsellingTypeId = :ctId', { ctId: ct.id })
            .orderBy('video.createdAt', 'DESC')
            .take(5);

        if (scopedCourseId) {
            videoQb.andWhere('video.courseId = :courseId', { courseId: scopedCourseId });
        }

        const [events, announcements, videos, notifPref] = await Promise.all([
            this.eventRepository.find({
                where: { counsellingTypeId: ct.id, isActive: true },
                order: { startAt: 'ASC' },
                take: 5,
            }),
            this.announcementRepository.find({
                where: { counsellingTypeId: ct.id, isActive: true },
                order: { publishedAt: 'DESC' },
                take: 5,
            }),
            videoQb.getMany(),
            userId
                ? this.notifPrefRepository.findOne({
                      where: { userId, counsellingTypeId: ct.id },
                  })
                : Promise.resolve(null),
        ]);

        return {
            id: ct.id,
            displayName: ct.name,
            region: this.formatRegionOption(ct),
            counsellingType: this.formatCounsellingCategoryOption(ct),
            links: {
                websiteUrl: ct.websiteUrl ?? null,
                registrationUrl: ct.registrationUrl ?? null,
                prospectusUrl: ct.prospectusUrl ?? null,
            },
            previews: {
                timeline: events.map((e) => this.formatEventItem(e)),
                announcements: announcements.map((a) => this.formatAnnouncementItem(a)),
                events: events.map((e) => this.formatEventItem(e)),
                videos: videos.map((v) => ({
                    id: v.id,
                    title: v.title,
                    thumbnailUrl: v.thumbnailUrl,
                    videoUrl: v.videoUrl,
                    duration: v.duration,
                    isPremium: v.isPremium,
                    category: v.category?.name ?? null,
                })),
            },
            notificationPreferences: {
                nerdUpdates: notifPref?.nerdUpdates ?? true,
                announcements: notifPref?.announcements ?? true,
                eventReminders: notifPref?.eventReminders ?? true,
                videos: notifPref?.videos ?? true,
            },
        };
    }

    async findQuotas(counsellingId: string, userId?: string, userRole?: string) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const scopedCourseId = await this.resolveScopedCourseId(userId, userRole);

        const qb = this.seatRepository
            .createQueryBuilder('seat')
            .select('seat.quotaName', 'quotaName')
            .where('seat.counsellingTypeId = :ctId', { ctId: ct.id })
            .andWhere('seat.isActive = :active', { active: true })
            .distinct(true);

        if (scopedCourseId) {
            qb.andWhere('seat.courseId = :courseId', { courseId: scopedCourseId });
        }

        const rows = await qb.getRawMany<{ quotaName: string }>();
        const quotas = rows
            .map((r) => r.quotaName?.trim())
            .filter((q): q is string => Boolean(q))
            .sort((a, b) => a.localeCompare(b))
            .map((name) => ({
                id: toStableId('quota', name),
                name,
            }));

        return { data: quotas };
    }

    async findTimeline(counsellingId: string) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const events = await this.eventRepository.find({
            where: { counsellingTypeId: ct.id, isActive: true },
            order: { startAt: 'ASC' },
        });

        return {
            data: events.map((e) => this.formatEventItem(e)),
        };
    }

    async findAnnouncements(
        counsellingId: string,
        query: QueryCounsellingAnnouncementsDto,
    ) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;

        const qb = this.announcementRepository
            .createQueryBuilder('announcement')
            .where('announcement.counsellingTypeId = :ctId', { ctId: ct.id })
            .andWhere('announcement.isActive = :active', { active: true });

        if (query.search?.trim()) {
            qb.andWhere(
                '(announcement.title ILIKE :search OR announcement.summary ILIKE :search OR announcement.category ILIKE :search)',
                { search: `%${query.search.trim()}%` },
            );
        }
        if (query.from) {
            qb.andWhere('announcement.publishedAt >= :from', {
                from: new Date(query.from),
            });
        }
        if (query.to) {
            qb.andWhere('announcement.publishedAt <= :to', {
                to: new Date(query.to),
            });
        }

        qb.orderBy('announcement.publishedAt', 'DESC').skip(skip).take(safeLimit);

        const [rows, total] = await qb.getManyAndCount();
        return {
            data: rows.map((item) => this.formatAnnouncementItem(item)),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async findEvents(counsellingId: string, query: QueryCounsellingEventsDto) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;

        const qb = this.eventRepository
            .createQueryBuilder('event')
            .where('event.counsellingTypeId = :ctId', { ctId: ct.id })
            .andWhere('event.isActive = :active', { active: true });

        if (query.search?.trim()) {
            qb.andWhere(
                '(event.title ILIKE :search OR event.description ILIKE :search OR event.roundLabel ILIKE :search)',
                { search: `%${query.search.trim()}%` },
            );
        }
        if (query.from) {
            qb.andWhere('event.startAt >= :from', { from: new Date(query.from) });
        }
        if (query.to) {
            qb.andWhere('event.startAt <= :to', { to: new Date(query.to) });
        }
        if (query.status && query.status.length > 0) {
            qb.andWhere('event.status IN (:...statuses)', { statuses: query.status });
        }

        qb.orderBy('event.startAt', 'DESC').skip(skip).take(safeLimit);

        const [rows, total] = await qb.getManyAndCount();
        return {
            data: rows.map((event) => this.formatEventItem(event)),
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getNotificationPreferences(counsellingId: string, userId: string) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const pref = await this.notifPrefRepository.findOne({
            where: { userId, counsellingTypeId: ct.id },
        });

        return {
            nerdUpdates: pref?.nerdUpdates ?? true,
            announcements: pref?.announcements ?? true,
            eventReminders: pref?.eventReminders ?? true,
            videos: pref?.videos ?? true,
        };
    }

    async updateNotificationPreferences(
        counsellingId: string,
        userId: string,
        dto: UpdateCounsellingNotificationPreferencesDto,
    ) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        let pref = await this.notifPrefRepository.findOne({
            where: { userId, counsellingTypeId: ct.id },
        });

        if (!pref) {
            pref = this.notifPrefRepository.create({
                userId,
                counsellingTypeId: ct.id,
                nerdUpdates: dto.nerdUpdates ?? true,
                announcements: dto.announcements ?? true,
                eventReminders: dto.eventReminders ?? true,
                videos: dto.videos ?? true,
            });
        } else {
            if (typeof dto.nerdUpdates === 'boolean') pref.nerdUpdates = dto.nerdUpdates;
            if (typeof dto.announcements === 'boolean') pref.announcements = dto.announcements;
            if (typeof dto.eventReminders === 'boolean') pref.eventReminders = dto.eventReminders;
            if (typeof dto.videos === 'boolean') pref.videos = dto.videos;
        }

        const saved = await this.notifPrefRepository.save(pref);
        return {
            nerdUpdates: saved.nerdUpdates,
            announcements: saved.announcements,
            eventReminders: saved.eventReminders,
            videos: saved.videos,
        };
    }

    async createEvent(counsellingId: string, dto: CreateCounsellingEventDto) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const entity = this.eventRepository.create({
            counsellingTypeId: ct.id,
            title: dto.title.trim(),
            description: dto.description?.trim() || null,
            startAt: new Date(dto.startAt),
            endAt: dto.endAt ? new Date(dto.endAt) : null,
            status: dto.status ?? 'upcoming',
            eventType: dto.eventType?.trim() || null,
            roundLabel: dto.roundLabel?.trim() || null,
            officialUrl: dto.officialUrl?.trim() || null,
            isActive: true,
        });
        const saved = await this.eventRepository.save(entity);
        return this.formatEventItem(saved);
    }

    async createAnnouncement(
        counsellingId: string,
        dto: CreateCounsellingAnnouncementDto,
    ) {
        const ct = await this.findCounsellingOrThrow(counsellingId);
        const entity = this.announcementRepository.create({
            counsellingTypeId: ct.id,
            title: dto.title.trim(),
            summary: dto.summary?.trim() || null,
            category: dto.category?.trim() || null,
            publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : new Date(),
            officialUrl: dto.officialUrl?.trim() || null,
            isActive: true,
        });
        const saved = await this.announcementRepository.save(entity);
        return this.formatAnnouncementItem(saved);
    }
}
