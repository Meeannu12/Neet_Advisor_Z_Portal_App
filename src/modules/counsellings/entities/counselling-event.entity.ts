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
import { CounsellingType } from '../../counselling-types/entities/counselling-type.entity.js';

export const CounsellingEventStatus = {
    UPCOMING: 'upcoming',
    LIVE: 'live',
    ENDED: 'ended',
    ON_HOLD: 'on_hold',
} as const;
export type CounsellingEventStatus =
    (typeof CounsellingEventStatus)[keyof typeof CounsellingEventStatus];

@Entity('counselling_events')
export class CounsellingEvent {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    counsellingTypeId!: string;

    @ManyToOne(() => CounsellingType, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'counsellingTypeId' })
    counsellingType!: CounsellingType;

    @Column({ type: 'varchar', length: 255 })
    title!: string;

    @Column({ type: 'text', nullable: true })
    description!: string | null;

    @Column({ type: 'timestamptz' })
    @Index()
    startAt!: Date;

    @Column({ type: 'timestamptz', nullable: true })
    endAt!: Date | null;

    @Column({ type: 'varchar', length: 20, default: CounsellingEventStatus.UPCOMING })
    @Index()
    status!: CounsellingEventStatus;

    @Column({ type: 'varchar', length: 60, nullable: true })
    eventType!: string | null;

    @Column({ type: 'varchar', length: 60, nullable: true })
    roundLabel!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    officialUrl!: string | null;

    @Column({ type: 'boolean', default: true })
    @Index()
    isActive!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
