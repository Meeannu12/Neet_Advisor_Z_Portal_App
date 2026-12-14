import { Transform, Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { toStringArray } from '../../../common/utils/explore-query.util.js';

export const INSTITUTE_SORT_VALUES = [
    'name_asc',
    'name_desc',
    'beds_desc',
    'fee_asc',
    'fee_desc',
] as const;
export type InstituteSort = (typeof INSTITUTE_SORT_VALUES)[number];

export class QueryInstitutesDto {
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
    limit?: number = 20;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    instituteType?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    managementType?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    state?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    universityId?: string[];

    @IsOptional()
    @IsIn(INSTITUTE_SORT_VALUES)
    sort?: InstituteSort = 'name_asc';

    @IsOptional()
    @IsString()
    course?: string;
}

export const COURSE_CLASSIFICATION_FILTER_VALUES = [
    'ALL',
    'CLINICAL',
    'PRE_CLINICAL',
    'PARA_CLINICAL',
    'NON_CLINICAL',
] as const;

export const CLOSING_RANK_SORT_VALUES = [
    'course_asc',
    'course_desc',
    'rank_asc',
    'rank_desc',
] as const;
export type ClosingRankSort = (typeof CLOSING_RANK_SORT_VALUES)[number];

export class QueryInstituteClosingRanksDto {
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
    limit?: number = 20;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @IsString()
    counsellingId?: string;

    @IsOptional()
    @IsString()
    quotaId?: string;

    @IsOptional()
    @IsString()
    categoryId?: string;

    @IsOptional()
    @IsString()
    session?: string;

    @IsOptional()
    @IsIn(COURSE_CLASSIFICATION_FILTER_VALUES)
    courseClassification?: (typeof COURSE_CLASSIFICATION_FILTER_VALUES)[number] = 'ALL';

    @IsOptional()
    @IsIn(CLOSING_RANK_SORT_VALUES)
    sort?: ClosingRankSort = 'course_asc';
}

export class QueryInstituteFeeDetailsDto {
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
    limit?: number = 20;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @IsString()
    session?: string;

    @IsOptional()
    @IsString()
    counsellingId?: string;

    @IsOptional()
    @IsString()
    quotaId?: string;

    @IsOptional()
    @IsIn(COURSE_CLASSIFICATION_FILTER_VALUES)
    courseClassification?: (typeof COURSE_CLASSIFICATION_FILTER_VALUES)[number] = 'ALL';
}
