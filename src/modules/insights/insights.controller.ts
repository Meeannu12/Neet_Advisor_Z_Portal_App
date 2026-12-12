import {
    BadRequestException,
    Controller,
    Get,
    Param,
    Post,
    Query,
    Req,
    UploadedFile,
    UseFilters,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { InsightsService } from './insights.service.js';
import {
    InsightsReportValues,
    QueryInsightsDetailDto,
    QueryInsightsDto,
    QueryInsightsFiltersDto,
    type InsightsReportType,
} from './dto/query-insights.dto.js';
import type { InsightsImportType } from './utils/insights-import-parser.util.js';
import { InsightsExceptionFilter } from './filters/insights-exception.filter.js';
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

@Controller('insights')
@UseGuards(JwtAuthGuard)
@UseFilters(InsightsExceptionFilter)
export class InsightsController {
    constructor(private readonly insightsService: InsightsService) {}

    private extractRawQueryKeys(req: AuthenticatedRequest): string[] | undefined {
        if (!req.query || typeof req.query !== 'object') {
            return undefined;
        }
        return Object.keys(req.query);
    }

    @Get('allotments')
    getAllotments(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryInsightsDto,
    ) {
        return this.insightsService.getReport(
            'allotments',
            query,
            req.user?.sub,
            req.user?.role,
            this.extractRawQueryKeys(req),
        );
    }

    @Get('closing-ranks')
    getClosingRanks(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryInsightsDto,
    ) {
        return this.insightsService.getReport(
            'closing-ranks',
            query,
            req.user?.sub,
            req.user?.role,
            this.extractRawQueryKeys(req),
        );
    }

    @Get('seat-matrix')
    getSeatMatrix(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryInsightsDto,
    ) {
        return this.insightsService.getReport(
            'seat-matrix',
            query,
            req.user?.sub,
            req.user?.role,
            this.extractRawQueryKeys(req),
        );
    }

    @Get('fees-stipend-bond')
    getFeesStipendBond(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryInsightsDto,
    ) {
        return this.insightsService.getReport(
            'fees-stipend-bond',
            query,
            req.user?.sub,
            req.user?.role,
            this.extractRawQueryKeys(req),
        );
    }

    @Get('filters')
    getFilters(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryInsightsFiltersDto,
    ) {
        return this.insightsService.getFilters(query, req.user?.sub, req.user?.role);
    }

    @Post('import')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 10 * 1024 * 1024 },
            fileFilter: (_req, file, callback) => {
                const extension = file.originalname
                    .slice(file.originalname.lastIndexOf('.'))
                    .toLowerCase();
                if (!['.csv', '.xlsx'].includes(extension)) {
                    return callback(
                        new BadRequestException('Only CSV and XLSX files are allowed'),
                        false,
                    );
                }
                callback(null, true);
            },
        }),
    )
    importInsights(
        @UploadedFile() file: Express.Multer.File,
        @Query('type') type?: InsightsImportType,
    ) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        if (type && type !== 'allotments' && type !== 'seat-matrix') {
            throw new BadRequestException('type must be allotments or seat-matrix');
        }
        return this.insightsService.importInsights(file.buffer, file.originalname, type);
    }

    @Get(':report/:recordId')
    getRecordDetail(
        @Req() req: AuthenticatedRequest,
        @Param('report') report: string,
        @Param('recordId') recordId: string,
        @Query() query: QueryInsightsDetailDto,
    ) {
        if (!InsightsReportValues.includes(report as InsightsReportType)) {
            throw new BadRequestException(
                `Invalid report "${report}". Must be one of: ${InsightsReportValues.join(', ')}`,
            );
        }
        return this.insightsService.getRecordDetail(
            report as InsightsReportType,
            recordId,
            query,
            req.user?.sub,
        );
    }
}
