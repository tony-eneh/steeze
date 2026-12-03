import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleAuthDto {
  @ApiProperty({ description: 'ID token from Google Sign-In' })
  @IsString()
  @IsNotEmpty()
  idToken: string;

  // The fields below only apply when the Google account is new to Steeze and
  // an account gets created. They are ignored for existing accounts.
  @ApiPropertyOptional({ enum: ['CUSTOMER', 'DESIGNER'], default: 'CUSTOMER' })
  @IsOptional()
  @IsEnum(['CUSTOMER', 'DESIGNER'])
  role?: 'CUSTOMER' | 'DESIGNER';

  @ApiPropertyOptional({ example: '+2348012345678' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'My Fashion House' })
  @IsOptional()
  @IsString()
  businessName?: string;

  @ApiPropertyOptional({ example: '123 Main Street, Ikeja' })
  @IsOptional()
  @IsString()
  shopAddress?: string;

  @ApiPropertyOptional({ example: 'Lagos' })
  @IsOptional()
  @IsString()
  shopCity?: string;

  @ApiPropertyOptional({ example: 'Lagos' })
  @IsOptional()
  @IsString()
  shopState?: string;

  @ApiPropertyOptional({ example: 'Bio about the designer' })
  @IsOptional()
  @IsString()
  bio?: string;
}
