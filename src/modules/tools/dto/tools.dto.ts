import { Transform, Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsNumber,
    IsObject,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import { toStringArray } from '../../../common/utils/explore-query.util.js';

function toOptionalBoolean(value: unknown): boolean | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    if (typeof value === 'boolean') return value;
    const lower = String(value).trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
    return value as boolean;
}

export class CreateToolSavedFilterDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(120)
    name!: string;

    @IsObject()
    filters!: Record<string, unknown>;
}

export class QueryAllotmentMappingOptionsDto {
    @IsString()
    @IsNotEmpty()
    counsellingTypeId!: string;

    @IsOptional()
    @Transform(({ value }) => toOptionalBoolean(value))
    @IsBoolean()
    includeFilters?: boolean = false;
}

export class QueryAllotmentMappingDto {
    @IsString()
    @IsNotEmpty()
    counsellingTypeId!: string;

    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session!: number;

    @IsString()
    @IsNotEmpty()
    round!: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;

    @IsOptional()
    @Transform(({ value }) => toOptionalBoolean(value))
    @IsBoolean()
    includeMeritList?: boolean = false;

    @IsOptional()
    @Transform(({ value }) => toOptionalBoolean(value))
    @IsBoolean()
    admitted?: boolean;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    quotaId?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    categoryId?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteId?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    courseId?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    state?: string[];

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMax?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMax?: number;

    @IsOptional()
    @Transform(({ value }) => toOptionalBoolean(value))
    @IsBoolean()
    joinedOnly?: boolean = false;

    @IsOptional()
    @Transform(({ value }) => toOptionalBoolean(value))
    @IsBoolean()
    onlyMapped?: boolean = false;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    mappedCounsellingTypeId?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    rounds?: string[];

    @IsOptional()
    @IsString()
    search?: string;
}

export class QueryRankScanOptionsDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session?: number;
}

export class QueryRankScanDto {
    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session!: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMax?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMax?: number;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    rounds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    quotaIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    categoryIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    states?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    courseIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    courseTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    counsellingTypeIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    admissionStatuses?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    joinedStatuses?: string[];

    @IsOptional()
    @IsString()
    search?: string;
}

export class QuerySeatIncreasesOptionsDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session?: number;
}

export class QuerySeatIncreasesDto {
    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session!: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    states?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    courseIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    courseTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeTypes?: string[];

    @IsOptional()
    @IsString()
    search?: string;
}

export class QueryMeritListOptionsDto {
    @IsOptional()
    @IsString()
    listType?: string;

    @IsOptional()
    @IsString()
    counsellingId?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session?: number;
}

export const MERIT_SORT_BY_VALUES = [
    'default',
    'aiRank',
    'stateRank',
    'marks',
] as const;
export type MeritSortBy = (typeof MERIT_SORT_BY_VALUES)[number];

export class QueryMeritListDto {
    @IsString()
    @IsNotEmpty()
    counsellingId!: string;

    @IsString()
    @IsNotEmpty()
    listType!: string;

    @Type(() => Number)
    @IsInt()
    @Min(2000)
    session!: number;

    @IsString()
    @IsNotEmpty()
    round!: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 50;

    @IsOptional()
    @IsString()
    rollNo?: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    marksMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    marksMax?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    aiRankMax?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    stateRankMax?: number;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    categories?: string[];

    @IsOptional()
    @IsIn(['any', 'all'])
    categoryMatch?: 'any' | 'all' = 'any';

    @IsOptional()
    @IsIn(MERIT_SORT_BY_VALUES)
    sortBy?: MeritSortBy = 'default';

    @IsOptional()
    @IsIn(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc' = 'asc';
}
