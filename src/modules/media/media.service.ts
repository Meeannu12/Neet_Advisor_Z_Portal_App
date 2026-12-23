import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { StorageService } from '../storage/storage.service.js';
import { CloudinaryService } from '../storage/cloudinary.service.js';
import type {
    DeleteMediaDto,
    RequestMediaUploadUrlDto,
} from './dto/media.dto.js';

export type MediaProvider = 'cloudinary' | 'r2';
export type ClassifiedMediaType = 'image' | 'video' | 'pdf' | 'document';

export interface MediaRoutingDecision {
    provider: MediaProvider;
    mediaType: ClassifiedMediaType;
    defaultFolder: string;
    extension: string;
}

const IMAGE_EXTENSIONS = new Set([
    'jpg',
    'jpeg',
    'png',
    'webp',
    'gif',
    'svg',
    'avif',
    'heic',
    'heif',
]);

const VIDEO_EXTENSIONS = new Set([
    'mp4',
    'mov',
    'webm',
    'mkv',
    'avi',
    'm4v',
]);

const DOCUMENT_EXTENSIONS = new Set([
    'doc',
    'docx',
    'xls',
    'xlsx',
    'csv',
    'ppt',
    'pptx',
    'txt',
    'zip',
]);

const DOCUMENT_MIMES = new Set([
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
]);

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable()
export class MediaService {
    constructor(
        private readonly storageService: StorageService,
        private readonly cloudinaryService: CloudinaryService,
    ) {}

    /**
     * Automatically classifies uploaded media:
     * - Images / thumbnails -> Cloudinary
     * - Videos / PDFs / heavy documents -> Cloudflare R2
     */
    classifyMediaTarget(
        fileName: string,
        contentType?: string,
    ): MediaRoutingDecision {
        const mime = (contentType || '').split(';')[0].trim().toLowerCase();
        const ext = fileName.includes('.')
            ? fileName.split('.').pop()!.trim().toLowerCase()
            : '';

        if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
            return {
                provider: 'cloudinary',
                mediaType: 'image',
                defaultFolder: 'images',
                extension: ext,
            };
        }

        if (mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) {
            return {
                provider: 'r2',
                mediaType: 'video',
                defaultFolder: 'videos',
                extension: ext,
            };
        }

        if (mime === 'application/pdf' || ext === 'pdf') {
            return {
                provider: 'r2',
                mediaType: 'pdf',
                defaultFolder: 'documents',
                extension: ext || 'pdf',
            };
        }

        if (DOCUMENT_MIMES.has(mime) || DOCUMENT_EXTENSIONS.has(ext)) {
            return {
                provider: 'r2',
                mediaType: 'document',
                defaultFolder: 'documents',
                extension: ext,
            };
        }

