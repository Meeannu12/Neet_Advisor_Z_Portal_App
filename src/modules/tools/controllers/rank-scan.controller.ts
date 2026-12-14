import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Req,
    UseFilters,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { RankScanService } from '../services/rank-scan.service.js';
import { ToolSavedFiltersService } from '../services/tool-saved-filters.service.js';
import { ToolSavedFilterType } from '../entities/tool-saved-filter.entity.js';
import {
    CreateToolSavedFilterDto,
    QueryRankScanDto,
    QueryRankScanOptionsDto,
} from '../dto/tools.dto.js';
import { ToolsExceptionFilter } from '../filters/tools-exception.filter.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('rank-scan')
@UseGuards(JwtAuthGuard)
@UseFilters(ToolsExceptionFilter)
export class RankScanController {
    constructor(
        private readonly rankScanService: RankScanService,
        private readonly savedFiltersService: ToolSavedFiltersService,
    ) {}

    @Get('options')
    getOptions(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryRankScanOptionsDto,
    ) {
        return this.rankScanService.getOptions(query, req.user?.sub, req.user?.role);
    }

    @Get('saved-filters')
    listSavedFilters(@Req() req: AuthenticatedRequest) {
        return this.savedFiltersService.list(
            req.user.sub,
            ToolSavedFilterType.RANK_SCAN,
        );
    }

    @Post('saved-filters')
    createSavedFilter(
        @Req() req: AuthenticatedRequest,
        @Body() dto: CreateToolSavedFilterDto,
    ) {
        return this.savedFiltersService.create(
            req.user.sub,
            ToolSavedFilterType.RANK_SCAN,
            dto,
        );
    }

    @Delete('saved-filters/:filterId')
    deleteSavedFilter(
        @Req() req: AuthenticatedRequest,
        @Param('filterId', ParseUUIDPipe) filterId: string,
    ) {
        return this.savedFiltersService.remove(
            req.user.sub,
            ToolSavedFilterType.RANK_SCAN,
            filterId,
        );
    }

    @Get()
    getRecords(@Req() req: AuthenticatedRequest, @Query() query: QueryRankScanDto) {
        return this.rankScanService.getRecords(query, req.user?.sub, req.user?.role);
    }
}
