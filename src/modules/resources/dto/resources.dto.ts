import { Type } from 'class-transformer';
import {
    IsArray,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';

export class QueryResourceSetsDto {
    @IsString()
    @IsNotEmpty({ message: 'session query parameter is required' })
    @MaxLength(30)
    session!: string;

    @IsOptional()
    @IsString()
    course?: string;
}

export class ResourceLinkDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(120)
    label!: string;

    @IsUrl({ require_protocol: true })
    @MaxLength(1000)
    url!: string;
}

export class CreateResourceEntryDto {
    @IsOptional()
    @IsString()
    @MaxLength(255)
    groupTitle?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    groupOrder?: number = 0;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    entryOrder?: number = 0;

    @IsOptional()
    @IsString()
    @MaxLength(60)
    date?: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    title?: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ResourceLinkDto)
    links?: ResourceLinkDto[];
}

export class CreateResourceSetDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(140)
    slug!: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title!: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    detailTitle?: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsArray()
    @IsString({ each: true })
    sessions!: string[];

    @IsOptional()
    @IsString()
    @MaxLength(100)
    course?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    displayOrder?: number = 0;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateResourceEntryDto)
    entries?: CreateResourceEntryDto[];
}
