import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CounsellingsService } from './counsellings.service.js';
import {
    CreateCounsellingAnnouncementDto,
    CreateCounsellingEventDto,
    QueryCounsellingAnnouncementsDto,
    QueryCounsellingEventsDto,
    QueryCounsellingsDto,
    UpdateCounsellingNotificationPreferencesDto,
} from './dto/counsellings.dto.js';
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

@Controller('counsellings')
@UseGuards(JwtAuthGuard)
export class CounsellingsController {
    constructor(private readonly counsellingsService: CounsellingsService) {}

    @Get()
    findAll(@Query() query: QueryCounsellingsDto) {
        return this.counsellingsService.findAll(query);
    }

    @Get('filters')
    getFilters() {
        return this.counsellingsService.getFilters();
    }

    @Get(':counsellingId')
    findOne(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingId') counsellingId: string,
    ) {
        return this.counsellingsService.findOne(
            counsellingId,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':counsellingId/quotas')
    findQuotas(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingId') counsellingId: string,
    ) {
        return this.counsellingsService.findQuotas(
            counsellingId,
            req.user?.sub,
            req.user?.role,
        );
    }

    @Get(':counsellingId/timeline')
    findTimeline(@Param('counsellingId') counsellingId: string) {
        return this.counsellingsService.findTimeline(counsellingId);
    }

    @Get(':counsellingId/announcements')
    findAnnouncements(
        @Param('counsellingId') counsellingId: string,
        @Query() query: QueryCounsellingAnnouncementsDto,
    ) {
        return this.counsellingsService.findAnnouncements(counsellingId, query);
    }

    @Post(':counsellingId/announcements')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    createAnnouncement(
        @Param('counsellingId') counsellingId: string,
        @Body() dto: CreateCounsellingAnnouncementDto,
    ) {
        return this.counsellingsService.createAnnouncement(counsellingId, dto);
    }

    @Get(':counsellingId/events')
    findEvents(
        @Param('counsellingId') counsellingId: string,
        @Query() query: QueryCounsellingEventsDto,
    ) {
        return this.counsellingsService.findEvents(counsellingId, query);
    }

    @Post(':counsellingId/events')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    createEvent(
        @Param('counsellingId') counsellingId: string,
        @Body() dto: CreateCounsellingEventDto,
    ) {
        return this.counsellingsService.createEvent(counsellingId, dto);
    }

    @Get(':counsellingId/notification-preferences')
    getNotificationPreferences(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingId') counsellingId: string,
    ) {
        return this.counsellingsService.getNotificationPreferences(
            counsellingId,
            req.user.sub,
        );
    }

    @Patch(':counsellingId/notification-preferences')
    updateNotificationPreferences(
        @Req() req: AuthenticatedRequest,
        @Param('counsellingId') counsellingId: string,
        @Body() dto: UpdateCounsellingNotificationPreferencesDto,
    ) {
        return this.counsellingsService.updateNotificationPreferences(
            counsellingId,
            req.user.sub,
            dto,
        );
    }
}
