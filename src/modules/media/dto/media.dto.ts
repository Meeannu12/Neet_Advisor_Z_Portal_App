import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UploadMediaDto {
    @IsOptional()
    @IsString()
    @MaxLength(80)
    @Matches(/^[a-zA-Z0-9/_-]+$/, {
        message: 'folder may only contain letters, numbers, slashes, hyphens, and underscores',
    })
    folder?: string;
}

export class RequestMediaUploadUrlDto extends UploadMediaDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^[a-zA-Z0-9_\-. ]+$/, {
        message:
            'fileName should contain only alphanumeric characters, spaces, dashes, underscores, and dots',
    })
    fileName!: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    contentType!: string;
}

export class DeleteMediaDto {
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    url?: string;

    @IsOptional()
    @IsIn(['cloudinary', 'r2'])
    provider?: 'cloudinary' | 'r2';

    @IsOptional()
    @IsString()
    @MaxLength(500)
    key?: string;

    @IsOptional()
    @IsIn(['image', 'video', 'raw'])
    resourceType?: 'image' | 'video' | 'raw';
}
