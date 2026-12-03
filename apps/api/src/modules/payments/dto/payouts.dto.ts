import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { WithdrawalStatus } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class SetPayoutAccountDto {
  @ApiProperty({
    example: '058',
    description: 'Bank code from GET /payouts/banks',
  })
  @IsString()
  @MaxLength(20)
  bankCode: string;

  @ApiProperty({ example: '0123456789', description: '10-digit NUBAN' })
  @Matches(/^\d{10}$/, { message: 'Account number must be 10 digits' })
  accountNumber: string;
}

export class RequestWithdrawalDto {
  // Paystack does not send transfers below NGN 100
  @ApiProperty({ example: 25000, minimum: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(100)
  amount: number;
}

export class ListWithdrawalsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: WithdrawalStatus })
  @IsOptional()
  @IsEnum(WithdrawalStatus)
  status?: WithdrawalStatus;
}

export class WithdrawalDecisionDto {
  @ApiPropertyOptional({ description: 'Shown to the designer' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
