import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResourceSet } from './entities/resource-set.entity.js';
import { ResourceEntry } from './entities/resource-entry.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CoursesModule } from '../courses/courses.module.js';
import { ResourcesService } from './resources.service.js';
import { ResourcesController } from './resources.controller.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([ResourceSet, ResourceEntry, User]),
        CoursesModule,
    ],
    controllers: [ResourcesController],
    providers: [ResourcesService, RolesGuard],
    exports: [ResourcesService, TypeOrmModule],
})
export class ResourcesModule {}
