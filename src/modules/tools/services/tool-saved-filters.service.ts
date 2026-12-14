import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
    ToolSavedFilter,
    type ToolSavedFilterType,
} from '../entities/tool-saved-filter.entity.js';
import type { CreateToolSavedFilterDto } from '../dto/tools.dto.js';

@Injectable()
export class ToolSavedFiltersService {
    constructor(
        @InjectRepository(ToolSavedFilter)
        private readonly savedFilterRepository: Repository<ToolSavedFilter>,
    ) {}

    private serialize(row: ToolSavedFilter) {
        return {
            id: row.id,
            name: row.name,
            filters: row.filters ?? {},
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }

    async list(userId: string, toolType: ToolSavedFilterType) {
        const rows = await this.savedFilterRepository.find({
            where: { userId, toolType },
            order: { createdAt: 'DESC' },
        });

        return {
            data: {
                savedFilters: rows.map((row) => this.serialize(row)),
            },
        };
    }

    async create(
        userId: string,
        toolType: ToolSavedFilterType,
        dto: CreateToolSavedFilterDto,
    ) {
        const entity = this.savedFilterRepository.create({
            userId,
            toolType,
            name: dto.name.trim(),
            filters: dto.filters ?? {},
        });
        const saved = await this.savedFilterRepository.save(entity);
        return {
            data: this.serialize(saved),
        };
    }

    async remove(userId: string, toolType: ToolSavedFilterType, filterId: string) {
        const found = await this.savedFilterRepository.findOne({
            where: { id: filterId, userId, toolType },
        });
        if (!found) {
            throw new NotFoundException('Saved filter not found');
        }
        await this.savedFilterRepository.delete({ id: found.id });
        return {
            data: { deleted: true },
        };
    }
}
