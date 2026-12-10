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
import { ChoiceList } from './choice-list.entity.js';

@Entity('choice_list_filter_presets')
@Index(
    'UQ_choice_list_filter_presets_user_list',
    ['userId', 'choiceListId'],
    { unique: true },
)
export class ChoiceListFilterPreset {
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
    choiceListId!: string;

    @ManyToOne(() => ChoiceList, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'choiceListId' })
    choiceList!: ChoiceList;

    @Column({ type: 'jsonb', default: () => "'{}'" })
    filters!: Record<string, unknown>;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
