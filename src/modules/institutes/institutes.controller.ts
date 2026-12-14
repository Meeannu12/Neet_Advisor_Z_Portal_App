import { Controller, Get, Param, ParseUUIDPipe, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { InstitutesService } from './institutes.service.js';
import {
    QueryInstituteClosingRanksDto,
    QueryInstituteFeeDetailsDto,
    QueryInstitutesDto,
} from './dto/query-institutes.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('institutes')
@UseGuards(JwtAuthGuard)
export class InstitutesController {
    constructor(private readonly institutesService: InstitutesService) {}

    @Get()
    findAll(@Req() req: AuthenticatedRequest, @Query() query: QueryInstitutesDto) {
        return this.institutesService.findInstitutes(query, req.user?.sub, req.user?.role);
    }

    @Get('filters')
    getFilters(@Req() req: AuthenticatedRequest) {
        return this.institutesService.getFilters(req.user?.sub, req.user?.role);
    }

    @Get(':instituteId')
    findOne(
        @Req() req: AuthenticatedRequest,
        @Param('instituteId', ParseUUIDPipe) instituteId: string,
    ) {
        return this.institutesService.findInstituteProfile(
            instituteId,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':instituteId/closing-ranks')
    findClosingRanks(
        @Req() req: AuthenticatedRequest,
        @Param('instituteId', ParseUUIDPipe) instituteId: string,
        @Query() query: QueryInstituteClosingRanksDto,
    ) {
        return this.institutesService.findInstituteClosingRanks(
            instituteId,
            query,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':instituteId/fee-details')
    findFeeDetails(
        @Req() req: AuthenticatedRequest,
        @Param('instituteId', ParseUUIDPipe) instituteId: string,
        @Query() query: QueryInstituteFeeDetailsDto,
    ) {
        return this.institutesService.findInstituteFeeDetails(
            instituteId,
            query,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':instituteId/fee-details/:feeRecordId')
    findFeeRecordDetail(
        @Req() req: AuthenticatedRequest,
        @Param('instituteId', ParseUUIDPipe) instituteId: string,
        @Param('feeRecordId', ParseUUIDPipe) feeRecordId: string,
    ) {
        return this.institutesService.findInstituteFeeRecordDetail(
            instituteId,
            feeRecordId,
            req.user?.sub,
            req.user?.role,
        );
    }
}
