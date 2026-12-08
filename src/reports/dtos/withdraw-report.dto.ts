import {
    IsString,
    IsNotEmpty,
    MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class WithdrawReportDto {

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    reason: string;
}