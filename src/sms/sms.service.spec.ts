import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_OTP_MESSAGE_TEMPLATE, SmsService } from './sms.service.js';

describe('SmsService', () => {
    const createService = async (envMap: Record<string, string | undefined>) => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SmsService,
                {
                    provide: ConfigService,
                    useValue: {
                        get: vi.fn((key: string) => envMap[key]),
                    },
                },
            ],
        }).compile();

        return module.get<SmsService>(SmsService);
    };

    const configuredEnv = {
        NODE_ENV: 'production',
        OTP_URL: 'https://www.proactivesms.in/sendsms.jsp',
        OTP_USER: 'babatrdn',
        OTP_PASSWORD: 'secret-password',
        OTP_SENDER_ID: 'NEETMH',
        OTP_ENTITY_ID: '1701159975284905654',
        OTP_TEMP_ID: '1707172008529594178',
    };

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('sends POST request to ProactiveSMS with query params, +91 normalization, and DLT message', async () => {
        const postSpy = vi
            .spyOn(axios, 'post')
            .mockResolvedValueOnce({ status: 200, data: 'Sent.' });
        const service = await createService(configuredEnv);

        const ok = await service.sendOtp('7011920579', '654321');

        expect(ok).toBe(true);
        expect(postSpy).toHaveBeenCalledWith(
            'https://www.proactivesms.in/sendsms.jsp',
            null,
            expect.objectContaining({
                timeout: 10000,
                params: {
                    user: 'babatrdn',
                    password: 'secret-password',
                    senderid: 'NEETMH',
                    mobiles: '+917011920579',
                    sms: DEFAULT_OTP_MESSAGE_TEMPLATE.replace('{otp}', '654321'),
                    entityid: '1701159975284905654',
                    tempid: '1707172008529594178',
                },
            }),
        );
    });

    it('preserves existing +countryCode on mobile numbers and replaces escaped newlines in custom template', async () => {
        const postSpy = vi
            .spyOn(axios, 'post')
            .mockResolvedValueOnce({ status: 200, data: '1720085295' });
        const service = await createService({
            ...configuredEnv,
            OTP_MESSAGE_TEMPLATE: 'OTP {#var#}\\nNEET ADVISOR',
        });

        await service.sendOtp('+917011920579', '112233');

        expect(postSpy).toHaveBeenCalledWith(
            'https://www.proactivesms.in/sendsms.jsp',
            null,
            expect.objectContaining({
                params: expect.objectContaining({
                    mobiles: '+917011920579',
                    sms: 'OTP 112233\nNEET ADVISOR',
                }),
            }),
        );
    });

    it('throws error when ProactiveSMS returns an error payload on HTTP 200', async () => {
        vi.spyOn(axios, 'post').mockResolvedValueOnce({
            status: 200,
            data: 'Invalid user or password',
        });
        const service = await createService(configuredEnv);

        await expect(service.sendOtp('7011920579', '123456')).rejects.toThrow(
            'Failed to send OTP via SMS provider',
        );
    });

    it('throws in production when OTP config is missing, but falls back to mock in development', async () => {
        const prodService = await createService({ NODE_ENV: 'production' });
        await expect(prodService.sendOtp('7011920579', '123456')).rejects.toThrow(
            'OTP SMS configuration is missing',
        );

        const devService = await createService({ NODE_ENV: 'development' });
        const postSpy = vi.spyOn(axios, 'post');
        await expect(devService.sendOtp('7011920579', '123456')).resolves.toBe(
            true,
        );
        expect(postSpy).not.toHaveBeenCalled();
    });
});
