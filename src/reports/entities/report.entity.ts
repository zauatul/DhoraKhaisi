import { Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn, UpdateDateColumn, Index } from "typeorm";
import { ReportCategory } from "../../categories/entities/report-category.entity.js";
import { Business } from "../../businesses/entities/business.entity.js";
import { ReportType } from "../../common/enums/report-type.enum.js";
import { PaymentMethod } from "../../common/enums/payment-method.enum.js";
import { ReportStatus } from "../../common/enums/report-status.enum.js";
import { User } from "../../users/entities/user.entity.js";
import { Evidence } from "../../evidence/entities/evidence.entity.js";
import { BusinessResponse } from "../../responses/entities/business-response.entity.js";
import { ReportStatusHistory } from "./report-status-history.entity.js";
import { Dispute } from "../../disputes/entities/dispute.entity.js";
import { ReportVisibility } from "../../common/enums/report-visibility.enum.js";


@Entity('reports')
export class Report {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 200 })
    title: string;

    @Column({ type: 'text' })
    description: string;

    // Moderator-approved public content

    @Column({
        type: 'varchar',
        length: 200,
        nullable: true,
    })
    publicTitle: string | null;

    @Column({
        type: 'text',
        nullable: true,
    })
    publicDescription: string | null;


    @Column({
        type: 'enum',
        enum: ReportVisibility,
        default: ReportVisibility.PRIVATE,
    })
    visibility: ReportVisibility;

    @Column({
        type: 'enum',
        enum: ReportType,
    })
    reportType: ReportType;

    @Column({ type: 'date' })
    incidentDate: string;

    @Column({
        type: 'decimal',
        precision: 12,
        scale: 2,
        nullable: true,
    })
    transactionAmount: string | null;

    @Column({ length: 3, default: 'BDT' })
    currency: string;

    @Column({
        type: 'enum',
        enum: PaymentMethod,
        nullable: true,
    })
    paymentMethod: PaymentMethod | null;

    @Column({
        type: 'enum',
        enum: ReportStatus,
        default: ReportStatus.PENDING,
    })
    status: ReportStatus;


    @Column({ type: 'timestamp', nullable: true })
    reviewedAt: Date | null;

    @Column({ type: 'timestamp', nullable: true })
    publishedAt: Date | null;


    @Column({
        type: 'timestamptz',
        nullable: true,
    })
    resolvedAt: Date | null;

    // Withdrawal information
    // Withdrawal বলতে বোঝায়, যে User অভিযোগ submit করেছে, সে পরবর্তীতে সেই অভিযোগ প্রত্যাহার করতে চাচ্ছে।
    @Column({
        type: 'timestamptz',
        nullable: true,
    })
    withdrawalRequestedAt: Date | null;

    @Column({
        type: 'text',
        nullable: true,
    })
    withdrawalReason: string | null;

    @Column({
        type: 'timestamptz',
        nullable: true,
    })
    withdrawnAt: Date | null;

    // Relationships

    @ManyToOne(() => User, (user) => user.reports, { nullable: false })
    @JoinColumn()
    user: User;

    @ManyToOne(() => User, (user) => user.reviewedReports, { nullable: true })
    @JoinColumn({ name: 'reviewedById' })
    reviewedBy: User | null;

    @ManyToOne(() => ReportCategory, (reportCategory) => reportCategory.reports, { nullable: false })
    @JoinColumn({ name: 'categoryId' })
    category: ReportCategory;

    @ManyToOne(() => Business, (business) => business.reports, { nullable: false })
    @JoinColumn()
    business: Business;


    @OneToMany(() => Evidence, (evidence) => evidence.report)
    evidences: Evidence[];

    @OneToMany(() => BusinessResponse, (businessResponse) => businessResponse.report)
    businessResponses: BusinessResponse[];

    @OneToMany(() => ReportStatusHistory, (reportStatusHistory) => reportStatusHistory.report)
    statusHistories: ReportStatusHistory[];

    @OneToMany(() => Dispute, (dispute) => dispute.report)
    disputes: Dispute[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}