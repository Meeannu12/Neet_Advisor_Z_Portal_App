import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { VideosService } from './videos.service.js';
import { CreateVideoDto } from './dto/create-video.dto.js';
import { QueryVideosDto, QueryVideoSectionsDto } from './dto/query-videos.dto.js';
import { UploadUrlDto } from './dto/upload-url.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UserRole } from '../../common/constants/roles.constant.js';
import type { Request } from 'express';

interface AuthenticatedRequest extends Request {
    user: {
        sub: string;
        role: string;
        deviceId: string;
        tokenType: 'access';
    };
}

@Controller('videos')
export class VideosController {
    constructor(private readonly videosService: VideosService) { }

    /**
     * Admin: Request Cloudflare R2 Presigned PUT upload URL
     */
    @Post('upload-url')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    getUploadUrl(@Body() dto: UploadUrlDto) {
        return this.videosService.getUploadUrl(dto);
    }

    /**
     * Admin: Register newly uploaded video metadata
     */
    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    create(@Body() dto: CreateVideoDto) {
        return this.videosService.create(dto);
    }

    /**
     * Authenticated: Get paginated and filtered video catalog.
     * Automatically scopes by user's assigned course (UG/PG) from token.
     * Optional query filters: session, category, language, counsellingType.
     */
    @Get()
    @UseGuards(JwtAuthGuard)
    findAll(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryVideosDto,
    ) {
        return this.videosService.findAll(query, req.user?.sub, req.user?.role);
    }

    /**
     * Authenticated: Get available filter options (sessions, categories, languages, counsellingTypes, courses)
     */
    @Get('filters')
    @UseGuards(JwtAuthGuard)
    getFilters() {
        return this.videosService.getFilterOptions();
    }

    /**
     * Authenticated: Get videos grouped by "Latest" and active categories for sectioned/carousel views.
     */
    @Get('sections')
    @UseGuards(JwtAuthGuard)
    findSections(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryVideoSectionsDto,
    ) {
        return this.videosService.findSections(query, req.user?.sub, req.user?.role);
    }

    /**
     * Authenticated: Get paginated list of videos saved by the current user.
     */
    @Get('saved')
    @UseGuards(JwtAuthGuard)
    findSaved(
        @Req() req: AuthenticatedRequest,
        @Query() query: QueryVideosDto,
    ) {
        return this.videosService.findSavedVideos(query, req.user.sub, req.user?.role);
    }

    /**
     * Authenticated: Save/bookmark a video to the user's saved list
     */
    @Post(':id/save')
    @UseGuards(JwtAuthGuard)
    saveVideo(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.videosService.saveVideo(id, req.user.sub, req.user?.role);
    }

    /**
     * Authenticated: Remove a video from the user's saved list
     */
    @Delete(':id/save')
    @UseGuards(JwtAuthGuard)
    unsaveVideo(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.videosService.unsaveVideo(id, req.user.sub);
    }

    /**
     * Authenticated: Toggle saved/bookmarked status of a video
     */
    @Post(':id/toggle-save')
    @UseGuards(JwtAuthGuard)
    toggleSaveVideo(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.videosService.toggleSaveVideo(id, req.user.sub, req.user?.role);
    }

    /**
     * Authenticated: Get single video stream details
     */
    @Get(':id')
    @UseGuards(JwtAuthGuard)
    findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.videosService.findOne(id, req.user?.sub);
    }

    /**
     * Admin: Delete video and purge from Cloudflare R2
     */
    @Delete(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    remove(@Param('id') id: string) {
        return this.videosService.remove(id);
    }
}
