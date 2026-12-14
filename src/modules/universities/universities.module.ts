import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { University } from './entities/university.entity.js';
import { College } from '../colleges/entities/college.entity.js';
import { User } from '../users/entities/user.entity.js';
import { InstitutesModule } from '../institutes/institutes.module.js';
import { UniversitiesService } from './universities.service.js';
import { UniversitiesController } from './universities.controller.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([University, College, User]),
        InstitutesModule,
    ],
    controllers: [UniversitiesController],
    providers: [UniversitiesService, RolesGuard],
    exports: [UniversitiesService, TypeOrmModule],
})
export class UniversitiesModule {}
