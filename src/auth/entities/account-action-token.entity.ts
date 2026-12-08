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
import { AccountTokenType } from '../../common/enums/account-token-type.enum.js';

@Entity('account_action_tokens')
export class AccountActionToken {

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ length: 64, select: false })
    tokenHash: string;

    @Column({
        type: 'enum',
        enum: AccountTokenType,
    })
    type: AccountTokenType;

    @Index()
    @Column({ type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'userId' })
    user: Relation<User>;

    @Column({ type: 'timestamptz' })
    expiresAt: Date;

    @Column({
        type: 'timestamptz',
        nullable: true,
    })
    usedAt: Date | null;

    @CreateDateColumn()
    createdAt: Date;
}