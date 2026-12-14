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

@Entity('counselling_announcements')
export class CounsellingAnnouncement {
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
    summary!: string | null;

    @Column({ type: 'varchar', length: 80, nullable: true })
    @Index()
    category!: string | null;

    @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
    @Index()
    publishedAt!: Date;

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
