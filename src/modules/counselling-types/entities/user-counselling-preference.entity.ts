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
import { CounsellingType } from './counselling-type.entity.js';
import type {
    CandidateCategory,
    RankType,
} from '../../colleges/constants/counselling.constants.js';

@Entity('user_counselling_preferences')
@Index(
    'UQ_user_counselling_preferences_user_ct',
    ['userId', 'counsellingTypeId'],
    { unique: true },
)
export class UserCounsellingPreference {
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

    @Column({ type: 'varchar', length: 50, nullable: true })
    session!: string | null;

    @Column({ type: 'int', nullable: true })
    rankValue!: number | null;

    @Column({ type: 'varchar', length: 20, default: 'AIR' })
    rankType!: RankType;

    @Column({ type: 'jsonb', default: () => "'[]'" })
    courses!: string[];

    @Column({ type: 'jsonb', default: () => "'[]'" })
    instituteTypes!: string[];

    @Column({ type: 'jsonb', default: () => "'[]'" })
    instituteStates!: string[];

    @Column({ type: 'jsonb', default: () => "'[]'" })
    quotas!: string[];

    @Column({ type: 'varchar', length: 20, nullable: true })
    candidateCategory!: CandidateCategory | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
