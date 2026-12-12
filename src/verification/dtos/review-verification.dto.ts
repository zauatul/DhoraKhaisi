import {
    IsString,
    IsNotEmpty,
    MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class ReviewVerificationDto {

    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    reviewNote: string;
}