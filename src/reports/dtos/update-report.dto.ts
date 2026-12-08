import {
    PartialType,
    OmitType,
} from '@nestjs/mapped-types';

import { CreateReportDto } from './create-report.dto.js';

export class UpdateReportDto extends PartialType(
    OmitType(CreateReportDto, ['businessId'] as const),
    {
        skipNullProperties: false,
    },
) {}