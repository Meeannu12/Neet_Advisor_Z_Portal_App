import {
    CandidateCategory,
    CounsellingRound,
    InstituteType,
} from '../../colleges/constants/counselling.constants.js';

export const INSTITUTE_TYPE_LABELS: Record<string, string> = {
    [InstituteType.GOVT]: 'Government Institute',
    [InstituteType.PRIVATE]: 'Private Institute',
    [InstituteType.DEEMED]: 'Deemed University',
    [InstituteType.AIIMS]: 'AIIMS',
    [InstituteType.ESIC]: 'ESIC',
    [InstituteType.AFMC]: 'AFMC',
};

export const ROUND_LABELS: Record<string, string> = {
    [CounsellingRound.ROUND_1]: 'Round 1',
    [CounsellingRound.ROUND_2]: 'Round 2',
    [CounsellingRound.ROUND_3]: 'Round 3',
    [CounsellingRound.ROUND_4]: 'Round 4',
    [CounsellingRound.ROUND_5]: 'Round 5',
    [CounsellingRound.STRAY]: 'Stray Vacancy',
};

export const ROUND_NUMBERS: Record<string, number> = {
    [CounsellingRound.ROUND_1]: 1,
    [CounsellingRound.ROUND_2]: 2,
    [CounsellingRound.ROUND_3]: 3,
    [CounsellingRound.ROUND_4]: 4,
    [CounsellingRound.ROUND_5]: 5,
    [CounsellingRound.STRAY]: 6,
};

export const CATEGORY_LABELS: Record<string, string> = {
    [CandidateCategory.GEN]: 'General',
    [CandidateCategory.EWS]: 'EWS',
    [CandidateCategory.OBC]: 'OBC',
    [CandidateCategory.SC]: 'SC',
    [CandidateCategory.ST]: 'ST',
    [CandidateCategory.PWD]: 'PwD',
};

const STATE_NAME_TO_CODE: Record<string, string> = {
    'andhra pradesh': 'AP',
    'arunachal pradesh': 'AR',
    assam: 'AS',
    bihar: 'BR',
    chandigarh: 'CH',
    chhattisgarh: 'CG',
    delhi: 'DL',
    goa: 'GA',
    gujarat: 'GJ',
    haryana: 'HR',
    'himachal pradesh': 'HP',
    'jammu and kashmir': 'JK',
    jharkhand: 'JH',
    karnataka: 'KA',
    kerala: 'KL',
    ladakh: 'LA',
    'madhya pradesh': 'MP',
    maharashtra: 'MH',
    manipur: 'MN',
    meghalaya: 'ML',
    mizoram: 'MZ',
    nagaland: 'NL',
    odisha: 'OD',
    puducherry: 'PY',
    punjab: 'PB',
    rajasthan: 'RJ',
    sikkim: 'SK',
    'tamil nadu': 'TN',
    telangana: 'TS',
    tripura: 'TR',
    'uttar pradesh': 'UP',
    uttarakhand: 'UK',
    'west bengal': 'WB',
};

const STATE_CODE_TO_NAME: Record<string, string> = Object.fromEntries(
    Object.entries(STATE_NAME_TO_CODE).map(([name, code]) => [code.toLowerCase(), name]),
);

export function getStateCode(stateName: string): string {
    const normalized = stateName.trim().toLowerCase();
    if (STATE_NAME_TO_CODE[normalized]) {
        return STATE_NAME_TO_CODE[normalized];
    }
    return stateName.trim().slice(0, 2).toUpperCase();
}

/**
 * Expands state codes ("DL", "MH") and names ("Delhi") so filtering works seamlessly
 * whether the client passes state codes or full state names.
 */
export function expandStateFilterValues(values: string[]): string[] {
    const expanded = new Set<string>();
    for (const raw of values) {
        const key = raw.trim().toLowerCase();
        if (!key) continue;
        expanded.add(key);
        if (STATE_CODE_TO_NAME[key]) {
            expanded.add(STATE_CODE_TO_NAME[key]);
        }
        if (STATE_NAME_TO_CODE[key]) {
            expanded.add(STATE_NAME_TO_CODE[key].toLowerCase());
        }
    }
    return Array.from(expanded);
}

export function inferDegreeType(programName: string): string | null {
    const trimmed = programName.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    for (const prefix of ['MBBS', 'BDS', 'MD', 'MS', 'DNB', 'DM', 'MCH', 'MDS']) {
        if (upper === prefix || upper.startsWith(`${prefix} `)) {
            return prefix;
        }
    }
    return trimmed.split(/\s+/)[0] || null;
}

export function getRoundLabel(round: string): string {
    return ROUND_LABELS[round] ?? round;
}

export function getRoundNumber(round: string): number | null {
    return ROUND_NUMBERS[round] ?? null;
}

export function getCategoryLabel(category: string): string {
    return CATEGORY_LABELS[category] ?? category;
}

export function getInstituteTypeLabel(type: string): string {
    return INSTITUTE_TYPE_LABELS[type] ?? type;
}

