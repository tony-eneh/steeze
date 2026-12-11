import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListDesignersDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Matches business name or bio' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
