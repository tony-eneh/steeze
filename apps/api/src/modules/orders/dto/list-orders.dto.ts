import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

/**
 * Filters for order listings. They sit on the same DTO as the pagination
 * fields because the global pipe runs with forbidNonWhitelisted: a query key
 * that is not declared here is rejected with a 400.
 */
export class ListOrdersDto extends PaginationDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiPropertyOptional({ description: 'Matches part of the order number' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  search?: string;
}
