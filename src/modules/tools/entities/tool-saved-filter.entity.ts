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

export const ToolSavedFilterType = {
    ALLOTMENT_MAPPING: 'allotment_mapping',
    RANK_SCAN: 'rank_scan',
    SEAT_INCREASES: 'seat_increases',
} as const;
export type ToolSavedFilterType =
    (typeof ToolSavedFilterType)[keyof typeof ToolSavedFilterType];

@Entity('tool_saved_filters')
@Index('IDX_tool_saved_filters_user_type', ['userId', 'toolType'])
export class ToolSavedFilter {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    userId!: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @Column({ type: 'varchar', length: 40 })
    toolType!: ToolSavedFilterType;

    @Column({ type: 'varchar', length: 120 })
    name!: string;

    @Column({ type: 'jsonb', default: () => "'{}'" })
    filters!: Record<string, unknown>;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
