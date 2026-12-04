import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { UserDevicesService } from './user-devices.service.js';
import { DataSource } from 'typeorm';
import { RedisService } from '../../redis/redis.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../notifications/constants/notification.constants.js';
import { vi, describe, beforeEach, it, expect } from 'vitest';

describe('UserDevicesService', () => {
  let service: UserDevicesService;
  let dataSourceMock: Record<string, ReturnType<typeof vi.fn>>;
  let redisServiceMock: Record<string, ReturnType<typeof vi.fn>>;
  let notificationsServiceMock: { createSystemNotification: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    dataSourceMock = {
      transaction: vi.fn(),
      getRepository: vi.fn(),
    };
    redisServiceMock = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn(),
      deletePattern: vi.fn(),
    };
    notificationsServiceMock = {
      createSystemNotification: vi.fn().mockResolvedValue({ id: 'notif-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserDevicesService,
        { provide: DataSource, useValue: dataSourceMock },
        { provide: RedisService, useValue: redisServiceMock },
        { provide: NotificationsService, useValue: notificationsServiceMock },
      ],
    }).compile();

    service = module.get<UserDevicesService>(UserDevicesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates DEVICE_ADDED notification when registering a new device', async () => {
    const userRepo = { findOne: vi.fn().mockResolvedValue({ id: 'user-1' }) };
    const deviceRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d) => d),
      save: vi.fn(async (d) => ({ id: 'dev-row-1', ...d })),
    };

    dataSourceMock.transaction.mockImplementationOnce(async (cb) =>
      cb({
        getRepository: (entity: { name: string }) =>
          entity.name === 'User' ? userRepo : deviceRepo,
      }),
    );

    await service.registerDevice({
      userId: 'user-1',
      deviceId: 'dev-1',
      deviceName: 'Pixel 9',
      platform: 'android',
    });

    expect(notificationsServiceMock.createSystemNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.DEVICE_ADDED,
        targetUserId: 'user-1',
        actorDeviceId: 'dev-1',
      }),
    );
  });

  it('creates DEVICE_LIMIT_BLOCKED notification when 4th device is blocked', async () => {
    const userRepo = { findOne: vi.fn().mockResolvedValue({ id: 'user-1' }) };
    const deviceRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(3),
    };

    dataSourceMock.transaction.mockImplementationOnce(async (cb) =>
      cb({
        getRepository: (entity: { name: string }) =>
          entity.name === 'User' ? userRepo : deviceRepo,
      }),
    );

    await expect(
      service.registerDevice({
        userId: 'user-1',
        deviceId: 'dev-4',
        deviceName: 'Chrome',
        platform: 'web',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(notificationsServiceMock.createSystemNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.DEVICE_LIMIT_BLOCKED,
        targetUserId: 'user-1',
        actorDeviceId: 'dev-4',
      }),
    );
  });

  it('creates DEVICE_REMOVED notification when logging out a device', async () => {
    const deviceRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'dev-row-1',
        deviceName: 'Pixel 9',
        platform: 'android',
      }),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    dataSourceMock.getRepository.mockReturnValue(deviceRepo);

    const loggedOut = await service.logoutDevice('user-1', 'dev-1');
    expect(loggedOut).toBe(true);
    expect(notificationsServiceMock.createSystemNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.DEVICE_REMOVED,
        targetUserId: 'user-1',
        actorDeviceId: 'dev-1',
      }),
    );
  });
});
