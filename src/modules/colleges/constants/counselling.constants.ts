export const InstituteType = {
    GOVT: 'GOVT',
    PRIVATE: 'PRIVATE',
    DEEMED: 'DEEMED',
    AIIMS: 'AIIMS',
    ESIC: 'ESIC',
    AFMC: 'AFMC',
} as const;
export type InstituteType = (typeof InstituteType)[keyof typeof InstituteType];

export const CounsellingRound = {
    ROUND_1: 'ROUND_1',
    ROUND_2: 'ROUND_2',
    ROUND_3: 'ROUND_3',
    ROUND_4: 'ROUND_4',
    ROUND_5: 'ROUND_5',
    STRAY: 'STRAY',
} as const;
export type CounsellingRound = (typeof CounsellingRound)[keyof typeof CounsellingRound];

export const CandidateCategory = {
    GEN: 'GEN',
    EWS: 'EWS',
    OBC: 'OBC',
    SC: 'SC',
    ST: 'ST',
    PWD: 'PWD',
    GEN_PWD: 'GEN-PwD',
    EWS_PWD: 'EWS-PwD',
    OBC_PWD: 'OBC-PwD',
    SC_PWD: 'SC-PwD',
    ST_PWD: 'ST-PwD',
} as const;
export type CandidateCategory = (typeof CandidateCategory)[keyof typeof CandidateCategory];

export const ClinicalClassification = {
    CLINICAL: 'CLINICAL',
    PRE_CLINICAL: 'PRE_CLINICAL',
    PARA_CLINICAL: 'PARA_CLINICAL',
    NON_CLINICAL: 'NON_CLINICAL',
} as const;
export type ClinicalClassification =
    (typeof ClinicalClassification)[keyof typeof ClinicalClassification];

export const DegreeType = {
    DEGREE: 'DEGREE',
    DEGREE_6_YEARS: 'DEGREE_6_YEARS',
    DIPLOMA: 'DIPLOMA',
} as const;
export type DegreeType = (typeof DegreeType)[keyof typeof DegreeType];

export const UniversityType = {
    CPS_MUMBAI: 'cps_mumbai',
    CENTRAL_AUTONOMOUS: 'central_autonomous',
    CENTRAL_UNIVERSITY: 'central_university',
    DEEMED: 'deemed',
    NBE: 'nbe',
    STATE_AUTONOMOUS: 'state_autonomous',
    STATE_GOVT_UNIVERSITY: 'state_govt_university',
    STATE_PRIVATE_UNIVERSITY: 'state_private_university',
} as const;
export type UniversityType = (typeof UniversityType)[keyof typeof UniversityType];

export const UNIVERSITY_TYPE_OPTIONS = [
    { id: UniversityType.CPS_MUMBAI, name: 'CPS Mumbai' },
    { id: UniversityType.CENTRAL_AUTONOMOUS, name: 'Central Autonomous' },
    { id: UniversityType.CENTRAL_UNIVERSITY, name: 'Central University' },
    { id: UniversityType.DEEMED, name: 'Deemed to be University' },
    { id: UniversityType.NBE, name: 'NBE' },
    { id: UniversityType.STATE_AUTONOMOUS, name: 'State Autonomous' },
    { id: UniversityType.STATE_GOVT_UNIVERSITY, name: 'State Govt University' },
    { id: UniversityType.STATE_PRIVATE_UNIVERSITY, name: 'State Private University' },
] as const;

export const CLINICAL_TYPE_OPTIONS = [
    { id: 'clinical', code: ClinicalClassification.CLINICAL, name: 'Clinical' },
    { id: 'non_clinical', code: ClinicalClassification.NON_CLINICAL, name: 'Non-Clinical' },
    { id: 'para_clinical', code: ClinicalClassification.PARA_CLINICAL, name: 'Para-Clinical' },
    { id: 'pre_clinical', code: ClinicalClassification.PRE_CLINICAL, name: 'Pre-Clinical' },
] as const;

export const DEGREE_TYPE_OPTIONS = [
    { id: 'degree', code: DegreeType.DEGREE, name: 'Degree' },
    { id: 'degree_6_years', code: DegreeType.DEGREE_6_YEARS, name: 'Degree(6 Years)' },
    { id: 'diploma', code: DegreeType.DIPLOMA, name: 'Diploma' },
] as const;

export const DEGREE_TERM_OPTIONS = [
    { id: 'dnb', code: 'DNB', name: 'DNB' },
    { id: 'diploma', code: 'DIPLOMA', name: 'Diploma' },
    { id: 'mch', code: 'MCH', name: 'MCh' },
    { id: 'md', code: 'MD', name: 'MD' },
    { id: 'mph', code: 'MPH', name: 'MPH' },
    { id: 'ms', code: 'MS', name: 'MS' },
] as const;

export const INSTITUTE_TYPE_OPTION_MAP: Record<
    string,
    { id: string; dbValue: string; name: string }
> = {
    GOVT: { id: 'government', dbValue: 'GOVT', name: 'Government Institute' },
    PRIVATE: { id: 'private', dbValue: 'PRIVATE', name: 'Private Institute' },
    DEEMED: { id: 'deemed', dbValue: 'DEEMED', name: 'Deemed Institute' },
    AIIMS: { id: 'aiims', dbValue: 'AIIMS', name: 'AIIMS' },
    ESIC: { id: 'esic', dbValue: 'ESIC', name: 'ESIC' },
    AFMC: { id: 'afms', dbValue: 'AFMC', name: 'AFMS' },
};

export const COUNSELLING_CATEGORY_OPTIONS = [
    { id: 'all_india', name: 'All India' },
    { id: 'afms', name: 'AFMS' },
    { id: 'government_quota', name: 'Government Quota' },
    { id: 'management_quota', name: 'Management Quota' },
    { id: 'dnb_post_mbbs', name: 'DNB Post MBBS' },
    { id: 'cps', name: 'CPS' },
] as const;

export const ChoiceListStatus = {
    DRAFT: 'DRAFT',
    SAVED: 'SAVED',
    REVIEWED: 'REVIEWED',
    LOCKED: 'LOCKED',
} as const;
export type ChoiceListStatus = (typeof ChoiceListStatus)[keyof typeof ChoiceListStatus];

export const ChanceTag = {
    DREAM: 'DREAM',
    REALISTIC: 'REALISTIC',
    SAFE: 'SAFE',
    UNKNOWN: 'UNKNOWN',
} as const;
export type ChanceTag = (typeof ChanceTag)[keyof typeof ChanceTag];

export const RankType = {
    AIR: 'AIR',
    STATE: 'STATE',
} as const;
export type RankType = (typeof RankType)[keyof typeof RankType];
