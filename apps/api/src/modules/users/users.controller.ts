import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateAvatarDto } from './dto/update-avatar.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get own profile' })
  @ApiResponse({ status: 200, description: 'User profile retrieved' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    const userData = await this.usersService.findById(user.id);
    return {
      success: true,
      data: userData,
      message: 'User profile retrieved successfully',
    };
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own profile' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    const userData = await this.usersService.updateProfile(
      user.id,
      updateUserDto,
    );
    return {
      success: true,
      data: userData,
      message: 'Profile updated successfully',
    };
  }

  @Patch('me/avatar')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Set the profile photo to an image uploaded with POST /media/upload (folder avatars), or null to remove it',
  })
  @ApiResponse({ status: 200, description: 'Avatar updated' })
  async updateAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAvatarDto,
  ) {
    return {
      success: true,
      data: await this.usersService.updateAvatar(user.id, dto.avatarUrl),
      message: 'Profile photo updated',
    };
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Delete the account. Personal details are erased; order records stay without them.',
  })
  @ApiResponse({ status: 200, description: 'Account deleted' })
  @ApiResponse({
    status: 400,
    description: 'Wrong password, orders in progress, or a balance to withdraw',
  })
  async deleteMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.usersService.deleteAccount(user.id, dto);
  }

  @Get(':id/public')
  @ApiOperation({ summary: 'Get public profile' })
  @ApiResponse({ status: 200, description: 'Public profile retrieved' })
  async getPublicProfile(@Param('id') id: string) {
    const userData = await this.usersService.findPublicProfile(id);
    return {
      success: true,
      data: userData,
      message: 'Public profile retrieved successfully',
    };
  }

  // Address Management
  @Get('me/addresses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List own addresses' })
  @ApiResponse({ status: 200, description: 'Addresses retrieved' })
  async getAddresses(@CurrentUser() user: AuthenticatedUser) {
    const addresses = await this.usersService.getAddresses(user.id);
    return {
      success: true,
      data: addresses,
      message: 'Addresses retrieved successfully',
    };
  }

  @Post('me/addresses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a new address' })
  @ApiResponse({ status: 201, description: 'Address created' })
  async createAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createAddressDto: CreateAddressDto,
  ) {
    const address = await this.usersService.createAddress(
      user.id,
      createAddressDto,
    );
    return {
      success: true,
      data: address,
      message: 'Address created successfully',
    };
  }

  @Patch('me/addresses/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an address' })
  @ApiResponse({ status: 200, description: 'Address updated' })
  async updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateAddressDto: UpdateAddressDto,
  ) {
    const address = await this.usersService.updateAddress(
      user.id,
      id,
      updateAddressDto,
    );
    return {
      success: true,
      data: address,
      message: 'Address updated successfully',
    };
  }

  @Delete('me/addresses/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an address' })
  @ApiResponse({ status: 200, description: 'Address deleted' })
  async deleteAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.usersService.deleteAddress(user.id, id);
  }
}
