import {
    IsOptional,
    IsEnum,
    IsString,
    MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../common/dtos/pagination.dto';
import { ReportStatus } from '../../common/enums/report-status.enum';
import { ReportType } from '../../common/enums/report-type.enum';

export class FilterUserReportsDto extends PaginationDto {

    @IsOptional()
    @IsEnum(ReportStatus)
    status?: ReportStatus;

    @IsOptional()
    @IsEnum(ReportType)
    reportType?: ReportType;

    @IsOptional()
    @IsString()
    @MaxLength(200)
    search?: string;
}