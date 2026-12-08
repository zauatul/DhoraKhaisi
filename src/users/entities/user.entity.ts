import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { UserRole } from "../../common/enums/user-role.enum.js";
import { Business } from "../../businesses/entities/business.entity.js";
import { BusinessVerification } from "../../verification/entities/business-verification.entity.js";
import { Report } from "../../reports/entities/report.entity.js";
import { BusinessResponse } from "../../responses/entities/business-response.entity.js";
import { ReportStatusHistory } from "../../reports/entities/report-status-history.entity.js";
import { Dispute } from "../../disputes/entities/dispute.entity.js";


@Entity('users')
export class User{

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 50 })
    firstName: string;

    @Column({ length: 50 })
    lastName: string;

    @Column({ length: 255, unique: true })
    email: string;

    @Column({ length: 255, select: false })
    password: string;

    @Column({ type: 'varchar', length: 20, nullable: true })
    phoneNumber: string | null;

    @Column({ type: 'text', nullable: true })
    profileImage: string | null;

    @Column({
        type:'enum',
        enum: UserRole,
        default: UserRole.USER,
    })
    role: UserRole;

    @Column({ default: true })
    isActive: boolean;

    @Column({ default: false })
    isEmailVerified: boolean;

    // Relationships

    @OneToMany(()=> Business, (business) => business.owner)
    buisnesses: Business[];

    @OneToMany(() => BusinessVerification, (businessVerification) => businessVerification.requestedBy)
    verificationRequests: BusinessVerification[];

    @OneToMany(() => BusinessVerification, (businessVerification) => businessVerification.reviewedBy)
    reviewVerification: BusinessVerification[];

    @OneToMany(() => Report, (report) => report.user)
    reports: Report[];

    @OneToMany(()=> Report, (report) => report.reviewedById)
    reviewedReports: Report[];

    @OneToMany(() => BusinessResponse, (businessResponse) => businessResponse.respondedBy)
    businessResponses: BusinessResponse[];

    @OneToMany(() => ReportStatusHistory, (reportStatusHistory) => reportStatusHistory.changedBy)
    reportStatusChanges: ReportStatusHistory[];

    @OneToMany(() => Dispute, (dispute) => dispute.raisedBy)
    disputes: Dispute[];

    @OneToMany(() => Dispute, (dispute) => dispute.resolvedBy)
    resolvedDisputes: Dispute[];

    @CreateDateColumn()
    createdAt: Date;



}