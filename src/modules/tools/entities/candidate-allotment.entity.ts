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
import { Session } from '../../sessions/entities/session.entity.js';
import { Course } from '../../courses/entities/course.entity.js';
import { College } from '../../colleges/entities/college.entity.js';
import { CollegeSeat } from '../../colleges/entities/college-seat.entity.js';

@Entity('candidate_allotments')
@Index(
    'IDX_candidate_allotments_ct_sess_round',
    ['counsellingTypeId', 'sessionId', 'round'],
)
@Index('IDX_candidate_allotments_candidate_key', ['candidateKey'])
export class CandidateAllotment {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    counsellingTypeId!: string;

    @ManyToOne(() => CounsellingType, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'counsellingTypeId' })
    counsellingType!: CounsellingType;

    @Column({ type: 'uuid' })
    @Index()
    sessionId!: string;

    @ManyToOne(() => Session, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'sessionId' })
    session!: Session;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    courseId!: string | null;

    @ManyToOne(() => Course, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'courseId' })
    course?: Course | null;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    collegeId!: string | null;

    @ManyToOne(() => College, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'collegeId' })
    college?: College | null;

    @Column({ type: 'uuid', nullable: true })
    @Index()
    collegeSeatId!: string | null;

    @ManyToOne(() => CollegeSeat, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'collegeSeatId' })
    collegeSeat?: CollegeSeat | null;

    @Column({ type: 'varchar', length: 120, nullable: true })
    candidateKey!: string | null;

    @Column({ type: 'varchar', length: 20 })
    @Index()
    round!: string;

    @Column({ type: 'int', nullable: true })
    @Index()
    aiRank!: number | null;

    @Column({ type: 'int', nullable: true })
    @Index()
    stateRank!: number | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    quotaName!: string | null;

    @Column({ type: 'varchar', length: 50, nullable: true })
    categoryName!: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    instituteName!: string | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    @Index()
    state!: string | null;

    @Column({ type: 'varchar', length: 30, nullable: true })
    instituteType!: string | null;

    @Column({ type: 'varchar', length: 150, nullable: true })
    programName!: string | null;

    @Column({ type: 'varchar', length: 50, nullable: true })
    courseType!: string | null;

    @Column({ type: 'varchar', length: 50, nullable: true })
    degreeType!: string | null;

    @Column({ type: 'boolean', nullable: true })
    admitted!: boolean | null;

    @Column({ type: 'varchar', length: 40, nullable: true })
    admissionStatus!: string | null;

    @Column({ type: 'varchar', length: 40, nullable: true })
    joinedStatus!: string | null;

    @Column({ type: 'boolean', default: false })
    @Index()
    isUnallottedMeritCandidate!: boolean;

    @Column({ type: 'boolean', default: true })
    @Index()
    isPublished!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
