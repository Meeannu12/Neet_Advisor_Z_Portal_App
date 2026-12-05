import {
    BadRequestException,
    Injectable,
    MessageEvent,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { Observable, Subject, filter, from, map, switchMap } from 'rxjs';
import { Notification } from './entities/notification.entity.js';
import { UserNotificationRead } from './entities/user-notification-read.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesService } from '../courses/courses.service.js';
import {
    NotificationSource,
    NotificationType,
} from './constants/notification.constants.js';
import {
    CreateAdminNotificationDto,
    CreateExternalNotificationDto,
    QueryNotificationsDto,
} from './dto/notification.dto.js';

export interface CreateSystemNotificationInput {
    type: NotificationType;
    title: string;
    message: string;
    targetUserId?: string | null;
    courseId?: string | null;
    targetState?: string | null;
    actorDeviceId?: string | null;
    metadata?: Record<string, unknown> | null;
}

export interface NotificationResponse {
    id: string;
    source: NotificationSource;
    externalId: string | null;
    type: NotificationType;
    title: string;
    message: string;
    course: string | null;
    targetState: string | null;
    actorDeviceId: string | null;
    metadata: Record<string, unknown> | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
}

@Injectable()
export class NotificationsService {
    private readonly events$ = new Subject<Notification>();

    constructor(
        @InjectRepository(Notification)
        private readonly notificationRepository: Repository<Notification>,
        @InjectRepository(UserNotificationRead)
        private readonly readRepository: Repository<UserNotificationRead>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly coursesService: CoursesService,
    ) {}

    private async loadUserOrThrow(userId: string): Promise<User> {
        const user = await this.userRepository.findOne({
            where: { id: userId },
            select: {
                id: true,
                courseId: true,
                state: true,
                createdAt: true,
            },
        });

        if (!user) {
            throw new NotFoundException('User not found');
        }

        return user;
    }

    private isNotificationVisibleToUser(notification: Notification, user: User): boolean {
        if (notification.targetUserId) {
            return notification.targetUserId === user.id;
        }

        const matchesCourse =
            !notification.courseId || notification.courseId === user.courseId;
        const matchesState =
            !notification.targetState ||
            notification.targetState.trim().toLowerCase() === user.state.trim().toLowerCase();

        return matchesCourse && matchesState && notification.createdAt >= user.createdAt;
    }

    private createVisibleNotificationsQuery(
        user: User,
        query?: QueryNotificationsDto,
    ): SelectQueryBuilder<Notification> {
        const qb = this.notificationRepository
            .createQueryBuilder('notification')
            .leftJoinAndSelect('notification.course', 'course')
            .leftJoin(
                UserNotificationRead,
                'read',
                'read."notificationId" = notification.id AND read."userId" = :userId',
                { userId: user.id },
            )
            .addSelect('read.id', 'read_id')
            .addSelect('read.readAt', 'read_at')
            .where(
                new Brackets((root) => {
                    root.where('notification.targetUserId = :userId', { userId: user.id }).orWhere(
                        new Brackets((broadcast) => {
                            broadcast
                                .where('notification.targetUserId IS NULL')
                                .andWhere('notification.createdAt >= :userCreatedAt', {
                                    userCreatedAt: user.createdAt,
                                });

                            if (user.courseId) {
                                broadcast.andWhere(
                                    '(notification.courseId IS NULL OR notification.courseId = :userCourseId)',
                                    { userCourseId: user.courseId },
                                );
                            } else {
                                broadcast.andWhere('notification.courseId IS NULL');
                            }

                            broadcast.andWhere(
                                '(notification.targetState IS NULL OR LOWER(notification.targetState) = LOWER(:userState))',
                                { userState: user.state },
                            );
                        }),
                    );
                }),
            );

        if (query?.type) {
            qb.andWhere('notification.type = :type', { type: query.type });
        }

        if (query?.source) {
            qb.andWhere('notification.source = :source', { source: query.source });
        }

        if (query?.unreadOnly) {
            qb.andWhere('read.id IS NULL');
        }

        return qb;
    }

    private formatNotification(
        notification: Notification,
        readAt: Date | null = null,
    ): NotificationResponse {
        return {
            id: notification.id,
            source: notification.source,
            externalId: notification.externalId,
            type: notification.type,
            title: notification.title,
            message: notification.message,
            course: notification.course?.name ?? null,
            targetState: notification.targetState,
            actorDeviceId: notification.actorDeviceId,
            metadata: notification.metadata,
            isRead: readAt !== null,
            readAt,
            createdAt: notification.createdAt,
        };
    }

    private async persistAndBroadcast(
        payload: Partial<Notification>,
    ): Promise<Notification> {
        const entity = this.notificationRepository.create(payload);
        const saved = await this.notificationRepository.save(entity);
        this.events$.next(saved);
        return saved;
    }

    async createSystemNotification(
        input: CreateSystemNotificationInput,
    ): Promise<Notification> {
        return this.persistAndBroadcast({
            source: NotificationSource.SYSTEM,
            externalId: null,
            type: input.type,
            title: input.title,
            message: input.message,
            targetUserId: input.targetUserId ?? null,
            courseId: input.courseId ?? null,
            targetState: input.targetState ?? null,
            actorDeviceId: input.actorDeviceId ?? null,
            metadata: input.metadata ?? null,
        });
    }

    async createAdminNotification(
        dto: CreateAdminNotificationDto,
    ): Promise<NotificationResponse> {
        let courseId: string | null = null;
        if (dto.course) {
            const course = await this.coursesService.findExistingOrThrow(dto.course);
            courseId = course.id;
        }

        if (dto.targetUserId) {
            const targetUser = await this.userRepository.findOne({
                where: { id: dto.targetUserId },
                select: { id: true },
            });
            if (!targetUser) {
                throw new BadRequestException('Target user does not exist');
            }
        }

        const saved = await this.persistAndBroadcast({
            source: NotificationSource.ADMIN,
            externalId: null,
            type: dto.type ?? NotificationType.ADMIN_NOTICE,
            title: dto.title,
            message: dto.message,
            targetUserId: dto.targetUserId ?? null,
            courseId,
            targetState: dto.targetState ?? null,
            actorDeviceId: null,
            metadata: dto.metadata ?? null,
        });

        const full = await this.notificationRepository.findOneOrFail({
            where: { id: saved.id },
            relations: { course: true },
        });
        return this.formatNotification(full, null);
    }

    async createExternalNotification(
        dto: CreateExternalNotificationDto,
    ): Promise<{ created: boolean; notification: NotificationResponse }> {
        if (dto.externalId) {
            const existing = await this.notificationRepository.findOne({
                where: { externalId: dto.externalId },
                relations: { course: true },
            });
            if (existing) {
                return {
                    created: false,
                    notification: this.formatNotification(existing, null),
                };
            }
        }

        let resolvedTargetUserId = dto.targetUserId ?? null;
        if (!resolvedTargetUserId && dto.targetUserNumber) {
            const targetUser = await this.userRepository.findOne({
                where: { number: dto.targetUserNumber },
                select: { id: true },
            });
            if (!targetUser) {
                throw new BadRequestException(
                    `Target user "${dto.targetUserNumber}" does not exist`,
                );
            }
            resolvedTargetUserId = targetUser.id;
        } else if (resolvedTargetUserId) {
            const targetUser = await this.userRepository.findOne({
                where: { id: resolvedTargetUserId },
                select: { id: true },
            });
            if (!targetUser) {
                throw new BadRequestException('Target user does not exist');
            }
        }

        let courseId: string | null = null;
        if (dto.course) {
            const course = await this.coursesService.findExistingOrThrow(dto.course);
            courseId = course.id;
        }

        const mergedMetadata: Record<string, unknown> | null =
            dto.actionUrl || dto.metadata
                ? {
                      ...dto.metadata,
                      ...(dto.actionUrl ? { actionUrl: dto.actionUrl } : undefined),
                  }
                : null;

        const saved = await this.persistAndBroadcast({
            source: NotificationSource.EXTERNAL,
            externalId: dto.externalId ?? null,
            type: dto.type ?? NotificationType.EXTERNAL_ALERT,
            title: dto.title,
            message: dto.message,
            targetUserId: resolvedTargetUserId,
            courseId,
            targetState: dto.targetState ?? null,
            actorDeviceId: null,
            metadata: mergedMetadata,
        });

        const full = await this.notificationRepository.findOneOrFail({
            where: { id: saved.id },
            relations: { course: true },
        });

        return {
            created: true,
            notification: this.formatNotification(full, null),
        };
    }

    async findForUser(userId: string, query: QueryNotificationsDto) {
        const user = await this.loadUserOrThrow(userId);
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const safePage = Math.max(Number(query.page) || 1, 1);
        const skip = (safePage - 1) * safeLimit;

        const listQb = this.createVisibleNotificationsQuery(user, query)
            .orderBy('notification.createdAt', 'DESC')
            .skip(skip)
            .take(safeLimit);

        const unreadQb = this.createVisibleNotificationsQuery(user, {
            unreadOnly: true,
        });

        const [{ entities, raw }, total, unreadCount] = await Promise.all([
            listQb.getRawAndEntities(),
            listQb.getCount(),
            unreadQb.getCount(),
        ]);

        const readAtByIndex = raw.map((row: Record<string, unknown>) =>
            row.read_at ? new Date(String(row.read_at)) : null,
        );

        return {
            data: entities.map((notification, index) =>
                this.formatNotification(notification, readAtByIndex[index] ?? null),
            ),
            unreadCount,
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
        };
    }

    async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
        const user = await this.loadUserOrThrow(userId);
        const unreadCount = await this.createVisibleNotificationsQuery(user, {
            unreadOnly: true,
        }).getCount();

        return { unreadCount };
    }

    async markAsRead(
        notificationId: string,
        userId: string,
    ): Promise<{ id: string; isRead: boolean }> {
        const user = await this.loadUserOrThrow(userId);
        const visibleNotification = await this.createVisibleNotificationsQuery(user)
            .andWhere('notification.id = :notificationId', { notificationId })
            .getOne();

        if (!visibleNotification) {
            throw new NotFoundException('Notification not found');
        }

        await this.readRepository
            .createQueryBuilder()
            .insert()
            .into(UserNotificationRead)
            .values({ userId, notificationId })
            .orIgnore()
            .execute();

        return { id: notificationId, isRead: true };
    }

    async markAllAsRead(userId: string): Promise<{ markedCount: number }> {
        const user = await this.loadUserOrThrow(userId);
        const unreadNotifications = await this.createVisibleNotificationsQuery(user, {
            unreadOnly: true,
        })
            .select('notification.id')
            .getMany();

        if (unreadNotifications.length === 0) {
            return { markedCount: 0 };
        }

        await this.readRepository
            .createQueryBuilder()
            .insert()
            .into(UserNotificationRead)
            .values(
                unreadNotifications.map((n) => ({
                    userId,
                    notificationId: n.id,
                })),
            )
            .orIgnore()
            .execute();

        return { markedCount: unreadNotifications.length };
    }

    streamForUser(userId: string): Observable<MessageEvent> {
        return from(this.loadUserOrThrow(userId)).pipe(
            switchMap((user) =>
                this.events$.asObservable().pipe(
                    filter((notification) =>
                        this.isNotificationVisibleToUser(notification, user),
                    ),
                    map(
                        (notification): MessageEvent => ({
                            id: notification.id,
                            type: notification.type,
                            data: this.formatNotification(notification, null),
                        }),
                    ),
                ),
            ),
        );
    }
}
