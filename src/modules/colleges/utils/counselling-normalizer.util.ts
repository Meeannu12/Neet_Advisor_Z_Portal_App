import type { Repository } from 'typeorm';
import { InstituteType } from '../constants/counselling.constants.js';
import type { Session } from '../../sessions/entities/session.entity.js';

const INSTITUTE_TYPE_ALIASES: Record<string, InstituteType> = {
    GOVERNMENT: InstituteType.GOVT,
    GOVT: InstituteType.GOVT,
    PRIVATE: InstituteType.PRIVATE,
    DEEMED: InstituteType.DEEMED,
    AIIMS: InstituteType.AIIMS,
    ESIC: InstituteType.ESIC,
    AFMC: InstituteType.AFMC,
};

/**
 * Normalizes UI or API institute type labels (e.g. "GOVERNMENT" -> "GOVT")
 * while deduplicating and trimming inputs.
 */
export function normalizeInstituteTypes(values?: string[] | null): string[] {
    if (!values || values.length === 0) {
        return [];
    }

    const result = new Set<string>();
    for (const raw of values) {
        const key = raw.trim().toUpperCase();
        if (!key) continue;
        result.add(INSTITUTE_TYPE_ALIASES[key] ?? key);
    }

    return Array.from(result);
}

/**
 * Normalizes string filter arrays (trim + deduplicate non-empty entries).
 */
export function normalizeStringList(values?: string[] | null): string[] {
    if (!values || values.length === 0) {
        return [];
    }

    const result = new Set<string>();
    for (const raw of values) {
        const trimmed = raw.trim();
        if (trimmed) {
            result.add(trimmed);
        }
    }
    return Array.from(result);
}

/**
 * Resolves a session record supporting both exact names ("2025-26") and short year inputs ("2026").
 */
export async function resolveFlexibleSession(
    sessionRepository: Repository<Session>,
    rawSession?: string | null,
): Promise<Session | null> {
    const trimmed = rawSession?.trim();
    const sessions = await sessionRepository.find({
        where: { isActive: true },
        order: { name: 'DESC' },
    });

    if (sessions.length === 0) {
        return null;
    }

    if (!trimmed) {
        return sessions[0];
    }

    const lower = trimmed.toLowerCase();
    const exact = sessions.find((s) => s.name.trim().toLowerCase() === lower);
    if (exact) {
        return exact;
    }

    if (/^\d{4}$/.test(trimmed)) {
        const prefixMatch = sessions.find((s) => s.name.startsWith(`${trimmed}-`));
        if (prefixMatch) {
            return prefixMatch;
        }

        const shortSuffix = `-${trimmed.slice(-2)}`;
        const suffixMatch = sessions.find((s) => s.name.endsWith(shortSuffix));
        if (suffixMatch) {
            return suffixMatch;
        }
    }

    return null;
}

/**
 * Converts a session string ("2026", "2025-26") into its canonical 4-digit year string.
 */
export function toCanonicalSessionYear(rawSession: string): string {
    const trimmed = rawSession.trim();
    if (/^\d{4}$/.test(trimmed)) {
        return trimmed;
    }
    const match = trimmed.match(/^(\d{4})-\d{2,4}$/);
    if (match) {
        return match[1];
    }
    return trimmed;
}

/**
 * Matches all DB session IDs corresponding to a 4-digit canonical year ("2024" | "2025" | "2026").
 */
export function matchSessionIdsForYear(sessions: Session[], year: string): string[] {
    const exact = sessions.filter((s) => s.name.trim() === year);
    if (exact.length > 0) {
        return exact.map((s) => s.id);
    }

    const prefix = sessions.filter((s) => s.name.trim().startsWith(`${year}-`));
    if (prefix.length > 0) {
        return prefix.map((s) => s.id);
    }

    const suffix = `-${year.slice(-2)}`;
    return sessions.filter((s) => s.name.trim().endsWith(suffix)).map((s) => s.id);
}

const CATEGORY_ALIASES: Record<string, string> = {
    GEN: 'GEN',
    EWS: 'EWS',
    OBC: 'OBC',
    SC: 'SC',
    ST: 'ST',
    PWD: 'PWD',
    'GEN-PWD': 'GEN-PwD',
    'EWS-PWD': 'EWS-PwD',
    'OBC-PWD': 'OBC-PwD',
    'SC-PWD': 'SC-PwD',
    'ST-PWD': 'ST-PwD',
};

/**
 * Normalizes candidate category inputs (e.g. "gen-pwd" -> "GEN-PwD", "obc" -> "OBC").
 */
export function normalizeCandidateCategory(rawCategory?: string | null): string {
    const trimmed = rawCategory?.trim();
    if (!trimmed) {
        return '';
    }
    const upper = trimmed.toUpperCase();
    return CATEGORY_ALIASES[upper] ?? upper;
}

/**
 * Normalizes rank type inputs ("STATE_RANK" / "SR" -> "STATE", otherwise "AIR").
 */
export function normalizeRankTypeInput(rawRankType?: string | null): 'AIR' | 'STATE' {
    const upper = rawRankType?.trim().toUpperCase();
    if (upper === 'STATE' || upper === 'STATE_RANK' || upper === 'SR') {
        return 'STATE';
    }
    return 'AIR';
}
