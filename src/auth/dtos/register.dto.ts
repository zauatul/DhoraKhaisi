import {
    IsEmail,
    IsString,
    IsNotEmpty,
    IsOptional,
    MinLength,
    MaxLength,
    Matches,
} from 'class-validator';

export class RegisterDto {

    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    firstName: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    lastName: string;

    @IsEmail()
    @MaxLength(255)
    email: string;

    @IsString()
    @MinLength(12)
    @MaxLength(72)
    password: string;

    @IsOptional()
    @IsString()
    @Matches(/^\+?[0-9]{7,15}$/)
    phoneNumber?: string;
}