import { Transform, Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { toStringArray } from '../../../common/utils/explore-query.util.js';

export class QueryExploreCoursesDto {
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
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    clinicalType?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    clinicalTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeType?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeTypes?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeTerm?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    degreeTerms?: string[];

    @IsOptional()
    @IsString()
    course?: string;
}
