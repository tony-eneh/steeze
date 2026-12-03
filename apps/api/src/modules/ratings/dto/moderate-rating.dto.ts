import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListAllRatingsDto extends PaginationDto {
  @ApiPropertyOptional({
    description:
      'Only ratings with this score or lower, e.g. 2 to review complaints',
    minimum: 1,
    maximum: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  maxScore?: number;

  @ApiPropertyOptional({ description: 'Only ratings that have a comment' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class RemoveRatingDto {
  @ApiPropertyOptional({ description: 'Told to the person who wrote it' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
