import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Notification } from './notification.entity.js';

@Entity('user_notification_reads')
@Index('UQ_user_notification_reads_user_notif', ['userId', 'notificationId'], {
    unique: true,
})
export class UserNotificationRead {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    userId!: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @Column({ type: 'uuid' })
    @Index()
    notificationId!: string;

    @ManyToOne(() => Notification, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'notificationId' })
    notification!: Notification;

    @CreateDateColumn()
    readAt!: Date;
}
