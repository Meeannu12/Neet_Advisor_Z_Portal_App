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
import { CollegeSeat } from '../../colleges/entities/college-seat.entity.js';
import { Session } from '../../sessions/entities/session.entity.js';
import type {
    CandidateCategory,
    CounsellingRound,
    RankType,
} from '../../colleges/constants/counselling.constants.js';

@Entity('seat_allotments')
@Index(
    'UQ_seat_allotments_composite',
    ['collegeSeatId', 'sessionId', 'round', 'candidateCategory', 'rankType', 'allottedRank'],
    { unique: true },
)
export class SeatAllotment {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    collegeSeatId!: string;

    @ManyToOne(() => CollegeSeat, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'collegeSeatId' })
    collegeSeat!: CollegeSeat;

    @Column({ type: 'uuid' })
    @Index()
    sessionId!: string;

    @ManyToOne(() => Session, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'sessionId' })
    session!: Session;

    @Column({ type: 'varchar', length: 20 })
    @Index()
    round!: CounsellingRound;

    @Column({ type: 'varchar', length: 20 })
    @Index()
    candidateCategory!: CandidateCategory;

    @Column({ type: 'varchar', length: 20, default: 'AIR' })
    @Index()
    rankType!: RankType;

    @Column({ type: 'varchar', length: 20, nullable: true })
    stateId!: string | null;

    @Column({ type: 'int' })
    @Index()
    allottedRank!: number;

    @Column({ type: 'int', nullable: true })
    choiceNumber!: number | null;

    @Column({ type: 'int', nullable: true })
    vacancies!: number | null;

    @Column({ type: 'text', nullable: true })
    remarks!: string | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}

