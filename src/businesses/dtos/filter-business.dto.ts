import {
    IsOptional,
    IsString,
    IsUUID,
    IsBoolean,
    IsIn,
    MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';
import { PaginationDto } from '../../common/dtos/pagination.dto';


export class FilterBusinessDto extends PaginationDto {

    @IsOptional()
    @IsString()
    @MaxLength(150)
    search?: string;

    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @IsOptional()
    @Transform(({ value }) => {

        if (value === 'true') {
            return true;
        }

        if (value === 'false') {
            return false;
        }

        return value;
    })
    @IsBoolean()
    isVerified?: boolean;

    @IsOptional()
    @IsIn(['name', 'createdAt'])
    sortBy: 'name' | 'createdAt' = 'createdAt';

    @IsOptional()
    @IsIn(['ASC', 'DESC'])
    sortOrder: 'ASC' | 'DESC' = 'DESC';
}