import { HttpException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { RedisService } from '../../redis/redis.service.js';
import { SmsService } from '../../sms/sms.service.js';
import { ContactRequestsService } from '../contact-requests/contact-requests.service.js';
import { MailService } from '../../mail/mail.service.js';
import { UserDevicesService } from '../user-devices/user-devices.service.js';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { vi, describe, beforeEach, it, expect } from 'vitest';

describe('AuthService', () => {
  let service: AuthService;
  let userRepositoryMock: { findOne: ReturnType<typeof vi.fn> };
  let redisServiceMock: {
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    increment: ReturnType<typeof vi.fn>;
  };
  let smsServiceMock: { sendOtp: ReturnType<typeof vi.fn> };
  let userDevicesServiceMock: {
    registerDevice: ReturnType<typeof vi.fn>;
    saveRefreshToken: ReturnType<typeof vi.fn>;
    rotateRefreshToken: ReturnType<typeof vi.fn>;
  };
  let jwtServiceMock: {
    signAsync: ReturnType<typeof vi.fn>;
    verifyAsync: ReturnType<typeof vi.fn>;
  };
  let configServiceMock: {
    get: ReturnType<typeof vi.fn>;
    getOrThrow: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    userRepositoryMock = {
      findOne: vi.fn(),
    };
    redisServiceMock = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      increment: vi.fn().mockResolvedValue(1),
    };
    smsServiceMock = {
      sendOtp: vi.fn().mockResolvedValue(undefined),
    };
    userDevicesServiceMock = {
      registerDevice: vi.fn().mockResolvedValue({
        id: 'dev-row-1',
        deviceId: 'device-1',
        deviceName: 'Pixel',
        platform: 'android',
      }),
      saveRefreshToken: vi.fn().mockResolvedValue(undefined),
      rotateRefreshToken: vi.fn(),
    };
    jwtServiceMock = {
      signAsync: vi
        .fn()
        .mockResolvedValueOnce('access-token-123')
        .mockResolvedValueOnce('refresh-token-456'),
      verifyAsync: vi.fn(),
    };
    configServiceMock = {
      get: vi.fn(),
      getOrThrow: vi.fn().mockReturnValue('test-jwt-secret'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepositoryMock,
        },
        {
          provide: RedisService,
          useValue: redisServiceMock,
        },
        {
          provide: SmsService,
          useValue: smsServiceMock,
        },
        {
          provide: ContactRequestsService,
          useValue: {
            createRequest: vi.fn(),
          },
        },
        {
          provide: MailService,
          useValue: {
            sendNewContactRequest: vi.fn(),
          },
        },
        {
          provide: UserDevicesService,
          useValue: userDevicesServiceMock,
        },
        {
          provide: JwtService,
          useValue: jwtServiceMock,
        },
        {
          provide: ConfigService,
          useValue: configServiceMock,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('grants login for test number 9999999999 with OTP 123456 when active user exists in DB', async () => {
    userRepositoryMock.findOne.mockResolvedValueOnce({
      id: 'user-test-1',
      name: 'Test Reviewer',
      number: '9999999999',
      role: 'user',
      isActive: true,
    });

    const result = await service.verifyOtp('9999999999', '123456', {
      deviceId: 'device-1',
      deviceName: 'Pixel',
      platform: 'android',
    });

    expect(userRepositoryMock.findOne).toHaveBeenCalledWith({
      where: { number: '9999999999' },
    });
    expect(result.success).toBe(true);
    expect(result.user.id).toBe('user-test-1');
    expect(result.tokens.accessToken).toBe('access-token-123');
    expect(result.tokens.refreshToken).toBe('refresh-token-456');
  });

  it('rejects test number login when user does not exist in DB', async () => {
    userRepositoryMock.findOne.mockResolvedValueOnce(null);

    await expect(
      service.verifyOtp('9999999999', '123456', {
        deviceId: 'device-1',
        platform: 'android',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects test number login when wrong OTP is provided and locks after 5 attempts', async () => {
    userRepositoryMock.findOne.mockResolvedValue({
      id: 'user-test-1',
      name: 'Test Reviewer',
      number: '9999999999',
      role: 'user',
      isActive: true,
    });

    await expect(
      service.verifyOtp('9999999999', '000000', {
        deviceId: 'device-1',
        platform: 'android',
      }),
    ).rejects.toThrow(UnauthorizedException);

    redisServiceMock.get.mockResolvedValueOnce('5');
    await expect(
      service.verifyOtp('9999999999', '123456', {
        deviceId: 'device-1',
        platform: 'android',
      }),
    ).rejects.toThrow(HttpException);
  });

  it('does not bypass Redis OTP check when TEST_AUTH_ENABLED is false', async () => {
    configServiceMock.get.mockImplementation((key: string) =>
      key === 'TEST_AUTH_ENABLED' ? 'false' : undefined,
    );
    userRepositoryMock.findOne.mockResolvedValueOnce({
      id: 'user-test-1',
      name: 'Test Reviewer',
      number: '9999999999',
      role: 'user',
      isActive: true,
    });

    await expect(
      service.verifyOtp('9999999999', '123456', {
        deviceId: 'device-1',
        platform: 'android',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('skips external SMS sending on sendOtp for active test number 9999999999', async () => {
    userRepositoryMock.findOne.mockResolvedValueOnce({
      id: 'user-test-1',
      name: 'Test Reviewer',
      number: '9999999999',
      role: 'user',
      isActive: true,
    });

    const res = await service.sendOtp('9999999999');

    expect(smsServiceMock.sendOtp).not.toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.otp).toBe('123456');
  });
});
