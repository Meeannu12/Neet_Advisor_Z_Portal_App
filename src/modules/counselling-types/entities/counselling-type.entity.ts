import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('counselling_types')
export class CounsellingType {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 100, unique: true })
    @Index({ unique: true })
    name!: string;

    @Column({ type: 'varchar', length: 100, unique: true })
    @Index({ unique: true })
    slug!: string;

    @Column({ type: 'varchar', length: 100, nullable: true })
    section!: string | null;

    @Column({ type: 'varchar', length: 60, nullable: true })
    @Index()
    counsellingCategory!: string | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    @Index()
    region!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    iconUrl!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    websiteUrl!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    registrationUrl!: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    prospectusUrl!: string | null;

    @Column({ type: 'boolean', default: true })
    isActive!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
