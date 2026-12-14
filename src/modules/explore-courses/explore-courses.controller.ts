import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ExploreCoursesService } from './explore-courses.service.js';
import { QueryExploreCoursesDto } from './dto/query-explore-courses.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('explore/courses')
@UseGuards(JwtAuthGuard)
export class ExploreCoursesController {
    constructor(private readonly exploreCoursesService: ExploreCoursesService) {}

    @Get()
    findAll(@Req() req: AuthenticatedRequest, @Query() query: QueryExploreCoursesDto) {
        return this.exploreCoursesService.findAll(query, req.user?.sub, req.user?.role);
    }

    @Get('filters')
    getFilters() {
        return this.exploreCoursesService.getFilters();
    }
}
