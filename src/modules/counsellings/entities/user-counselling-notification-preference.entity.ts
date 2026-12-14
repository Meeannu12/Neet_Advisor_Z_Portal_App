import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { CounsellingType } from '../../counselling-types/entities/counselling-type.entity.js';

@Entity('user_counselling_notification_preferences')
@Index(
    'UQ_user_counselling_notif_pref_user_ct',
    ['userId', 'counsellingTypeId'],
    { unique: true },
)
export class UserCounsellingNotificationPreference {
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
    counsellingTypeId!: string;

    @ManyToOne(() => CounsellingType, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'counsellingTypeId' })
    counsellingType!: CounsellingType;

    @Column({ type: 'boolean', default: true })
    nerdUpdates!: boolean;

    @Column({ type: 'boolean', default: true })
    announcements!: boolean;

    @Column({ type: 'boolean', default: true })
    eventReminders!: boolean;

    @Column({ type: 'boolean', default: true })
    videos!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
