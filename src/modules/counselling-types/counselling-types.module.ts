import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CounsellingType } from './entities/counselling-type.entity.js';
import { UserCounsellingPreference } from './entities/user-counselling-preference.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { Session } from '../sessions/entities/session.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CounsellingTypesService } from './counselling-types.service.js';
import { CounsellingTypesController } from './counselling-types.controller.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            CounsellingType,
            UserCounsellingPreference,
            CollegeSeat,
            ClosingRank,
            Session,
            User,
        ]),
    ],
    controllers: [CounsellingTypesController],
    providers: [CounsellingTypesService, RolesGuard],
    exports: [CounsellingTypesService, TypeOrmModule],
})
export class CounsellingTypesModule {}
