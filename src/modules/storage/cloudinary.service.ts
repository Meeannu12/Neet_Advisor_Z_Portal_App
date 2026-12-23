import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import axios from 'axios';

export type CloudinaryResourceType = 'image' | 'video' | 'raw' | 'auto';

export interface CloudinarySignedUploadResult {
    uploadUrl: string;
    publicId: string;
    folder: string;
    publicUrl: string;
    expiresIn: number;
    formFields: {
        api_key: string;
        timestamp: string;
        signature: string;
        folder: string;
        public_id: string;
    };
}

export interface CloudinaryUploadResult {
    publicId: string;
    url: string;
    secureUrl: string;
    resourceType: string;
    format?: string;
    bytes?: number;
}

@Injectable()
export class CloudinaryService {
    private readonly logger = new Logger(CloudinaryService.name);

    private readonly cloudName: string;
    private readonly apiKey: string;
    private readonly apiSecret: string;
    private readonly baseFolder: string;

    constructor(private readonly configService: ConfigService) {
        this.cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME') || '';
        this.apiKey = this.configService.get<string>('CLOUDINARY_API_KEY') || '';
        this.apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET') || '';
        this.baseFolder =
            (this.configService.get<string>('CLOUDINARY_BASE_FOLDER') || 'neet-advisor')
                .replace(/^\/+|\/+$/g, '') || 'neet-advisor';
    }

    isConfigured(): boolean {
        return Boolean(this.cloudName && this.apiKey && this.apiSecret);
    }

    private assertConfigured(): void {
        if (!this.isConfigured()) {
            throw new BadRequestException(
                'Cloudinary is not configured (set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)',
            );
        }
    }

    resolveFolder(subFolder: string): string {
        const cleanSub = subFolder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '');
        return cleanSub ? `${this.baseFolder}/${cleanSub}` : this.baseFolder;
    }

    /**
     * Computes Cloudinary SHA-1 request signature over alphabetically sorted params.
     */
    buildSignature(params: Record<string, string | number>): string {
        const paramString = Object.keys(params)
            .filter(
                (key) =>
                    params[key] !== undefined &&
                    params[key] !== null &&
                    String(params[key]) !== '',
            )
            .sort()
            .map((key) => `${key}=${params[key]}`)
            .join('&');

        return createHash('sha1')
            .update(`${paramString}${this.apiSecret}`)
            .digest('hex');
    }

    /**
     * Generates signed direct-upload form parameters for client-to-Cloudinary POST uploads.
     */
    generateSignedUploadParams(
        subFolder: string,
        publicId: string,
        resourceType: CloudinaryResourceType = 'image',
        extension?: string,
    ): CloudinarySignedUploadResult {
        this.assertConfigured();

        const folder = this.resolveFolder(subFolder);
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = this.buildSignature({
            folder,
            public_id: publicId,
            timestamp,
        });

        const uploadUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/upload`;
        const suffix = extension ? `.${extension.replace(/^\./, '')}` : '';
        const fullKey = `${folder}/${publicId}`;
        const publicUrl = `https://res.cloudinary.com/${this.cloudName}/${resourceType}/upload/${fullKey}${suffix}`;

        return {
            uploadUrl,
            publicId: fullKey,
            folder,
            publicUrl,
            expiresIn: 3600,
            formFields: {
                api_key: this.apiKey,
                timestamp: String(timestamp),
                signature,
                folder,
                public_id: publicId,
            },
        };
    }

    /**
     * Uploads an image/media buffer directly from server to Cloudinary.
     */
    async uploadBuffer(
        buffer: Buffer,
        subFolder: string,
        publicId: string,
        contentType: string,
        originalName: string,
        resourceType: CloudinaryResourceType = 'image',
    ): Promise<CloudinaryUploadResult> {
        this.assertConfigured();

        const signed = this.generateSignedUploadParams(
            subFolder,
            publicId,
            resourceType,
        );

        const formData = new FormData();
        const blob = new Blob([Uint8Array.from(buffer)], { type: contentType });
        formData.append('file', blob, originalName);
        formData.append('api_key', signed.formFields.api_key);
        formData.append('timestamp', signed.formFields.timestamp);
        formData.append('signature', signed.formFields.signature);
        formData.append('folder', signed.formFields.folder);
        formData.append('public_id', signed.formFields.public_id);

        const response = await axios.post<{
            public_id: string;
            url: string;
            secure_url: string;
            resource_type: string;
            format?: string;
            bytes?: number;
        }>(signed.uploadUrl, formData);

        return {
            publicId: response.data.public_id,
            url: response.data.url,
            secureUrl: response.data.secure_url,
            resourceType: response.data.resource_type,
            format: response.data.format,
            bytes: response.data.bytes,
        };
    }

    isCloudinaryUrl(url: string): boolean {
        try {
            const parsed = new URL(url);
            return (
                parsed.hostname === 'res.cloudinary.com' ||
                parsed.hostname.endsWith('.cloudinary.com')
            );
        } catch {
            return false;
        }
    }

    extractAssetFromUrl(
        url: string,
    ): { publicId: string; resourceType: CloudinaryResourceType } | null {
        if (!this.isCloudinaryUrl(url)) {
            return null;
        }

        try {
            const parsed = new URL(url);
            const parts = parsed.pathname.split('/').filter(Boolean);
            const uploadIdx = parts.indexOf('upload');
            if (uploadIdx === -1 || uploadIdx + 1 >= parts.length) {
                return null;
            }

            const rawResourceType = parts[uploadIdx - 1];
            const resourceType: CloudinaryResourceType =
                rawResourceType === 'video' || rawResourceType === 'raw'
                    ? rawResourceType
                    : 'image';

            const afterUpload = parts.slice(uploadIdx + 1);
            const firstNonTransformIdx = afterUpload.findIndex((seg) => /^v\d+$/.test(seg));
            const assetSegments =
                firstNonTransformIdx >= 0
                    ? afterUpload.slice(firstNonTransformIdx + 1)
                    : afterUpload;

            if (assetSegments.length === 0) {
                return null;
            }

            const joined = decodeURIComponent(assetSegments.join('/'));
            const publicId =
                resourceType === 'raw'
                    ? joined
                    : joined.replace(/\.[a-zA-Z0-9]+$/, '');

            return publicId ? { publicId, resourceType } : null;
        } catch {
            return null;
        }
    }

    async deleteAsset(
        publicId: string,
        resourceType: CloudinaryResourceType = 'image',
    ): Promise<boolean> {
        if (!this.isConfigured()) {
            this.logger.warn(
                `Skipping Cloudinary delete for ${publicId}: credentials not configured`,
            );
            return false;
        }

        try {
            const timestamp = Math.floor(Date.now() / 1000);
            const signature = this.buildSignature({
                public_id: publicId,
                timestamp,
            });

            const destroyUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/destroy`;
            const body = new URLSearchParams({
                public_id: publicId,
                api_key: this.apiKey,
                timestamp: String(timestamp),
                signature,
            });

            await axios.post(destroyUrl, body.toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            });
            return true;
        } catch (error) {
            this.logger.error(
                `Failed to delete file from Cloudinary: ${publicId}`,
                error instanceof Error ? error.message : String(error),
            );
            return false;
        }
    }

    async deleteByUrl(url: string): Promise<boolean> {
        const asset = this.extractAssetFromUrl(url);
        if (!asset) {
            return false;
        }
        return this.deleteAsset(asset.publicId, asset.resourceType);
    }
}
