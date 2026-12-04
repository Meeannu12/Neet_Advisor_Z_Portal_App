import {
    IsBoolean,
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
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
    NotificationSource,
    NotificationType,
} from '../constants/notification.constants.js';

const trimValue = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value;

export class QueryNotificationsDto {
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
    @Transform(({ value }) => {
        if (value === 'true' || value === true) return true;
        if (value === 'false' || value === false) return false;
        return undefined;
    })
    @IsBoolean()
    unreadOnly?: boolean;

    @IsOptional()
    @IsIn(Object.values(NotificationType))
    type?: NotificationType;

    @IsOptional()
    @IsIn(Object.values(NotificationSource))
    source?: NotificationSource;
}

export class CreateAdminNotificationDto {
    @Transform(trimValue)
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    title!: string;

    @Transform(trimValue)
    @IsString()
    @IsNotEmpty()
    message!: string;

    @IsOptional()
    @IsIn(Object.values(NotificationType))
    type?: NotificationType = NotificationType.ADMIN_NOTICE;

    @IsOptional()
    @IsUUID()
    targetUserId?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(100)
    targetState?: string;

    @IsOptional()
    @IsObject()
    metadata?: Record<string, unknown>;
}

export class CreateExternalNotificationDto {
    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(150)
    externalId?: string;

    @Transform(trimValue)
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    title!: string;

    @Transform(trimValue)
    @IsString()
    @IsNotEmpty()
    message!: string;

    @IsOptional()
    @IsIn(Object.values(NotificationType))
    type?: NotificationType = NotificationType.EXTERNAL_ALERT;

    @IsOptional()
    @IsUUID()
    targetUserId?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(20)
    targetUserNumber?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(100)
    targetState?: string;

    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(500)
    actionUrl?: string;

    @IsOptional()
    @IsObject()
    metadata?: Record<string, unknown>;
}