        throw new BadRequestException(
            `Unsupported media file type "${contentType || ext || 'unknown'}". Allowed: images (Cloudinary), videos, PDFs, and office documents (Cloudflare R2).`,
        );
    }

    private buildSafeBaseName(fileName: string): { cleanName: string; baseWithoutExt: string } {
        const cleanName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, '_');
        const dotIdx = cleanName.lastIndexOf('.');
        const baseWithoutExt = dotIdx > 0 ? cleanName.slice(0, dotIdx) : cleanName;
        return { cleanName, baseWithoutExt };
    }

    private sanitizeSubFolder(folder: string | undefined, fallback: string): string {
        const cleaned = (folder || '')
            .replace(/[^a-zA-Z0-9/_-]/g, '')
            .replace(/^\/+|\/+$/g, '');
        return cleaned || fallback;
    }

    async uploadFile(file: Express.Multer.File, folder?: string) {
        if (!file) {
            throw new BadRequestException('File is required');
        }

        const routing = this.classifyMediaTarget(file.originalname, file.mimetype);
        const subFolder = this.sanitizeSubFolder(folder, routing.defaultFolder);
        const timestamp = Date.now();
        const uuid = randomUUID();
        const { cleanName, baseWithoutExt } = this.buildSafeBaseName(file.originalname);

        if (routing.provider === 'cloudinary') {
            if (file.size > MAX_IMAGE_SIZE_BYTES) {
                throw new BadRequestException(
                    'Image uploads must be 10 MB or smaller',
                );
            }

            const publicId = `${timestamp}-${uuid}-${baseWithoutExt}`;
            const uploaded = await this.cloudinaryService.uploadBuffer(
                file.buffer,
                subFolder,
                publicId,
                file.mimetype,
                cleanName,
                'image',
            );

            return {
                success: true,
                data: {
                    provider: 'cloudinary' as const,
                    mediaType: routing.mediaType,
                    key: uploaded.publicId,
                    url: uploaded.secureUrl,
                    contentType: file.mimetype,
                    size: file.size,
                },
            };
        }

        const key = `${subFolder}/${timestamp}-${uuid}-${cleanName}`;
        const publicUrl = await this.storageService.uploadBuffer(
            key,
            file.buffer,
            file.mimetype,
        );

        return {
            success: true,
            data: {
                provider: 'r2' as const,
                mediaType: routing.mediaType,
                key,
                url: publicUrl,
                contentType: file.mimetype,
                size: file.size,
            },
        };
    }

    generateUploadUrl(dto: RequestMediaUploadUrlDto) {
        const routing = this.classifyMediaTarget(dto.fileName, dto.contentType);
        const subFolder = this.sanitizeSubFolder(dto.folder, routing.defaultFolder);
        const timestamp = Date.now();
        const uuid = randomUUID();
        const { cleanName, baseWithoutExt } = this.buildSafeBaseName(dto.fileName);

        if (routing.provider === 'cloudinary') {
            const publicId = `${timestamp}-${uuid}-${baseWithoutExt}`;
            const signed = this.cloudinaryService.generateSignedUploadParams(
                subFolder,
                publicId,
                'image',
                routing.extension,
            );

            return {
                success: true,
                data: {
                    provider: 'cloudinary' as const,
                    method: 'POST' as const,
                    mediaType: routing.mediaType,
                    uploadUrl: signed.uploadUrl,
                    formFields: signed.formFields,
                    fileKey: signed.publicId,
                    publicUrl: signed.publicUrl,
                    expiresIn: signed.expiresIn,
                },
            };
        }

        const fileKey = `${subFolder}/${timestamp}-${uuid}-${cleanName}`;
        const presigned = this.storageService.generatePresignedUploadUrl(
            fileKey,
            dto.contentType,
            900,
        );

        return {
            success: true,
            data: {
                provider: 'r2' as const,
                method: 'PUT' as const,
                mediaType: routing.mediaType,
                ...presigned,
            },
        };
    }

    async deleteMedia(dto: DeleteMediaDto) {
        if (dto.url?.trim()) {
            const targetUrl = dto.url.trim();
            if (this.cloudinaryService.isCloudinaryUrl(targetUrl)) {
                const deleted = await this.cloudinaryService.deleteByUrl(targetUrl);
                return {
                    success: true,
                    data: { deleted, provider: 'cloudinary' as const },
                };
            }

            let key: string | null = null;
            try {
                key = new URL(targetUrl).pathname.replace(/^\/+/, '');
            } catch {
                key = null;
            }
            if (!key) {
                throw new BadRequestException('Invalid media URL');
            }
            const deleted = await this.storageService.deleteFile(key);
            return {
                success: true,
                data: { deleted, provider: 'r2' as const },
            };
        }

        if (dto.provider && dto.key?.trim()) {
            if (dto.provider === 'cloudinary') {
                const deleted = await this.cloudinaryService.deleteAsset(
                    dto.key.trim(),
                    dto.resourceType ?? 'image',
                );
                return {
                    success: true,
                    data: { deleted, provider: 'cloudinary' as const },
                };
            }
            const deleted = await this.storageService.deleteFile(dto.key.trim());
            return {
                success: true,
                data: { deleted, provider: 'r2' as const },
            };
        }

        throw new BadRequestException(
            'Either url or both provider and key are required',
        );
    }
}
