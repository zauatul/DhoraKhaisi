import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';

import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';

@Entity('refresh_sessions')
export class RefreshSession {

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ length: 64, select: false })
    tokenHash: string;

    @Index()
    @Column({ type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'userId' })
    user: User;

    @Column({ type: 'timestamptz' })
    expiresAt: Date;

    @Column({
        type: 'timestamptz',
        nullable: true,
    })
    revokedAt: Date | null;

    @CreateDateColumn()
    createdAt: Date;
}