import {
    CLINICAL_TYPE_OPTIONS,
    DEGREE_TERM_OPTIONS,
    DEGREE_TYPE_OPTIONS,
    INSTITUTE_TYPE_OPTION_MAP,
    UNIVERSITY_TYPE_OPTIONS,
} from '../../modules/colleges/constants/counselling.constants.js';

export interface OptionDto {
    id: string;
    name: string;
}

/**
 * Parses array query params supporting repeated keys, bracket syntax, and comma-separated values.
 */
export function toStringArray(value: unknown): string[] | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }

    const rawItems = Array.isArray(value) ? value : [value];
    const normalized = rawItems
        .flatMap((item) => String(item).split(','))
        .map((item) => item.trim())
        .filter(Boolean);

    return normalized.length > 0 ? Array.from(new Set(normalized)) : undefined;
}

/**
 * Produces a stable lowercase snake/underscore identifier from any label.
 */
export function toStableId(prefix: string, rawLabel?: string | null): string {
    const cleaned = (rawLabel ?? '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return cleaned ? `${prefix}_${cleaned}` : `${prefix}_unclassified`;
}

/**
 * Formats a human-readable Title Case label from snake_case or UPPER_CASE codes.
 */
export function formatCodeLabel(rawCode?: string | null): string {
    if (!rawCode) {
        return '';
    }
    return rawCode
        .trim()
        .replace(/[_-]+/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatStateOption(rawState?: string | null): OptionDto {
    const trimmed = rawState?.trim();
    if (!trimmed || trimmed.toLowerCase() === 'unclassified') {
        return { id: 'state_unclassified', name: 'Unclassified' };
    }
    return {
        id: toStableId('state', trimmed),
        name: trimmed,
    };
}

export function matchesStateFilter(
    rawState: string | null | undefined,
    filters: string[],
): boolean {
    if (filters.length === 0) {
        return true;
    }
    const stateOption = formatStateOption(rawState);
    const normalized = filters.map((f) => f.trim().toLowerCase());
    return (
        normalized.includes(stateOption.id.toLowerCase()) ||
        normalized.includes(stateOption.name.toLowerCase())
    );
}

/**
 * Sorts state options alphabetically while placing Unclassified first when present.
 */
export function sortStateOptions(options: OptionDto[]): OptionDto[] {
    return [...options].sort((a, b) => {
        if (a.id === 'state_unclassified') return -1;
        if (b.id === 'state_unclassified') return 1;
        return a.name.localeCompare(b.name);
    });
}

export function formatInstituteTypeOption(dbValue: string): OptionDto {
    const upper = dbValue.trim().toUpperCase();
    const mapped = INSTITUTE_TYPE_OPTION_MAP[upper];
    if (mapped) {
        return { id: mapped.id, name: mapped.name };
    }
    return {
        id: upper.toLowerCase(),
        name: formatCodeLabel(upper),
    };
}

export function resolveInstituteTypeDbValues(filters: string[]): string[] {
    const out = new Set<string>();
    const byIdOrName = Object.values(INSTITUTE_TYPE_OPTION_MAP);
    for (const raw of filters) {
        const key = raw.trim().toLowerCase();
        if (!key) continue;
        const matched = byIdOrName.find(
            (entry) =>
                entry.id.toLowerCase() === key ||
                entry.dbValue.toLowerCase() === key ||
                entry.name.toLowerCase() === key,
        );
        out.add(matched ? matched.dbValue : raw.trim().toUpperCase());
    }
    return Array.from(out);
}

export function formatManagementTypeOption(
    raw?: string | null,
): OptionDto | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    const id = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return {
        id,
        name: formatCodeLabel(trimmed),
    };
}

export function formatUniversityTypeOption(
    raw?: string | null,
): OptionDto | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    const lower = trimmed.toLowerCase();
    const match = UNIVERSITY_TYPE_OPTIONS.find(
        (opt) =>
            opt.id.toLowerCase() === lower || opt.name.toLowerCase() === lower,
    );
    if (match) {
        return { id: match.id, name: match.name };
    }
    return {
        id: lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
        name: formatCodeLabel(trimmed),
    };
}

export function formatClinicalTypeOption(raw?: string | null): OptionDto | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    const lower = trimmed.toLowerCase();
    const match = CLINICAL_TYPE_OPTIONS.find(
        (opt) =>
            opt.id.toLowerCase() === lower ||
            opt.code.toLowerCase() === lower ||
            opt.name.toLowerCase() === lower,
    );
    if (match) {
        return { id: match.id, name: match.name };
    }
    return {
        id: lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
        name: formatCodeLabel(trimmed),
    };
}

export function formatDegreeTypeOption(raw?: string | null): OptionDto | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    const lower = trimmed.toLowerCase();
    const match = DEGREE_TYPE_OPTIONS.find(
        (opt) =>
            opt.id.toLowerCase() === lower ||
            opt.code.toLowerCase() === lower ||
            opt.name.toLowerCase() === lower,
    );
    if (match) {
        return { id: match.id, name: match.name };
    }
    return {
        id: lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
        name: formatCodeLabel(trimmed),
    };
}

export function formatDegreeTermOption(raw?: string | null): OptionDto | null {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    const lower = trimmed.toLowerCase();
    const match = DEGREE_TERM_OPTIONS.find(
        (opt) =>
            opt.id.toLowerCase() === lower ||
            opt.code.toLowerCase() === lower ||
            opt.name.toLowerCase() === lower,
    );
    if (match) {
        return { id: match.id, name: match.name };
    }
    return {
        id: lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
        name: trimmed.toUpperCase(),
    };
}

export function formatCourseClassificationCode(raw?: string | null): string {
    const upper = raw?.trim().toUpperCase() ?? '';
    if (
        upper === 'CLINICAL' ||
        upper === 'PRE_CLINICAL' ||
        upper === 'PARA_CLINICAL' ||
        upper === 'NON_CLINICAL'
    ) {
        return upper;
    }
    return upper || 'CLINICAL';
}

export function parseRoundNumber(roundCode: string): number {
    const upper = roundCode.trim().toUpperCase();
    if (upper === 'ROUND_1') return 1;
    if (upper === 'ROUND_2') return 2;
    if (upper === 'ROUND_3') return 3;
    if (upper === 'ROUND_4') return 4;
    if (upper === 'ROUND_5') return 5;
    if (upper === 'STRAY') return 6;
    const digits = upper.match(/\d+/);
    return digits ? Number(digits[0]) : 99;
}

export function formatRoundShortLabel(sessionYear: number, roundNum: number): string {
    if (roundNum >= 6) {
        return `${sessionYear} Stray`;
    }
    return `${sessionYear} R${roundNum}`;
}
