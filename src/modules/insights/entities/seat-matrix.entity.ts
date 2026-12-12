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
} from '../../colleges/constants/counselling.constants.js';

@Entity('seat_matrices')
@Index(
    'UQ_seat_matrices_composite',
    ['collegeSeatId', 'sessionId', 'round', 'candidateCategory'],
    { unique: true },
)
export class SeatMatrix {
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

    @Column({ type: 'varchar', length: 50, nullable: true })
    displayValue!: string | null;

    @Column({ type: 'int' })
    totalSeats!: number;

    @Column({ type: 'int', nullable: true })
    availableSeats!: number | null;

    @Column({ type: 'int', nullable: true })
    allottedSeats!: number | null;

    @Column({ type: 'int', nullable: true })
    vacancies!: number | null;

    @Column({ type: 'text', nullable: true })
    remarks!: string | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}

