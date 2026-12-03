import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Report } from "../../reports/entities/report.entity.js";


@Entity('report_categories')
export class ReportCategory {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 100, unique: true })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ default: true })
    isActive: boolean;

    // Relationships

    @OneToMany(() => Report, (report) => report.category)
    reports: Report[];

    @CreateDateColumn()
    createdAt: Date;
}