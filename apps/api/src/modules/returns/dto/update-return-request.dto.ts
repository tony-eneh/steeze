import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString, IsOptional, MaxLength } from 'class-validator';

export class UpdateReturnRequestDto {
  @ApiProperty({
    description: 'Admin notes on the return request',
    example: 'Return approved, courier dispatched',
    maxLength: 500,
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  adminNotes?: string;

  @ApiProperty({
    description:
      'Completing a return only: do not charge the designer the return courier fee (e.g. the customer changed their mind)',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  waiveCourierFee?: boolean;
}
