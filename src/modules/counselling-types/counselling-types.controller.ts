import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Put,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CounsellingTypesService } from './counselling-types.service.js';
import { CreateCounsellingTypeDto } from './dto/create-counselling-type.dto.js';
import { UpsertCounsellingPreferenceDto } from './dto/counselling-preference.dto.js';
import { QueryChoiceOptionsDto } from './dto/query-choice-options.dto.js';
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

@Controller('counselling-types')
@UseGuards(JwtAuthGuard)
export class CounsellingTypesController {
    constructor(private readonly counsellingTypesService: CounsellingTypesService) {}

    @Get()
    findAll() {
        return this.counsellingTypesService.findAllWithMetadata();
    }

    @Post()
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    create(@Body() dto: CreateCounsellingTypeDto) {
        return this.counsellingTypesService.create(dto.name);
    }

    @Get(':counsellingTypeId/preferences')
    getPreferences(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingTypeId') counsellingTypeId: string,
    ) {
        return this.counsellingTypesService.getPreferences(
            req.user.sub,
            req.user.role,
            counsellingTypeId,
        );
    }

    @Put(':counsellingTypeId/preferences')
    upsertPreferences(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingTypeId') counsellingTypeId: string,
        @Body() dto: UpsertCounsellingPreferenceDto,
    ) {
        return this.counsellingTypesService.upsertPreferences(
            req.user.sub,
            req.user.role,
            counsellingTypeId,
            dto,
        );
    }

    @Get(':counsellingTypeId/choice-options')
    getChoiceOptions(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingTypeId') counsellingTypeId: string,
        @Query() query: QueryChoiceOptionsDto,
    ) {
        return this.counsellingTypesService.getChoiceOptions(
            counsellingTypeId,
            req.user.sub,
            req.user.role,
            query,
        );
    }
}
