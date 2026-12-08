import {
    IsString,
    IsNotEmpty,
    MaxLength,
    IsOptional,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class CreateCategoryDto {

    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string | null;
}