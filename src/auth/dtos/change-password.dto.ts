import {
    IsString,
    IsNotEmpty,
    MinLength,
    MaxLength,
} from 'class-validator';

export class ChangePasswordDto {

    @IsString()
    @IsNotEmpty()
    @MaxLength(72)
    currentPassword: string;

    @IsString()
    @MinLength(12)
    @MaxLength(72)
    newPassword: string;
}