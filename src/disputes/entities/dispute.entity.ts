import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import type { Relation } from 'typeorm';
import { DisputeStatus } from '../../common/enums/dispute-status.enum.js';
import { Report } from '../../reports/entities/report.entity.js';
import { User } from '../../users/entities/user.entity.js';


@Entity('disputes')
export class Dispute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({
    type: 'enum',
    enum: DisputeStatus,
    default: DisputeStatus.PENDING,
  })
  status: DisputeStatus;

  @Column({ type: 'text', nullable: true })
  resolution: string | null;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date | null;

  // Relationships

  @ManyToOne(() => Report, (report) => report.disputes, {
    nullable: false,
  })
  @JoinColumn()
  report: Report;

  @ManyToOne(() => User, (user) => user.disputes, {
    nullable: false,
  })
  @JoinColumn({ name: 'raisedById' })
  raisedBy: Relation<User>;

  @ManyToOne(
    () => User,
    (user) => user.resolvedDisputes,
    { nullable: true },
  )
  @JoinColumn({ name: 'resolvedById' })
  resolvedBy: User | null;



  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}