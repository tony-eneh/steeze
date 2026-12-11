import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsOptional, IsString, MaxLength } from 'class-validator';

export class DeleteAccountDto {
  @ApiPropertyOptional({
    description: 'Required when the account has a password',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;

  @ApiProperty({ example: 'DELETE', description: 'Must be the word DELETE' })
  @Equals('DELETE', { message: 'Type DELETE to confirm' })
  confirm: string;
}
