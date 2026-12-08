import {
    IsString,
    IsEmail,
    IsNotEmpty,
    IsOptional,
    MaxLength,
    Matches,
} from 'class-validator';

export class CreateUserDto {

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
    @IsNotEmpty()
    password: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    @Matches(/^\+?[0-9]{7,15}$/)
    phoneNumber?: string | null;
}