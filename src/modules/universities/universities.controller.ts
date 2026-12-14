import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { UniversitiesService } from './universities.service.js';
import {
    CreateUniversityDto,
    QueryUniversitiesDto,
    QueryUniversityInstitutesDto,
} from './dto/query-universities.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UserRole } from '../../common/constants/roles.constant.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('universities')
@UseGuards(JwtAuthGuard)
export class UniversitiesController {
    constructor(private readonly universitiesService: UniversitiesService) {}

    @Post()
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    createOrUpdate(@Body() dto: CreateUniversityDto) {
        return this.universitiesService.upsertUniversity(dto);
    }

    @Get()
    findAll(@Req() req: AuthenticatedRequest, @Query() query: QueryUniversitiesDto) {
        return this.universitiesService.findAll(query, req.user?.sub, req.user?.role);
    }

    @Get('filters')
    getFilters() {
        return this.universitiesService.getFilters();
    }

    @Get(':universityId')
    findOne(
        @Req() req: AuthenticatedRequest,
        @Param('universityId', ParseUUIDPipe) universityId: string,
    ) {
        return this.universitiesService.findOne(
            universityId,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':universityId/institutes')
    findInstitutes(
        @Req() req: AuthenticatedRequest,
        @Param('universityId', ParseUUIDPipe) universityId: string,
        @Query() query: QueryUniversityInstitutesDto,
    ) {
        return this.universitiesService.findUniversityInstitutes(
            universityId,
            query,
            req.user?.sub,
            req.user?.role,
        );
    }
}
