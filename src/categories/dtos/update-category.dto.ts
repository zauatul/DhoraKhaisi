import {
    IsString,
    IsNotEmpty,
    MaxLength,
    IsBoolean,
    ValidateIf,
    IsOptional,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class UpdateCategoryDto {

    @ValidateIf((_, value) => value !== undefined)
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name?: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string | null;

    @ValidateIf((_, value) => value !== undefined)
    @IsBoolean()
    isActive?: boolean;
}