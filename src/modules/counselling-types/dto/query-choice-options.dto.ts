import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export const ChoiceOptionField = ['institute', 'course', 'quota', 'category'] as const;
export type ChoiceOptionField = (typeof ChoiceOptionField)[number];

export class QueryChoiceOptionsDto {
    @IsOptional()
    @IsIn(ChoiceOptionField)
    field?: ChoiceOptionField = 'institute';

    @IsOptional()
    @IsString()
    search?: string;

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
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(200)
    limit?: number = 50;
}
