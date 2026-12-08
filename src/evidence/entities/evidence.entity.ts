import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { EvidenceType } from "../../common/enums/evidence-type.enum.js";
import { Report } from "../../reports/entities/report.entity.js";


@Entity('evidences')
export class Evidence {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'text', select: false })
    fileUrl: string;

    @Column({ length: 255 })
    fileName: string;

    @Column({ length: 100 })
    fileType: string;

    @Column({ type: 'integer' })
    fileSize: number;

    @Column({
        type: 'enum',
        enum: EvidenceType,
    })
    evidenceType: EvidenceType;

    // Relationships

    @ManyToOne(() => Report, (report) => report.evidences, { nullable: false })
    @JoinColumn()
    report: Report;

    @CreateDateColumn()
    createdAt: Date;
}