import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { CounsellingEvent } from './entities/counselling-event.entity.js';
import { CounsellingAnnouncement } from './entities/counselling-announcement.entity.js';
import { UserCounsellingNotificationPreference } from './entities/user-counselling-notification-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Video } from '../videos/entities/video.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CounsellingsService } from './counsellings.service.js';
import { CounsellingsController } from './counsellings.controller.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            CounsellingType,
            CounsellingEvent,
            CounsellingAnnouncement,
            UserCounsellingNotificationPreference,
            CollegeSeat,
            Video,
            User,
        ]),
    ],
    controllers: [CounsellingsController],
    providers: [CounsellingsService, RolesGuard],
    exports: [CounsellingsService, TypeOrmModule],
})
export class CounsellingsModule {}
