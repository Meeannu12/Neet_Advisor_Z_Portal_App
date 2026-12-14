import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity('medical_courses')
export class MedicalCourse {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 200, unique: true })
    name!: string;

    @Column({ type: 'varchar', length: 200, unique: true })
    @Index({ unique: true })
    slug!: string;

    @Column({ type: 'varchar', length: 20, nullable: true })
    @Index()
    courseTrack!: string | null;

    @Column({ type: 'varchar', length: 40 })
    @Index()
    clinicalType!: string;

    @Column({ type: 'varchar', length: 40 })
    @Index()
    degreeType!: string;

    @Column({ type: 'varchar', length: 40 })
    @Index()
    degreeTerm!: string;

    @Column({ type: 'int', nullable: true })
    durationYears!: number | null;

    @Column({ type: 'boolean', default: true })
    @Index()
    isActive!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
