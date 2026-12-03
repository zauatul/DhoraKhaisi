import { Column, CreateDateColumn, Entity, JoinColumn, ManyToMany, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { VerificationStatus } from "../../common/enums/verification-status.enum.js";
import { Business } from "../../businesses/entities/business.entity.js";
import { join } from "path";
import { User } from "../../users/entities/user.entity.js";


@Entity('business_verifications')
export class BusinessVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', select: false })
  documentUrl: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.PENDING,
  })
  status: VerificationStatus;

  @Column({ type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date | null;

  @ManyToOne(() => Business, (business) => business.verifications)
  @JoinColumn()
  business: Business;

  @ManyToOne(
    () => User,
    (user) => user.verificationRequests,
    { nullable: false },
  )
  @JoinColumn({ name: 'requestedById' })
  requestedBy: User;

  @ManyToOne(
    () => User,
    (user) => user.reviewVerification,
    { nullable: true },
  )
  @JoinColumn({ name: 'reviewedById' })
  reviewedBy: User | null;

  @CreateDateColumn()
    createdAt: Date;


}