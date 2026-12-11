import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListAdminDesignersDto extends PaginationDto {
  // Query values arrive as strings, and Boolean('false') is true, so map the
  // two spellings explicitly.
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.verified === 'true' || obj.verified === true
      ? true
      : obj.verified === 'false' || obj.verified === false
        ? false
        : obj.verified,
  )
  @IsBoolean()
  verified?: boolean;

  @ApiPropertyOptional({ description: 'Matches business name or email' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
