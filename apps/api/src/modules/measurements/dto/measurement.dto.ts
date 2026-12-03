import { IsEmail, IsOptional, IsIn, IsObject, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LinkOpenTailorDto {
  @ApiProperty()
  @IsEmail()
  openTailorEmail: string;
}

export class ConfirmOpenTailorLinkDto {
  @ApiProperty()
  @IsEmail()
  openTailorEmail: string;

  @ApiProperty({ example: '123456', description: 'The code emailed to it' })
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  code: string;
}

export class CreateMeasurementDto {
  /**
   * Must be the account's own email or its linked Open Tailor email; any
   * other address is refused. Defaults to the linked email, else the
   * account's.
   */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ enum: ['male', 'female', 'other'] })
  @IsIn(['male', 'female', 'other'])
  gender: string;

  @ApiProperty({ enum: ['cm', 'inch'], default: 'cm' })
  @IsOptional()
  @IsIn(['cm', 'inch'])
  unit?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsObject()
  measurements?: any;
}

export class UpdateMeasurementDto {
  @ApiProperty({ enum: ['male', 'female', 'other'], required: false })
  @IsOptional()
  @IsIn(['male', 'female', 'other'])
  gender?: string;

  @ApiProperty({ enum: ['cm', 'inch'], required: false })
  @IsOptional()
  @IsIn(['cm', 'inch'])
  unit?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsObject()
  measurements?: any;
}
