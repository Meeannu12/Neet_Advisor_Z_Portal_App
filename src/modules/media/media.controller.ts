import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Post,
    UploadedFile,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaService } from './media.service.js';
import {
    DeleteMediaDto,
    RequestMediaUploadUrlDto,
    UploadMediaDto,
} from './dto/media.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UserRole } from '../../common/constants/roles.constant.js';

@Controller('media')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class MediaController {
    constructor(private readonly mediaService: MediaService) {}

    @Post('upload')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: 50 * 1024 * 1024 },
        }),
    )
    uploadMedia(
        @UploadedFile() file: Express.Multer.File,
        @Body() body: UploadMediaDto,
    ) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.mediaService.uploadFile(file, body.folder);
    }

    @Post('upload-url')
    getUploadUrl(@Body() dto: RequestMediaUploadUrlDto) {
        return this.mediaService.generateUploadUrl(dto);
    }

    @Delete()
    deleteMedia(@Body() dto: DeleteMediaDto) {
        return this.mediaService.deleteMedia(dto);
    }
}
