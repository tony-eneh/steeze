import { IsString, IsOptional, IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  /**
   * Ignored. Linking an Open Tailor email needs proof of ownership, so it
   * goes through POST /measurements/link. Still accepted so older app
   * versions that send it are not rejected.
   */
  @ApiProperty({ required: false, deprecated: true })
  @IsOptional()
  @IsEmail()
  openTailorEmail?: string;
}
