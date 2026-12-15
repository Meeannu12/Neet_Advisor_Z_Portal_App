import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Course } from '../../courses/entities/course.entity.js';
import type { ResourceEntry } from './resource-entry.entity.js';

@Entity('resource_sets')
export class ResourceSet {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 140, unique: true })
    @Index({ unique: true })
    slug!: string;

    @Column({ type: 'varchar', length: 255 })
    title!: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    detailTitle!: string | null;

    @Column({ type: 'text', nullable: true })
    description!: string | null;

    @Column({ type: 'jsonb', default: () => "'[]'" })
    sessions!: string[];

    @Column({ type: 'uuid', nullable: true })
    @Index()
    courseId!: string | null;

    @ManyToOne(() => Course, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'courseId' })
    course?: Course | null;

    @Column({ type: 'int', default: 0 })
    @Index()
    displayOrder!: number;

    @Column({ type: 'boolean', default: true })
    @Index()
    isActive!: boolean;

    @OneToMany('ResourceEntry', 'resourceSet')
    entries?: ResourceEntry[];

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
