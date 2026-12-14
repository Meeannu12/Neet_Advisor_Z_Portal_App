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

@Entity('merit_list_entries')
@Index(
    'IDX_merit_list_scope',
    ['counsellingTypeId', 'sessionId', 'listType', 'round'],
)
export class MeritListEntry {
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

    @Column({ type: 'varchar', length: 60 })
    @Index()
    listType!: string;

    @Column({ type: 'varchar', length: 120 })
    listTypeName!: string;

    @Column({ type: 'varchar', length: 20, default: '1' })
    @Index()
    round!: string;

    @Column({ type: 'int' })
    @Index()
    serialNumber!: number;

    @Column({ type: 'varchar', length: 60 })
    @Index()
    rollNumber!: string;

    @Column({ type: 'double precision', nullable: true })
    marks!: number | null;

    @Column({ type: 'int', nullable: true })
    @Index()
    allIndiaRank!: number | null;

    @Column({ type: 'int', nullable: true })
    @Index()
    stateRank!: number | null;

    @Column({ type: 'jsonb', default: () => "'[]'" })
    categories!: string[];

    @Column({ type: 'boolean', default: true })
    @Index()
    isPublished!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
