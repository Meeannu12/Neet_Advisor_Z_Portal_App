import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './entities/notification.entity.js';
import { UserNotificationRead } from './entities/user-notification-read.entity.js';
import { User } from '../users/entities/user.entity.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { CoursesModule } from '../courses/courses.module.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ExternalApiKeyGuard } from './guards/external-api-key.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([Notification, UserNotificationRead, User]),
        CoursesModule,
    ],
    controllers: [NotificationsController],
    providers: [NotificationsService, RolesGuard, ExternalApiKeyGuard],
    exports: [NotificationsService],
})
export class NotificationsModule {}
