import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { describe, beforeEach, it, expect } from 'vitest';
import { CloudinaryService } from './cloudinary.service.js';

describe('CloudinaryService', () => {
    let service: CloudinaryService;

    beforeEach(() => {
        const configMock = {
            get: (key: string) => {
                const map: Record<string, string> = {
                    CLOUDINARY_CLOUD_NAME: 'demo-cloud',
                    CLOUDINARY_API_KEY: '123456789',
                    CLOUDINARY_API_SECRET: 'super-secret',
                    CLOUDINARY_BASE_FOLDER: 'neet-advisor',
                };
                return map[key];
            },
        } as unknown as ConfigService;

        service = new CloudinaryService(configMock);
    });

    it('generates deterministic signed upload form parameters and public URL', () => {
        const result = service.generateSignedUploadParams(
            'thumbnails',
            '1732612000-uuid-thumb',
            'image',
            'png',
        );

        expect(result.uploadUrl).toBe(
            'https://api.cloudinary.com/v1_1/demo-cloud/image/upload',
        );
        expect(result.folder).toBe('neet-advisor/thumbnails');
        expect(result.publicId).toBe(
            'neet-advisor/thumbnails/1732612000-uuid-thumb',
        );
        expect(result.publicUrl).toBe(
            'https://res.cloudinary.com/demo-cloud/image/upload/neet-advisor/thumbnails/1732612000-uuid-thumb.png',
        );
        expect(result.formFields.api_key).toBe('123456789');
        expect(result.formFields.signature).toMatch(/^[a-f0-9]{40}$/);
    });

    it('extracts publicId and resourceType from versioned and unversioned Cloudinary URLs', () => {
        expect(
            service.extractAssetFromUrl(
                'https://res.cloudinary.com/demo-cloud/image/upload/v1732612000/neet-advisor/thumbnails/cover.jpg',
            ),
        ).toEqual({
            publicId: 'neet-advisor/thumbnails/cover',
            resourceType: 'image',
        });

        expect(
            service.extractAssetFromUrl(
                'https://res.cloudinary.com/demo-cloud/raw/upload/neet-advisor/docs/notice.pdf',
            ),
        ).toEqual({
            publicId: 'neet-advisor/docs/notice.pdf',
            resourceType: 'raw',
        });

        expect(
            service.extractAssetFromUrl('https://pub-abc.r2.dev/videos/123.mp4'),
        ).toBeNull();
    });

    it('throws BadRequestException when Cloudinary credentials are missing', () => {
        const unconfigured = new CloudinaryService({
            get: () => '',
        } as unknown as ConfigService);

        expect(() =>
            unconfigured.generateSignedUploadParams('images', 'sample'),
        ).toThrow(BadRequestException);
    });
});
