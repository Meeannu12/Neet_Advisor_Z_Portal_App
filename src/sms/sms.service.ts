import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export const DEFAULT_OTP_MESSAGE_TEMPLATE =
    '{otp} is the OTP to login to the NEET ADVISOR E-Panel. OTP is valid for 10 minutes. To prevent fraud, do not share it with anyone.\nRegards,\nNEET ADVISOR';

const GATEWAY_ERROR_PATTERN =
    /\b(error|failed|invalid|unauthorized|rejected|insufficient)\b/i;

@Injectable()
export class SmsService {
    private readonly logger = new Logger(SmsService.name);
    private readonly otpUrl: string;
    private readonly otpUser: string;
    private readonly otpPassword: string;
    private readonly senderId: string;
    private readonly entityId: string;
    private readonly tempId: string;
    private readonly messageTemplate: string;
    private readonly isProduction: boolean;

    constructor(private readonly configService: ConfigService) {
        this.otpUrl =
            this.configService.get<string>('OTP_URL')?.trim() || '';
        this.otpUser =
            this.configService.get<string>('OTP_USER')?.trim() || '';
        this.otpPassword =
            this.configService.get<string>('OTP_PASSWORD')?.trim() || '';
        this.senderId =
            this.configService.get<string>('OTP_SENDER_ID')?.trim() || '';
        this.entityId =
            this.configService.get<string>('OTP_ENTITY_ID')?.trim() || '';
        this.tempId =
            this.configService.get<string>('OTP_TEMP_ID')?.trim() || '';
        this.messageTemplate =
            this.configService.get<string>('OTP_MESSAGE_TEMPLATE')?.trim() ||
            DEFAULT_OTP_MESSAGE_TEMPLATE;
        this.isProduction =
            this.configService.get<string>('NODE_ENV') === 'production';
    }

    isConfigured(): boolean {
        return Boolean(
            this.otpUrl &&
                this.otpUser &&
                this.otpPassword &&
                this.senderId &&
                this.entityId &&
                this.tempId,
        );
    }

    formatMobileNumber(phoneNumber: string): string {
        const cleaned = phoneNumber.replace(/[\s\-()]/g, '').trim();

        if (/^\d{10}$/.test(cleaned)) {
            return `+91${cleaned}`;
        }

        if (/^91\d{10}$/.test(cleaned)) {
            return `+${cleaned}`;
        }

        return cleaned;
    }

    buildOtpMessage(otp: string): string {
        const normalizedTemplate = this.messageTemplate.replace(/\\n/g, '\n');

        if (!/\{otp\}|\{#var#\}/i.test(normalizedTemplate)) {
            throw new Error(
                'OTP_MESSAGE_TEMPLATE must include {otp} or {#var#} placeholder',
            );
        }

        return normalizedTemplate.replace(/\{otp\}|\{#var#\}/gi, otp);
    }

    async sendOtp(phoneNumber: string, otp: string): Promise<boolean> {
        const mobiles = this.formatMobileNumber(phoneNumber);

        if (!this.isConfigured()) {
            if (this.isProduction) {
                throw new Error('OTP SMS configuration is missing');
            }

            this.logger.warn(
                `[MOCK SMS] OTP provider not configured; skipping real SMS for ${mobiles}`,
            );
            return true;
        }

        const sms = this.buildOtpMessage(otp);

        try {
            const response = await axios.post(this.otpUrl, null, {
                params: {
                    user: this.otpUser,
                    password: this.otpPassword,
                    senderid: this.senderId,
                    mobiles,
                    sms,
                    entityid: this.entityId,
                    tempid: this.tempId,
                },
                timeout: 10000,
            });

            const bodyText =
                typeof response.data === 'string'
                    ? response.data.trim()
                    : JSON.stringify(response.data ?? '');

            if (GATEWAY_ERROR_PATTERN.test(bodyText)) {
                throw new Error(`SMS gateway rejected request: ${bodyText}`);
            }

            this.logger.log(`OTP SMS dispatched to ${mobiles}`);
            return true;
        } catch (error) {
            const message =
                error instanceof Error ? error.message : 'Unknown SMS error';
            this.logger.error(`Failed to send OTP SMS to ${mobiles}: ${message}`);
            throw new Error('Failed to send OTP via SMS provider', {
                cause: error,
            });
        }
    }
}
