import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Put,
    Query,
    Req,
    Res,
    UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ChoiceListsService } from './choice-lists.service.js';
import {
    AddChoiceListItemsDto,
    AdminAssignChoiceListDto,
    AutoGenerateChoiceListDto,
    CreateChoiceListDto,
    DuplicateChoiceListDto,
    QueryChoiceListDetailDto,
    QueryExportChoiceListDto,
    ReorderChoiceListDto,
    ReportChoiceItemErrorDto,
    SaveChoiceListDto,
    SaveFilterPresetDto,
    UpdateChoiceListItemDto,
} from './dto/choice-list.dto.js';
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

@Controller('choice-lists')
@UseGuards(JwtAuthGuard)
export class ChoiceListsController {
    constructor(private readonly choiceListsService: ChoiceListsService) {}

    @Get()
    findAll(@Req() req: AuthenticatedRequest) {
        return this.choiceListsService.findAllForUser(req.user.sub);
    }

    @Post()
    create(@Req() req: AuthenticatedRequest, @Body() dto: CreateChoiceListDto) {
        return this.choiceListsService.create(req.user.sub, req.user.role, dto);
    }

    @Post('auto-generate')
    autoGenerate(
        @Req() req: AuthenticatedRequest,
        @Body() dto: AutoGenerateChoiceListDto,
    ) {
        return this.choiceListsService.autoGenerate(req.user.sub, req.user.role, dto);
    }

    @Post('admin/assign')
    @UseGuards(RolesGuard)
    @Roles(UserRole.ADMIN)
    adminAssign(
        @Req() req: AuthenticatedRequest,
        @Body() dto: AdminAssignChoiceListDto,
    ) {
        return this.choiceListsService.adminAssign(req.user.sub, dto);
    }

    @Get(':id')
    findOne(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Query() query?: QueryChoiceListDetailDto,
    ) {
        return this.choiceListsService.findOne(id, req.user.sub, req.user.role, query);
    }

    @Patch(':id')
    update(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: SaveChoiceListDto,
    ) {
        return this.choiceListsService.save(id, req.user.sub, req.user.role, dto);
    }

    @Put(':id/save')
    save(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: SaveChoiceListDto,
    ) {
        return this.choiceListsService.save(id, req.user.sub, req.user.role, dto);
    }

    @Get(':id/filter-options')
    getFilterOptions(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.choiceListsService.getFilterOptions(id, req.user.sub, req.user.role);
    }

    @Get(':id/filter-preset')
    getFilterPreset(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
        return this.choiceListsService.getFilterPreset(id, req.user.sub, req.user.role);
    }

    @Put(':id/filter-preset')
    saveFilterPreset(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: SaveFilterPresetDto,
    ) {
        return this.choiceListsService.saveFilterPreset(
            id,
            req.user.sub,
            req.user.role,
            dto,
        );
    }

    @Post(':id/items')
    addItems(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: AddChoiceListItemsDto,
    ) {
        return this.choiceListsService.addItems(id, req.user.sub, req.user.role, dto);
    }

    @Patch(':id/items/:itemId')
    updateItem(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Param('itemId') itemId: string,
        @Body() dto: UpdateChoiceListItemDto,
    ) {
        return this.choiceListsService.updateItem(
            id,
            itemId,
            req.user.sub,
            req.user.role,
            dto,
        );
    }

    @Post(':id/items/:itemId/report-error')
    reportItemError(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Param('itemId') itemId: string,
        @Body() dto: ReportChoiceItemErrorDto,
    ) {
        return this.choiceListsService.reportItemError(
            id,
            itemId,
            req.user.sub,
            req.user.role,
            dto,
        );
    }

    @Patch(':id/reorder')
    reorder(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: ReorderChoiceListDto,
    ) {
        return this.choiceListsService.reorder(id, req.user.sub, req.user.role, dto);
    }

    @Delete(':id/items/:itemId')
    removeItem(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Param('itemId') itemId: string,
    ) {
        return this.choiceListsService.removeItem(id, itemId, req.user.sub, req.user.role);
    }

    @Post(':id/duplicate')
    duplicate(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Body() dto: DuplicateChoiceListDto,
    ) {
        return this.choiceListsService.duplicate(id, req.user.sub, req.user.role, dto);
    }

    @Get(':id/export')
    async exportChoiceList(
        @Req() req: AuthenticatedRequest,
        @Param('id') id: string,
        @Query() query: QueryExportChoiceListDto,
        @Res() res: Response,
    ) {
        const format = query?.format ?? 'xlsx';
        const { fileName, contentType, buffer } =
            await this.choiceListsService.exportChoiceList(
                id,
                req.user.sub,
                req.user.role,
                format,
            );

        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(buffer);
    }
}
