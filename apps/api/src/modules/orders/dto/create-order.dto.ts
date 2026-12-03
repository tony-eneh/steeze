import {
  IsString,
  IsOptional,
  IsArray,
  ValidateNested,
  IsUUID,
  IsNumber,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

class AddOnSelectionDto {
  @ApiProperty()
  @IsUUID()
  addOnId: string;
}

export class CreateOrderDto {
  @ApiProperty()
  @IsUUID()
  designId: string;

  @ApiProperty()
  @IsUUID()
  deliveryAddressId: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  fabricOptionId?: string;

  @ApiProperty({ type: [AddOnSelectionDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddOnSelectionDto)
  addOnIds?: AddOnSelectionDto[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  sizeLabel?: string;

  /**
   * Ignored: the delivery fee is the platform's flat `delivery_fee` setting.
   * Still accepted so older app versions that send it are not rejected.
   */
  @ApiProperty({ required: false, deprecated: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFee?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  specialInstructions?: string;
}
