import { Module } from '@nestjs/common';
import { UserDevicesService } from './user-devices.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { UserDevice } from './entities/user-device.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserDevice]), NotificationsModule],
  providers: [UserDevicesService],
  exports: [UserDevicesService],
})
export class UserDevicesModule { }