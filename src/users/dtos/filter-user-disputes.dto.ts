import {
    IsOptional,
    IsEnum,
} from 'class-validator';
import { DisputeStatus } from '../../common/enums/dispute-status.enum';
import { PaginationDto } from '../../common/dtos/pagination.dto';

export class FilterUserDisputesDto extends PaginationDto {

    @IsOptional()
    @IsEnum(DisputeStatus)
    status?: DisputeStatus;
}