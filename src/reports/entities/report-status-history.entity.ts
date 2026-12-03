import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ReportStatus } from "../../common/enums/report-status.enum.js";
import { Report } from "./report.entity.js";
import { User } from "../../users/entities/user.entity.js";


@Entity('report_status_histories')
export class ReportStatusHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: ReportStatus,
    nullable: true,
  })
  previousStatus: ReportStatus | null;

  @Column({
    type: 'enum',
    enum: ReportStatus,
  })
  newStatus: ReportStatus;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;


  // Relationships

  @ManyToOne(
    () => Report,
    (report) => report.statusHistories,
    { nullable: false },
  )
  @JoinColumn()
  report: Report;

  @ManyToOne(
    () => User,
    (user) => user.reportStatusChanges,
    { nullable: true },
  )
  @JoinColumn({ name: 'changedById' })
  changedBy: User | null;

  @CreateDateColumn()
  createdAt: Date;
}