import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export const RETURN_STATUSES = [
  'PENDING',
  'APPROVED',
  'PICKUP_DISPATCHED',
  'IN_TRANSIT',
  'RETURNED',
  'REJECTED',
] as const;

export class ListReturnsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: RETURN_STATUSES })
  @IsOptional()
  @IsIn(RETURN_STATUSES)
  status?: string;
}
