import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { Report } from "../../reports/entities/report.entity.js";
import { User } from "../../users/entities/user.entity.js";


@Entity('business_responses')
export class BusinessResponse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  message: string;

  // Relationships

  @ManyToOne(() => Report, (report) => report.businessResponses, { nullable: false })
  @JoinColumn()
  report: Report;

  @ManyToOne(() => User, (user) => user.businessResponses, { nullable: false })
  @JoinColumn({name:'respondedById'})
  respondedBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

}