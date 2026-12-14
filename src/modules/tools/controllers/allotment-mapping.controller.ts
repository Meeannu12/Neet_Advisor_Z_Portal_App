import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Req,
    Body,
    UploadedFile,
    UseFilters,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { AllotmentMappingService } from '../services/allotment-mapping.service.js';
import { ToolSavedFiltersService } from '../services/tool-saved-filters.service.js';
import { ToolSavedFilterType } from '../entities/tool-saved-filter.entity.js';
import {
    CreateToolSavedFilterDto,
    QueryAllotmentMappingDto,
    QueryAllotmentMappingOptionsDto,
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

@Controller('allotment-mapping')
@UseGuards(JwtAuthGuard)
@UseFilters(ToolsExceptionFilter)
export class AllotmentMappingController {
    constructor(
        private readonly allotmentMappingService: AllotmentMappingService,
        private readonly savedFiltersService: ToolSavedFiltersService,
    ) {}

    @Get('options')
    getOptions(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryAllotmentMappingOptionsDto,
    ) {
        return this.allotmentMappingService.getOptions(
            query,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get('saved-filters')
    listSavedFilters(@Req() req: AuthenticatedRequest) {
        return this.savedFiltersService.list(
            req.user.sub,
            ToolSavedFilterType.ALLOTMENT_MAPPING,
        );
    }

    @Post('saved-filters')
    createSavedFilter(
        @Req() req: AuthenticatedRequest,
        @Body() dto: CreateToolSavedFilterDto,
    ) {
        return this.savedFiltersService.create(
            req.user.sub,
            ToolSavedFilterType.ALLOTMENT_MAPPING,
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
            ToolSavedFilterType.ALLOTMENT_MAPPING,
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
    importAllotments(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.allotmentMappingService.importAllotments(
            file.buffer,
            file.originalname,
        );
    }

    @Get()
    getMappings(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryAllotmentMappingDto,
    ) {
        return this.allotmentMappingService.getMappings(
            query,
            req.user?.sub,
            req.user?.role,
        );
    }
}
