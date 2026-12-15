import 'dotenv/config';
import { DataSource } from 'typeorm';

import { Course } from './modules/courses/entities/course.entity.js';
import { Language } from './modules/languages/entities/language.entity.js';
import { Session } from './modules/sessions/entities/session.entity.js';
import { Category } from './modules/categories/entities/category.entity.js';
import { CounsellingType } from './modules/counselling-types/entities/counselling-type.entity.js';
import { UserCounsellingPreference } from './modules/counselling-types/entities/user-counselling-preference.entity.js';
import { ContactRequest } from './modules/contact-requests/entities/contact-request.entity.js';
import { User } from './modules/users/entities/user.entity.js';
import { UserDevice } from './modules/user-devices/entities/user-device.entity.js';
import { Video } from './modules/videos/entities/video.entity.js';
import { SavedVideo } from './modules/videos/entities/saved-video.entity.js';
import { College } from './modules/colleges/entities/college.entity.js';
import { CollegeSeat } from './modules/colleges/entities/college-seat.entity.js';
import { ClosingRank } from './modules/colleges/entities/closing-rank.entity.js';
import { University } from './modules/universities/entities/university.entity.js';
import { MedicalCourse } from './modules/explore-courses/entities/medical-course.entity.js';
import { CounsellingEvent } from './modules/counsellings/entities/counselling-event.entity.js';
import { CounsellingAnnouncement } from './modules/counsellings/entities/counselling-announcement.entity.js';
import { UserCounsellingNotificationPreference } from './modules/counsellings/entities/user-counselling-notification-preference.entity.js';
import { CandidateAllotment } from './modules/tools/entities/candidate-allotment.entity.js';
import { SeatIncrease } from './modules/tools/entities/seat-increase.entity.js';
import { MeritListEntry } from './modules/tools/entities/merit-list-entry.entity.js';
import { ToolSavedFilter } from './modules/tools/entities/tool-saved-filter.entity.js';
import { ResourceSet } from './modules/resources/entities/resource-set.entity.js';
import { ResourceEntry } from './modules/resources/entities/resource-entry.entity.js';
import { SeatAllotment } from './modules/insights/entities/seat-allotment.entity.js';
import { SeatMatrix } from './modules/insights/entities/seat-matrix.entity.js';
import { ChoiceList } from './modules/choice-lists/entities/choice-list.entity.js';
import { ChoiceListItem } from './modules/choice-lists/entities/choice-list-item.entity.js';
import { ChoiceItemErrorReport } from './modules/choice-lists/entities/choice-item-error-report.entity.js';
import { ChoiceListFilterPreset } from './modules/choice-lists/entities/choice-list-filter-preset.entity.js';
import { Notification } from './modules/notifications/entities/notification.entity.js';
import { UserNotificationRead } from './modules/notifications/entities/user-notification-read.entity.js';

export default new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,

    entities: [
        Course,
        Language,
        Session,
        Category,
        CounsellingType,
        UserCounsellingPreference,
        ContactRequest,
        User,
        UserDevice,
        Video,
        SavedVideo,
        College,
        CollegeSeat,
        ClosingRank,
        University,
        MedicalCourse,
        CounsellingEvent,
        CounsellingAnnouncement,
        UserCounsellingNotificationPreference,
        CandidateAllotment,
        SeatIncrease,
        MeritListEntry,
        ToolSavedFilter,
        ResourceSet,
        ResourceEntry,
        SeatAllotment,
        SeatMatrix,
        ChoiceList,
        ChoiceListItem,
        ChoiceItemErrorReport,
        ChoiceListFilterPreset,
        Notification,
        UserNotificationRead,
    ],

    migrations: ['src/database/migrations/*.ts'],

    synchronize: false,
});
