import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const CONTACT_TOPICS = [
  'General',
  'Order help',
  'Designers',
  'Disputes',
  'Privacy',
  'Press',
  'Partnerships',
] as const;

export class ContactMessageDto {
  @ApiProperty({ example: 'Ada Obi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'ada@example.com' })
  @IsEmail()
  @MaxLength(200)
  email: string;

  @ApiProperty({ enum: CONTACT_TOPICS })
  @IsIn(CONTACT_TOPICS)
  topic: string;

  @ApiProperty({ example: 'Where is my order?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  message: string;

  /** Honeypot: hidden from people, filled in by bots. */
  @ApiPropertyOptional({ description: 'Leave empty' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
