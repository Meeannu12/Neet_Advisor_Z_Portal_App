import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Video } from './video.entity.js';

@Entity('saved_videos')
@Index('UQ_saved_videos_user_video', ['userId', 'videoId'], { unique: true })
export class SavedVideo {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'uuid' })
    @Index()
    userId!: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @Column({ type: 'uuid' })
    @Index()
    videoId!: string;

    @ManyToOne(() => Video, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'videoId' })
    video!: Video;

    @CreateDateColumn()
    createdAt!: Date;
}
