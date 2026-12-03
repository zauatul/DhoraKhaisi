import { Controller } from '@nestjs/common';
import { BusinessesService } from './businesses.service.js';

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly buisnessesService: BusinessesService) {}
}
