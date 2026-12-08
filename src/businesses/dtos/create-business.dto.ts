import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsUUID,
    IsEmail,
    IsUrl,
    MaxLength,
    Matches,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class CreateBusinessDto {

    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim()
            : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    name: string;

    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string | null;

    @IsUUID()
    categoryId: string;

    @IsOptional()
    @IsEmail()
    @MaxLength(255)
    email?: string | null;

    @IsOptional()
    @IsString()
    @Matches(/^\+?[0-9]{7,15}$/)
    phoneNumber?: string | null;

    @IsOptional()
    @IsUrl({
        protocols: ['http', 'https'],
        require_protocol: true,
    })
    @MaxLength(1000)
    websiteUrl?: string | null;

    @IsOptional()
    @IsUrl({
        protocols: ['http', 'https'],
        require_protocol: true,
    })
    @MaxLength(1000)
    facebookUrl?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    address?: string | null;
}