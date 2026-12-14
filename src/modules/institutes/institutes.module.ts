import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { College } from '../colleges/entities/college.entity.js';
import { CollegeSeat } from '../colleges/entities/college-seat.entity.js';
import { ClosingRank } from '../colleges/entities/closing-rank.entity.js';
import { University } from '../universities/entities/university.entity.js';
import { User } from '../users/entities/user.entity.js';
import { InstitutesService } from './institutes.service.js';
import { InstitutesController } from './institutes.controller.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([College, CollegeSeat, ClosingRank, University, User]),
    ],
    controllers: [InstitutesController],
    providers: [InstitutesService],
    exports: [InstitutesService],
})
export class InstitutesModule {}
