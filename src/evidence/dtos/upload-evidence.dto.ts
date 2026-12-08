import { IsEnum } from 'class-validator';
import { EvidenceType } from '../../common/enums/evidence-type.enum';

export class UploadEvidenceDto {

    @IsEnum(EvidenceType)
    evidenceType: EvidenceType;
}