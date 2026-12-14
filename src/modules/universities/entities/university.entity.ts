import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import type { College } from '../../colleges/entities/college.entity.js';

@Entity('universities')
export class University {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 255, unique: true })
    name!: string;

    @Column({ type: 'varchar', length: 255, unique: true })
    @Index({ unique: true })
    slug!: string;

    @Column({ type: 'varchar', length: 60, nullable: true })
    @Index()
    universityType!: string | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    @Index()
    state!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    websiteUrl!: string | null;

    @Column({ type: 'boolean', default: true })
    @Index()
    isActive!: boolean;

    @OneToMany('College', 'university')
    colleges?: College[];

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
