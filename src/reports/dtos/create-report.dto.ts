import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsEnum,
    IsUUID,
    IsDateString,
    Matches,
    MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';
import { ReportType } from '../../common/enums/report-type.enum';
import { PaymentMethod } from '../../common/enums/payment-method.enum';


export class CreateReportDto {

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    title: string;

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(5000)
    description: string;

    @IsEnum(ReportType)
    reportType: ReportType;

    @IsDateString({ strict: true })
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    incidentDate: string;

    @IsOptional()
    @IsString()
    @Matches(/^\d{1,10}(\.\d{1,2})?$/)
    transactionAmount?: string | null;

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim().toUpperCase()
            : value,
    )
    @IsOptional()
    @Matches(/^[A-Z]{3}$/)
    currency?: string;

    @IsOptional()
    @IsEnum(PaymentMethod)
    paymentMethod?: PaymentMethod | null;

    @IsUUID()
    businessId: string;

    @IsUUID()
    categoryId: string;
}