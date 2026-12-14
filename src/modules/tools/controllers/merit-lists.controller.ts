import {
    BadRequestException,
    Controller,
    Get,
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
import { MeritListsService } from '../services/merit-lists.service.js';
import { QueryMeritListDto, QueryMeritListOptionsDto } from '../dto/tools.dto.js';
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

@Controller('merit-lists')
@UseGuards(JwtAuthGuard)
@UseFilters(ToolsExceptionFilter)
export class MeritListsController {
    constructor(private readonly meritListsService: MeritListsService) {}

    @Get('options')
    getOptions(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryMeritListOptionsDto,
    ) {
        return this.meritListsService.getOptions(query, req.user?.sub, req.user?.role);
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
    importMeritList(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.meritListsService.importMeritList(file.buffer, file.originalname);
    }

    @Get()
    getRecords(@Req() req: AuthenticatedRequest, @Query() query: QueryMeritListDto) {
        return this.meritListsService.getRecords(query, req.user?.sub, req.user?.role);
    }
}
