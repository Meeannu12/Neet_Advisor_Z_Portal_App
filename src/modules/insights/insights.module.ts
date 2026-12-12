import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeatAllotment } from './entities/seat-allotment.entity.js';
import { SeatMatrix } from './entities/seat-matrix.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';
import { ChoiceListItem } from '../choice-lists/entities/choice-list-item.entity.js';
import { InsightsService } from './insights.service.js';
import { InsightsController } from './insights.controller.js';
import { CollegesModule } from '../colleges/colleges.module.js';
import { CounsellingTypesModule } from '../counselling-types/counselling-types.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            SeatAllotment,
            SeatMatrix,
            ClosingRank,
            CollegeSeat,
            Session,
            User,
            ChoiceListItem,
        ]),
        CollegesModule,
        CounsellingTypesModule,
        SessionsModule,
    ],
    controllers: [InsightsController],
    providers: [InsightsService, RolesGuard],
    exports: [InsightsService],
})
export class InsightsModule {}

