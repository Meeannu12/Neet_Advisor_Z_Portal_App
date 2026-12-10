import {
    ArrayMaxSize,
    IsArray,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
    CandidateCategory,
    ChanceTag,
    ChoiceListStatus,
    CounsellingRound,
    RankType,
} from '../../colleges/constants/counselling.constants.js';

function toStringArray(value: unknown): string[] | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    if (Array.isArray(value)) {
        return value.map((v) => String(v).trim()).filter(Boolean);
    }
    return String(value)
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
}

export class ChoiceListItemInputDto {
    @IsOptional()
    @IsUUID()
    collegeSeatId?: string;

    @IsOptional()
    @IsString()
    counsellingTypeId?: string;

    @IsOptional()
    @IsString()
    instituteId?: string;

    @IsOptional()
    @IsString()
    courseId?: string;

    @IsOptional()
    @IsString()
    course?: string;

    @IsOptional()
    @IsString()
    programName?: string;

    @IsOptional()
    @IsString()
    quotaId?: string;

    @IsOptional()
    @IsString()
    quota?: string;

    @IsOptional()
    @IsString()
    quotaName?: string;

    @IsOptional()
    @IsString()
    categoryId?: string;

    @IsOptional()
    @IsString()
    category?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    priorityOrder?: number;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    notes?: string;
}

export class CreateChoiceListDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    title!: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    session?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingTypeId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingType?: string;

    @IsOptional()
    @IsIn(Object.values(CounsellingRound))
    round?: CounsellingRound = CounsellingRound.ROUND_1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    neetRank?: number | null;

    @IsOptional()
    @IsIn(Object.values(RankType))
    rankType?: RankType = RankType.AIR;

    @IsOptional()
    @IsIn(Object.values(CandidateCategory))
    candidateCategory?: CandidateCategory | null;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    domicileState?: string | null;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxAnnualBudget?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(500)
    @ValidateNested({ each: true })
    @Type(() => ChoiceListItemInputDto)
    items?: ChoiceListItemInputDto[];
}

export class SaveChoiceListDto {
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    title?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    session?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingTypeId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingType?: string;

    @IsOptional()
    @IsIn(Object.values(CounsellingRound))
    round?: CounsellingRound;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    neetRank?: number | null;

    @IsOptional()
    @IsIn(Object.values(RankType))
    rankType?: RankType;

    @IsOptional()
    @IsIn(Object.values(CandidateCategory))
    candidateCategory?: CandidateCategory | null;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    domicileState?: string | null;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxAnnualBudget?: number | null;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    version?: number;

    @IsOptional()
    @IsIn([ChoiceListStatus.DRAFT, ChoiceListStatus.SAVED, ChoiceListStatus.LOCKED])
    status?: 'DRAFT' | 'SAVED' | 'LOCKED';

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(500)
    @ValidateNested({ each: true })
    @Type(() => ChoiceListItemInputDto)
    items?: ChoiceListItemInputDto[];
}

export class AutoGenerateChoiceListDto {
    @IsOptional()
    @IsString()
    @MaxLength(150)
    title?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    session?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingTypeId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    counsellingType?: string;

    @IsOptional()
    @IsIn(Object.values(CounsellingRound))
    round?: CounsellingRound = CounsellingRound.ROUND_1;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    neetRank!: number;

    @IsOptional()
    @IsIn(Object.values(RankType))
    rankType?: RankType = RankType.AIR;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    courses?: string[];

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    instituteTypes?: string[];

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    instituteStates?: string[];

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    quotas?: string[];

    @IsIn(Object.values(CandidateCategory))
    candidateCategory!: CandidateCategory;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    domicileState?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxAnnualBudget?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;
}

export class AddChoiceListItemsDto {
    @IsArray()
    @ArrayMaxSize(100)
    @ValidateNested({ each: true })
    @Type(() => ChoiceListItemInputDto)
    items!: ChoiceListItemInputDto[];
}

export class UpdateChoiceListItemDto {
    @IsOptional()
    @IsIn([ChanceTag.DREAM, ChanceTag.REALISTIC, ChanceTag.SAFE, null])
    userChanceTag?: 'DREAM' | 'REALISTIC' | 'SAFE' | null;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    notes?: string | null;
}

export class ReorderChoiceListDto {
    @IsArray()
    @IsUUID('4', { each: true })
    orderedItemIds!: string[];

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    version?: number;
}

export class DuplicateChoiceListDto {
    @IsOptional()
    @IsString()
    @MaxLength(150)
    title?: string;

    @IsOptional()
    @IsIn(Object.values(CounsellingRound))
    round?: CounsellingRound;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    session?: string;
}

export class AdminAssignChoiceListDto extends CreateChoiceListDto {
    @IsUUID()
    userId!: string;

    @IsOptional()
    @IsIn([ChoiceListStatus.SAVED, ChoiceListStatus.REVIEWED])
    status?: 'SAVED' | 'REVIEWED' = ChoiceListStatus.REVIEWED;
}

export class ReportChoiceItemErrorDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    category?: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    message!: string;
}

export class SaveFilterPresetDto {
    @IsObject()
    filters!: Record<string, unknown>;
}

export class QueryChoiceListDetailDto {
    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    chanceLevels?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    quotas?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    categories?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    states?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    institutes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    instituteTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    courses?: string[];

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    minBeds?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxBeds?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    minFee?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxFee?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    minBondYears?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxBondYears?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    minBondPenalty?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    maxBondPenalty?: number;

    @IsOptional()
    @IsIn(['priorityOrder', 'collegeName'])
    sortBy?: 'priorityOrder' | 'collegeName';

    @IsOptional()
    @IsIn(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc';
}

export class QueryExportChoiceListDto {
    @IsOptional()
    @IsIn(['xlsx', 'csv', 'pdf'])
    format?: 'xlsx' | 'csv' | 'pdf' = 'xlsx';
}
