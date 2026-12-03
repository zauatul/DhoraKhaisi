import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, OneToMany, CreateDateColumn, UpdateDateColumn } from "typeorm";
import { User } from "../../users/entities/user.entity.js";
import { Report } from "../../reports/entities/report.entity.js";
import { BusinessCategory } from "../../categories/entities/business-category.entity.js";
import { BusinessVerification } from "../../verification/entities/business-verification.entity.js";


@Entity('businesses')
export class Business {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 150 })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    email: string | null;

    @Column({ type: 'varchar', length: 20, nullable: true })
    phoneNumber: string | null;

    @Column({ type: 'text', nullable: true })
    websiteUrl: string | null;

    @Column({ type: 'text', nullable: true })
    facebookUrl: string | null;

    @Column({ type: 'text', nullable: true })
    logo: string | null;

    @Column({ type: 'text', nullable: true })
    address: string | null;

    @Column({ default: false })
    isVerified: boolean;

  // Relationships
    
    @ManyToOne(()=> User, (user) => user.buisnesses,{ nullable: true,})
    @JoinColumn({name: 'ownerId'})
    owner: User | null;

    @ManyToOne(()=> BusinessCategory, (category) => category.buisnesses,{ nullable: false,})
    @JoinColumn({name: 'categoryId'})
    category: BusinessCategory;

    @OneToMany(()=> Report, (report) => report.buisness)
    reports: Report[];

    @OneToMany(()=> BusinessVerification, (verification) => verification.business)
    verifications: BusinessVerification[];


    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;



}