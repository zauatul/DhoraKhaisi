import { Column, CreateDateColumn, Entity, JoinColumn, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Business } from "../../businesses/entities/business.entity.js";


@Entity('business_categories')
export class BusinessCategory {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 100, unique: true })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;
    
    @Column({ default: true })
    isActive: boolean;

    // Relationships

    @OneToMany(() => Business, (business) => business.category)
    buisnesses: Business[];

    @CreateDateColumn()
    createdAt: Date;
}