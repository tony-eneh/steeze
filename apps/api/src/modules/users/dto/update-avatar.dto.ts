import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUrl, MaxLength, ValidateIf } from 'class-validator';

export class UpdateAvatarDto {
  @ApiProperty({
    nullable: true,
    description: 'URL returned by POST /media/upload, or null to remove',
  })
  @ValidateIf((dto: UpdateAvatarDto) => dto.avatarUrl !== null)
  @IsString()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  avatarUrl: string | null;
}
