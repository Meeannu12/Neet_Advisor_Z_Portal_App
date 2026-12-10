import {
    IsArray,
    IsIn,
    IsInt,
    IsOptional,
    IsString,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
    CandidateCategory,
    RankType,
} from '../../colleges/constants/counselling.constants.js';

export class RankPreferenceDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    value?: number | null;

    @IsOptional()
    @IsIn(Object.values(RankType))
    type?: RankType;
}

export class UpsertCounsellingPreferenceDto {
    @IsOptional()
    @IsString()
    @MaxLength(50)
    session?: string | null;

    @IsOptional()
    @ValidateNested()
    @Type(() => RankPreferenceDto)
    rank?: RankPreferenceDto;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    rankValue?: number | null;

    @IsOptional()
    @IsIn(Object.values(RankType))
    rankType?: RankType;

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

    @IsOptional()
    @IsIn(Object.values(CandidateCategory))
    category?: CandidateCategory | null;

    @IsOptional()
    @IsIn(Object.values(CandidateCategory))
    candidateCategory?: CandidateCategory | null;
}
