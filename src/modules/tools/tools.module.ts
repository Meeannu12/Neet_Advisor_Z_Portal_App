import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CandidateAllotment } from './entities/candidate-allotment.entity.js';
import { SeatIncrease } from './entities/seat-increase.entity.js';
import { MeritListEntry } from './entities/merit-list-entry.entity.js';
import { ToolSavedFilter } from './entities/tool-saved-filter.entity.js';
import { CounsellingType } from '../counselling-types/entities/counselling-type.entity.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CounsellingTypesModule } from '../counselling-types/counselling-types.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { CoursesModule } from '../courses/courses.module.js';
import { ToolSavedFiltersService } from './services/tool-saved-filters.service.js';
import { AllotmentMappingService } from './services/allotment-mapping.service.js';
import { RankScanService } from './services/rank-scan.service.js';
import { SeatIncreasesService } from './services/seat-increases.service.js';
import { MeritListsService } from './services/merit-lists.service.js';
import { AllotmentMappingController } from './controllers/allotment-mapping.controller.js';
import { RankScanController } from './controllers/rank-scan.controller.js';
import { SeatIncreasesController } from './controllers/seat-increases.controller.js';
import { MeritListsController } from './controllers/merit-lists.controller.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            CandidateAllotment,
            SeatIncrease,
            MeritListEntry,
            ToolSavedFilter,
            CounsellingType,
            College,
            User,
        ]),
        CounsellingTypesModule,
        SessionsModule,
        CoursesModule,
    ],
    controllers: [
        AllotmentMappingController,
        RankScanController,
        SeatIncreasesController,
        MeritListsController,
    ],
    providers: [
        ToolSavedFiltersService,
        AllotmentMappingService,
        RankScanService,
        SeatIncreasesService,
        MeritListsService,
        RolesGuard,
    ],
    exports: [
        ToolSavedFiltersService,
        AllotmentMappingService,
        RankScanService,
        SeatIncreasesService,
        MeritListsService,
        TypeOrmModule,
    ],
})
export class ToolsModule {}
