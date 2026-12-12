import {
    IsArray,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    Max,
    Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { RankType } from '../../colleges/constants/counselling.constants.js';

export const InsightsReportValues = [
    'allotments',
    'closing-ranks',
    'seat-matrix',
    'fees-stipend-bond',
] as const;
export type InsightsReportType = (typeof InsightsReportValues)[number];

export const InsightsCanonicalSessions = ['2024', '2025', '2026'] as const;
export type InsightsCanonicalSession = (typeof InsightsCanonicalSessions)[number];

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

export class QueryInsightsDto {
    @IsString()
    @IsNotEmpty()
    counsellingTypeId!: string;

    @IsString()
    @IsNotEmpty()
    session!: string;

    @IsOptional()
    @IsString()
    rankHistorySession?: string;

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
    limit?: number = 30;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @IsString()
    sortBy?: string = 'default';

    @IsOptional()
    @IsIn(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc' = 'asc';

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    rankMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    rankMax?: number;

    @IsOptional()
    @IsIn(Object.values(RankType))
    rankType?: RankType;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    rounds?: string[];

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
    instituteIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    instituteTypes?: string[];

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    bedsMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    bedsMax?: number;

    @IsOptional()
    @Type(() => Number)
    @Min(0)
    feeMin?: number;

    @IsOptional()
    @Type(() => Number)
    @Min(0)
    feeMax?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    bondYearsMin?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    bondYearsMax?: number;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    courseIds?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    courseTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    degreeTypes?: string[];
}

export class QueryInsightsFiltersDto {
    @IsIn(InsightsReportValues)
    report!: InsightsReportType;

    @IsString()
    @IsNotEmpty()
    counsellingTypeId!: string;

    @IsString()
    @IsNotEmpty()
    session!: string;

    @IsOptional()
    @IsString()
    facet?: string;

    @IsOptional()
    @IsString()
    search?: string;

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
    limit?: number = 30;
}

export class QueryInsightsDetailDto {
    @IsString()
    @IsNotEmpty()
    counsellingTypeId!: string;

    @IsString()
    @IsNotEmpty()
    session!: string;
}
