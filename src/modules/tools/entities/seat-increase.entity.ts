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
import { Session } from '../../sessions/entities/session.entity.js';
import { Course } from '../../courses/entities/course.entity.js';
import { College } from '../../colleges/entities/college.entity.js';
import { CollegeSeat } from '../../colleges/entities/college-seat.entity.js';

@Entity('seat_increases')
export class SeatIncrease {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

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
    collegeSeatId!: string | null;

    @ManyToOne(() => CollegeSeat, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'collegeSeatId' })
    collegeSeat?: CollegeSeat | null;

    @Column({ type: 'varchar', length: 100 })
    @Index()
    state!: string;

    @Column({ type: 'varchar', length: 255 })
    instituteName!: string;

    @Column({ type: 'varchar', length: 120, nullable: true })
    instituteShortName!: string | null;

    @Column({ type: 'varchar', length: 30, nullable: true })
    @Index()
    instituteType!: string | null;

    @Column({ type: 'varchar', length: 150 })
    programName!: string;

    @Column({ type: 'varchar', length: 50, nullable: true })
    @Index()
    courseType!: string | null;

    @Column({ type: 'varchar', length: 50, nullable: true })
    @Index()
    degreeType!: string | null;

    @Column({ type: 'int' })
    fromSeats!: number;

    @Column({ type: 'int' })
    toSeats!: number;

    @Column({ type: 'int' })
    increase!: number;

    @Column({ type: 'text', nullable: true })
    remarks!: string | null;

    @Column({ type: 'boolean', default: true })
    @Index()
    isPublished!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
