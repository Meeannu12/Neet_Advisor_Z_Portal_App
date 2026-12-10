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
import { CollegeSeat } from '../../colleges/entities/college-seat.entity.js';

export type ErrorReportStatus = 'pending' | 'reviewed' | 'resolved';

@Entity('choice_item_error_reports')
export class ChoiceItemErrorReport {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    userId!: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    choiceListId!: string | null;

    @ManyToOne(() => ChoiceList, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'choiceListId' })
    choiceList!: ChoiceList | null;

    @Column({ type: 'uuid', nullable: true })
    choiceListItemId!: string | null;

    @Column({ type: 'uuid' })
    @Index()
    collegeSeatId!: string;

    @ManyToOne(() => CollegeSeat, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'collegeSeatId' })
    collegeSeat!: CollegeSeat;

    @Column({ type: 'varchar', length: 100, nullable: true })
    category!: string | null;

    @Column({ type: 'text' })
    message!: string;

    @Column({ type: 'varchar', length: 20, default: 'pending' })
    @Index()
    status!: ErrorReportStatus;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
