import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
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
import { SeatIncreasesService } from '../services/seat-increases.service.js';
import { ToolSavedFiltersService } from '../services/tool-saved-filters.service.js';
import { ToolSavedFilterType } from '../entities/tool-saved-filter.entity.js';
import {
    CreateToolSavedFilterDto,
    QuerySeatIncreasesDto,
    QuerySeatIncreasesOptionsDto,
} from '../dto/tools.dto.js';
import { ToolsExceptionFilter } from '../filters/tools-exception.filter.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { UserRole } from '../../../common/constants/roles.constant.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('seat-increases')
@UseGuards(JwtAuthGuard)
@UseFilters(ToolsExceptionFilter)
export class SeatIncreasesController {
    constructor(
        private readonly seatIncreasesService: SeatIncreasesService,
        private readonly savedFiltersService: ToolSavedFiltersService,
    ) {}

    @Get('options')
    getOptions(
        @Req() req: AuthenticatedRequest,
        @Query() query: QuerySeatIncreasesOptionsDto,
    ) {
        return this.seatIncreasesService.getOptions(query, req.user?.sub, req.user?.role);
    }

    @Get('saved-filters')
    listSavedFilters(@Req() req: AuthenticatedRequest) {
        return this.savedFiltersService.list(
            req.user.sub,
            ToolSavedFilterType.SEAT_INCREASES,
        );
    }

    @Post('saved-filters')
    createSavedFilter(
        @Req() req: AuthenticatedRequest,
        @Body() dto: CreateToolSavedFilterDto,
    ) {
        return this.savedFiltersService.create(
            req.user.sub,
            ToolSavedFilterType.SEAT_INCREASES,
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
            ToolSavedFilterType.SEAT_INCREASES,
            filterId,
        );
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
    importSeatIncreases(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.seatIncreasesService.importSeatIncreases(
            file.buffer,
            file.originalname,
        );
    }

    @Get()
    getRecords(
        @Req() req: AuthenticatedRequest,
        @Query() query: QuerySeatIncreasesDto,
    ) {
        return this.seatIncreasesService.getRecords(query, req.user?.sub, req.user?.role);
    }
}
