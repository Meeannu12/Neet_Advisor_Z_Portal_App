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
import { Course } from '../../courses/entities/course.entity.js';
import type {
    NotificationSource,
    NotificationType,
} from '../constants/notification.constants.js';

@Entity('notifications')
export class Notification {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 20 })
    @Index()
    source!: NotificationSource;

    @Column({ type: 'varchar', length: 150, nullable: true, unique: true })
    @Index({ unique: true })
    externalId!: string | null;

    @Column({ type: 'varchar', length: 40 })
    @Index()
    type!: NotificationType;

    @Column({ type: 'varchar', length: 200 })
    title!: string;

    @Column({ type: 'text' })
    message!: string;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    targetUserId!: string | null;

    @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'targetUserId' })
    targetUser!: User | null;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    courseId!: string | null;

    @ManyToOne(() => Course, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'courseId' })
    course!: Course | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    @Index()
    targetState!: string | null;

    @Column({ type: 'varchar', length: 150, nullable: true })
    actorDeviceId!: string | null;

    @Column({ type: 'jsonb', nullable: true })
    metadata!: Record<string, unknown> | null;

    @CreateDateColumn()
    @Index()
    createdAt!: Date;
}
