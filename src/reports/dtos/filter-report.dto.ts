import {
    IsOptional,
    IsString,
    IsEnum,
    IsUUID,
    IsDateString,
    IsIn,
    Matches,
    MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../common/dtos/pagination.dto';
import { ReportType } from '../../common/enums/report-type.enum';
import { ReportStatus } from '../../common/enums/report-status.enum';



export class FilterReportDto extends PaginationDto {

    @IsOptional()
    @IsString()
    @MaxLength(200)
    search?: string;

    @IsOptional()
    @IsUUID()
    businessId?: string;

    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @IsOptional()
    @IsEnum(ReportType)
    reportType?: ReportType;

    @IsOptional()
    @IsIn([
        ReportStatus.PUBLISHED,
        ReportStatus.RESOLVED,
        ReportStatus.DISPUTED,
    ])
    status?: ReportStatus;

    @IsOptional()
    @IsDateString({ strict: true })
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    startDate?: string;

    @IsOptional()
    @IsDateString({ strict: true })
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    endDate?: string;

    @IsOptional()
    @IsIn(['publishedAt', 'incidentDate'])
    sortBy: 'publishedAt' | 'incidentDate' = 'publishedAt';

    @IsOptional()
    @IsIn(['ASC', 'DESC'])
    sortOrder: 'ASC' | 'DESC' = 'DESC';
}