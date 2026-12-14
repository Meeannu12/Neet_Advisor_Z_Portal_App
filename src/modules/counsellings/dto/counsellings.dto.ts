import { Transform, Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsDateString,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import { toStringArray } from '../../../common/utils/explore-query.util.js';
import { CounsellingEventStatus } from '../entities/counselling-event.entity.js';

export class QueryCounsellingsDto {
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
    counsellingType?: string[];

    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsString({ each: true })
    state?: string[];
}

export class QueryCounsellingAnnouncementsDto {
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
    @IsDateString()
    from?: string;

    @IsOptional()
    @IsDateString()
    to?: string;
}

export class QueryCounsellingEventsDto extends QueryCounsellingAnnouncementsDto {
    @IsOptional()
    @Transform(({ value }) => toStringArray(value))
    @IsArray()
    @IsIn(Object.values(CounsellingEventStatus), { each: true })
    status?: CounsellingEventStatus[];
}

export class UpdateCounsellingNotificationPreferencesDto {
    @IsOptional()
    @IsBoolean()
    nerdUpdates?: boolean;

    @IsOptional()
    @IsBoolean()
    announcements?: boolean;

    @IsOptional()
    @IsBoolean()
    eventReminders?: boolean;

    @IsOptional()
    @IsBoolean()
    videos?: boolean;
}

export class CreateCounsellingEventDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title!: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsDateString()
    startAt!: string;

    @IsOptional()
    @IsDateString()
    endAt?: string;

    @IsOptional()
    @IsIn(Object.values(CounsellingEventStatus))
    status?: CounsellingEventStatus = CounsellingEventStatus.UPCOMING;

    @IsOptional()
    @IsString()
    @MaxLength(60)
    eventType?: string;

    @IsOptional()
    @IsString()
    @MaxLength(60)
    roundLabel?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    officialUrl?: string;
}

export class CreateCounsellingAnnouncementDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title!: string;

    @IsOptional()
    @IsString()
    summary?: string;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    category?: string;

    @IsOptional()
    @IsDateString()
    publishedAt?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    officialUrl?: string;
}
