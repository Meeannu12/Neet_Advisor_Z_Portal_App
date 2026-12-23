import { Module, Global } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { CloudinaryService } from './cloudinary.service.js';

@Global()
@Module({
    providers: [StorageService, CloudinaryService],
    exports: [StorageService, CloudinaryService],
})
export class StorageModule { }
