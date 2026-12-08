import {
    IsString,
    IsNotEmpty,
    IsOptional,
    MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class PublishReportDto {

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    publicTitle: string;

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(5000)
    publicDescription: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    remarks?: string;
}