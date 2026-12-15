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
import { ResourceSet } from './resource-set.entity.js';

export interface ResourceLinkItem {
    label: string;
    url: string;
}

@Entity('resource_entries')
@Index('IDX_resource_entries_set_order', ['resourceSetId', 'groupOrder', 'entryOrder'])
export class ResourceEntry {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    resourceSetId!: string;

    @ManyToOne(() => ResourceSet, (set) => set.entries, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'resourceSetId' })
    resourceSet!: ResourceSet;

    @Column({ type: 'varchar', length: 255, nullable: true })
    groupTitle!: string | null;

    @Column({ type: 'int', default: 0 })
    groupOrder!: number;

    @Column({ type: 'int', default: 0 })
    entryOrder!: number;

    @Column({ type: 'varchar', length: 60, nullable: true })
    date!: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    title!: string | null;

    @Column({ type: 'text', nullable: true })
    description!: string | null;

    @Column({ type: 'jsonb', default: () => "'[]'" })
    links!: ResourceLinkItem[];

    @Column({ type: 'boolean', default: true })
    @Index()
    isActive!: boolean;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}
