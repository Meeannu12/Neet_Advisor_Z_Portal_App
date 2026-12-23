import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';

@Module({
    imports: [StorageModule],
    controllers: [MediaController],
    providers: [MediaService, RolesGuard],
    exports: [MediaService],
})
export class MediaModule {}
