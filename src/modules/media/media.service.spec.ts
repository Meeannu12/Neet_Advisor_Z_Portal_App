import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaService } from './media.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CloudinaryService } from '../storage/cloudinary.service.js';

describe('MediaService', () => {
    let service: MediaService;
    let storageMock: Record<string, ReturnType<typeof vi.fn>>;
    let cloudinaryMock: Record<string, ReturnType<typeof vi.fn>>;

    beforeEach(async () => {
        storageMock = {
            uploadBuffer: vi
                .fn()
                .mockResolvedValue('https://pub-demo.r2.dev/documents/sample.pdf'),
            generatePresignedUploadUrl: vi.fn().mockImplementation((key) => ({
                uploadUrl: `https://bucket.acc.r2.cloudflarestorage.com/${key}?sig=1`,
                fileKey: key,
                publicUrl: `https://pub-demo.r2.dev/${key}`,
                expiresIn: 900,
            })),
            deleteFile: vi.fn().mockResolvedValue(true),
        };

        cloudinaryMock = {
            uploadBuffer: vi.fn().mockResolvedValue({
                publicId: 'neet-advisor/images/thumb-1',
                url: 'http://res.cloudinary.com/demo/image/upload/neet-advisor/images/thumb-1.png',
                secureUrl:
                    'https://res.cloudinary.com/demo/image/upload/neet-advisor/images/thumb-1.png',
                resourceType: 'image',
            }),
            generateSignedUploadParams: vi
                .fn()
                .mockImplementation((folder, publicId, _resType, ext) => ({
                    uploadUrl:
                        'https://api.cloudinary.com/v1_1/demo/image/upload',
                    folder: `neet-advisor/${folder}`,
                    publicId: `neet-advisor/${folder}/${publicId}`,
                    publicUrl: `https://res.cloudinary.com/demo/image/upload/neet-advisor/${folder}/${publicId}.${ext || 'png'}`,
                    expiresIn: 3600,
                    formFields: {
                        api_key: '123',
                        timestamp: '1732612000',
                        signature: 'abc',
                        folder: `neet-advisor/${folder}`,
                        public_id: publicId,
                    },
                })),
            isCloudinaryUrl: vi.fn((url: string) =>
                url.includes('res.cloudinary.com'),
            ),
            deleteByUrl: vi.fn().mockResolvedValue(true),
            deleteAsset: vi.fn().mockResolvedValue(true),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MediaService,
                { provide: StorageService, useValue: storageMock },
                { provide: CloudinaryService, useValue: cloudinaryMock },
            ],
        }).compile();

        service = module.get<MediaService>(MediaService);
    });

    it('routes images to Cloudinary and videos/PDFs/heavy docs to Cloudflare R2', async () => {
        const imgResult = await service.uploadFile(
            {
                originalname: 'banner.png',
                mimetype: 'image/png',
                size: 120_000,
                buffer: Buffer.from('png'),
            } as Express.Multer.File,
            'thumbnails',
        );
        expect(imgResult.data.provider).toBe('cloudinary');
        expect(imgResult.data.mediaType).toBe('image');
        expect(cloudinaryMock.uploadBuffer).toHaveBeenCalledTimes(1);
        expect(storageMock.uploadBuffer).not.toHaveBeenCalled();

        const pdfResult = await service.uploadFile({
            originalname: 'prospectus.pdf',
            mimetype: 'application/pdf',
            size: 2_500_000,
            buffer: Buffer.from('pdf'),
        } as Express.Multer.File);
        expect(pdfResult.data.provider).toBe('r2');
        expect(pdfResult.data.mediaType).toBe('pdf');
        expect(storageMock.uploadBuffer).toHaveBeenCalledTimes(1);

        const videoUrlRes = service.generateUploadUrl({
            fileName: 'lecture.mp4',
            contentType: 'video/mp4',
        });
        expect(videoUrlRes.data.provider).toBe('r2');
        expect(videoUrlRes.data.method).toBe('PUT');
        expect(videoUrlRes.data.mediaType).toBe('video');

        const thumbUrlRes = service.generateUploadUrl({
            fileName: 'cover.webp',
            contentType: 'image/webp',
            folder: 'thumbnails',
        });
        expect(thumbUrlRes.data.provider).toBe('cloudinary');
        expect(thumbUrlRes.data.method).toBe('POST');
    });

    it('rejects unsupported file types and oversized images', async () => {
        await expect(
            service.uploadFile({
                originalname: 'script.sh',
                mimetype: 'application/x-sh',
                size: 500,
                buffer: Buffer.from('#!/bin/sh'),
            } as Express.Multer.File),
        ).rejects.toThrow(BadRequestException);

        await expect(
            service.uploadFile({
                originalname: 'huge.png',
                mimetype: 'image/png',
                size: 12 * 1024 * 1024,
                buffer: Buffer.alloc(10),
            } as Express.Multer.File),
        ).rejects.toThrow(BadRequestException);
    });

    it('deletes media from the matching provider based on URL or explicit provider', async () => {
        const cDel = await service.deleteMedia({
            url: 'https://res.cloudinary.com/demo/image/upload/v1/neet-advisor/images/thumb.png',
        });
        expect(cDel.data).toEqual({ deleted: true, provider: 'cloudinary' });
        expect(cloudinaryMock.deleteByUrl).toHaveBeenCalledTimes(1);

        const r2Del = await service.deleteMedia({
            url: 'https://pub-demo.r2.dev/documents/123-prospectus.pdf',
        });
        expect(r2Del.data).toEqual({ deleted: true, provider: 'r2' });
        expect(storageMock.deleteFile).toHaveBeenCalledWith(
            'documents/123-prospectus.pdf',
        );
    });
});
