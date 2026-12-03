import { PartialType } from '@nestjs/swagger';
import { CreateFabricOptionDto } from './create-fabric-option.dto';
import { CreateAddOnDto } from './create-addon.dto';
import { CreateSizePricingDto } from './create-size-pricing.dto';

// PartialType keeps each field's validation and makes it optional. A bare
// Partial<Dto> type is erased at runtime, so its body was never validated.
export class UpdateFabricOptionDto extends PartialType(CreateFabricOptionDto) {}
export class UpdateAddOnDto extends PartialType(CreateAddOnDto) {}
export class UpdateSizePricingDto extends PartialType(CreateSizePricingDto) {}
