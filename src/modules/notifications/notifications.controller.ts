import {
    Body,
    Controller,
    Get,
    MessageEvent,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    Req,
    Sse,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { NotificationsService } from './notifications.service.js';
import {
    CreateAdminNotificationDto,
    CreateExternalNotificationDto,
    QueryNotificationsDto,
} from './dto/notification.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import { ExternalApiKeyGuard } from './guards/external-api-key.guard.js';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('notifications')
export class NotificationsController {
    constructor(private readonly notificationsService: NotificationsService) {}

    /**
     * External App Webhook: Ingests notifications from sister/external application via x-api-key
     */
    @Post('external')
    @UseGuards(ExternalApiKeyGuard)
    createExternal(@Body() dto: CreateExternalNotificationDto) {
        return this.notificationsService.createExternalNotification(dto);
    }

    /**
     * Admin: Create a manual or broadcast notification
     */
    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    createAdmin(@Body() dto: CreateAdminNotificationDto) {
        return this.notificationsService.createAdminNotification(dto);
    }

    /**
     * Authenticated: Fetch paginated notifications visible to the current user (strictly isolated)
     */
    @Get()
    @UseGuards(JwtAuthGuard)
    findForUser(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryNotificationsDto,
    ) {
        return this.notificationsService.findForUser(req.user.sub, query);
    }

    /**
     * Authenticated: Get unread notification count for bell badge
     */
    @Get('unread-count')
    @UseGuards(JwtAuthGuard)
    getUnreadCount(@Req() req: AuthenticatedRequest) {
        return this.notificationsService.getUnreadCount(req.user.sub);
    }

    /**
     * Authenticated: Live Server-Sent Events stream for real-time notification updates
     */
    @Sse('stream')
    @UseGuards(JwtAuthGuard)
    stream(@Req() req: AuthenticatedRequest): Observable<MessageEvent> {
        return this.notificationsService.streamForUser(req.user.sub);
    }

    /**
     * Authenticated: Mark all visible notifications as read
     */
    @Patch('read-all')
    @UseGuards(JwtAuthGuard)
    markAllAsRead(@Req() req: AuthenticatedRequest) {
        return this.notificationsService.markAllAsRead(req.user.sub);
    }

    /**
     * Authenticated: Mark a single visible notification as read
     */
    @Patch(':id/read')
    @UseGuards(JwtAuthGuard)
    markAsRead(
        @Req() req: AuthenticatedRequest,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.notificationsService.markAsRead(id, req.user.sub);
    }
}
