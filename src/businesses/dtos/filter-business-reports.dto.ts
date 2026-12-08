import {
    IsOptional,
    IsEnum,
    IsUUID,
    IsString,
    MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../common/dtos/pagination.dto';
import { ReportType } from '../../common/enums/report-type.enum';
import { ReportStatus } from '../../common/enums/report-status.enum';


export class FilterBusinessReportsDto
    extends PaginationDto {

    @IsOptional()
    @IsEnum(ReportType)
    reportType?: ReportType;

    @IsOptional()
    @IsEnum(ReportStatus)
    status?: ReportStatus;

    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(200)
    search?: string;
}