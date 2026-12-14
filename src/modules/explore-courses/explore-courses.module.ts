import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MedicalCourse } from './entities/medical-course.entity.js';
import { User } from '../users/entities/user.entity.js';
import { ExploreCoursesService } from './explore-courses.service.js';
import { ExploreCoursesController } from './explore-courses.controller.js';

@Module({
    imports: [TypeOrmModule.forFeature([MedicalCourse, User])],
    controllers: [ExploreCoursesController],
    providers: [ExploreCoursesService],
    exports: [ExploreCoursesService, TypeOrmModule],
})
export class ExploreCoursesModule {}
