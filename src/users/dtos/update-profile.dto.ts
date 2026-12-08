import {
    IsString,
    IsNotEmpty,
    IsOptional,
    MaxLength,
    Matches,
} from 'class-validator';

export class UpdateUserDto {

    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    firstName?: string;

    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    lastName?: string;

    @IsOptional()
    @IsString()
    @Matches(/^\+?[0-9]{7,15}$/)
    phoneNumber?: string;
}