import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Param,
    Post,
    Query,
    Req,
    UploadedFile,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { ResourcesService } from './resources.service.js';
import {
    CreateResourceEntryDto,
    CreateResourceSetDto,
    QueryResourceSetsDto,
} from './dto/resources.dto.js';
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

@Controller('resources')
@UseGuards(JwtAuthGuard)
export class ResourcesController {
    constructor(private readonly resourcesService: ResourcesService) {}

    @Get('sessions')
    getSessions(@Req() req: AuthenticatedRequest) {
        return this.resourcesService.getSessions(req.user?.sub, req.user?.role);
    }

    @Get('sets')
    getSets(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryResourceSetsDto,
    ) {
        return this.resourcesService.getSets(query, req.user?.sub, req.user?.role);
    }

    @Get('sets/:setId')
    getSetDetail(
        @Req() req: AuthenticatedRequest,
        @Param('setId') setId: string,
    ) {
        return this.resourcesService.getSetDetail(
            setId,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Post('sets')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    upsertSet(@Body() dto: CreateResourceSetDto) {
        return this.resourcesService.upsertSet(dto);
    }

    @Post('sets/:setId/entries')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    addEntry(
        @Param('setId') setId: string,
        @Body() dto: CreateResourceEntryDto,
    ) {
        return this.resourcesService.addEntry(setId, dto);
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
    importResources(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.resourcesService.importResources(file.buffer, file.originalname);
    }
}
