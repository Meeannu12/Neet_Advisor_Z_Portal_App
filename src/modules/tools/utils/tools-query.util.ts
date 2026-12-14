import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { CounsellingType } from '../../counselling-types/entities/counselling-type.entity.js';
import { Session } from '../../sessions/entities/session.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { UserRole } from '../../../common/constants/roles.constant.js';
import { toCanonicalSessionYear } from '../../colleges/utils/counselling-normalizer.util.js';
import { toStableId, type OptionDto } from '../../../common/utils/explore-query.util.js';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function resolveUserScopedCourseId(
    userRepository: Repository<User>,
    userId?: string,
    userRole?: string,
): Promise<string | undefined> {
    if (!userId || userRole === UserRole.ADMIN) {
        return undefined;
    }
    const user = await userRepository.findOne({
        where: { id: userId },
        select: ['id', 'courseId'],
    });
    return user?.courseId ?? undefined;
}

export async function findCounsellingTypeByIdOrSlug(
    counsellingTypeRepository: Repository<CounsellingType>,
    idOrSlug: string,
): Promise<CounsellingType> {
    const trimmed = idOrSlug.trim();
    const where = UUID_REGEX.test(trimmed)
        ? { id: trimmed, isActive: true }
        : { slug: trimmed.toLowerCase(), isActive: true };

    const ct = await counsellingTypeRepository.findOne({ where });
    if (!ct) {
        throw new NotFoundException({
            error: {
                code: 'COUNSELLING_NOT_FOUND',
                message: 'Counselling not found',
                details: { counsellingTypeId: idOrSlug },
            },
        });
    }
    return ct;
}

export function extractSessionYear(session?: Session | null): number {
    if (!session?.name) return 0;
    const yr = Number(toCanonicalSessionYear(session.name));
    return Number.isFinite(yr) ? yr : 0;
}

export function compareRoundStrings(a: string, b: string): number {
    const numA = Number(a);
    const numB = Number(b);
    if (Number.isFinite(numA) && Number.isFinite(numB)) {
        return numA - numB;
    }
    return a.localeCompare(b);
}

export function normalizeRoundValue(raw: string): string {
    const trimmed = raw.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'ROUND_1') return '1';
    if (upper === 'ROUND_2') return '2';
    if (upper === 'ROUND_3') return '3';
    if (upper === 'ROUND_4') return '4';
    if (upper === 'ROUND_5') return '5';
    return trimmed;
}

export function matchesOptionFilter(
    id: string | null | undefined,
    name: string | null | undefined,
    filterValues?: string[],
): boolean {
    if (!filterValues || filterValues.length === 0) {
        return true;
    }
    const normalized = filterValues.map((v) => v.trim().toLowerCase());
    if (id && normalized.includes(id.trim().toLowerCase())) {
        return true;
    }
    if (name && normalized.includes(name.trim().toLowerCase())) {
        return true;
    }
    return false;
}

export function addOption(
    map: Map<string, OptionDto>,
    prefix: string,
    explicitId?: string | null,
    name?: string | null,
): void {
    const label = name?.trim();
    if (!label) return;
    const id = explicitId?.trim() || toStableId(prefix, label);
    map.set(id, { id, name: label });
}

export function sortOptionsAlpha(map: Map<string, OptionDto>): OptionDto[] {
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function parseOptionalBooleanCell(raw?: string): boolean | null {
    const trimmed = raw?.trim().toLowerCase();
    if (!trimmed) return null;
    if (trimmed === 'true' || trimmed === 'yes' || trimmed === '1' || trimmed === 'admitted') {
        return true;
    }
    if (
        trimmed === 'false' ||
        trimmed === 'no' ||
        trimmed === '0' ||
        trimmed === 'not admitted'
    ) {
        return false;
    }
    return null;
}
