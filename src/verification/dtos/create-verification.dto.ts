import {
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export class CreateVerificationDto {

    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;
}