import {
  Controller,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { DesignersService } from './designers.service';
import { UpdateDesignerProfileDto } from './dto/update-designer-profile.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { ListDesignersDto } from './dto/list-designers.dto';
import { ListOrdersDto } from '../orders/dto/list-orders.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { UserRole } from '@prisma/client';

@ApiTags('designers')
@Controller('designers')
export class DesignersController {
  constructor(private readonly designersService: DesignersService) {}

  @Get()
  @ApiOperation({ summary: 'List all designers (public)' })
  @ApiResponse({ status: 200, description: 'Designers retrieved' })
  async findAll(@Query() query: ListDesignersDto) {
    const result = await this.designersService.findAll(query, query.search);
    return {
      success: true,
      ...result,
      message: 'Designers retrieved successfully',
    };
  }

  // Declared before :slug so "me" is not read as a slug.
  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Own designer profile, with verification status (designer only)',
  })
  @ApiResponse({ status: 200, description: 'Designer profile retrieved' })
  async getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      data: await this.designersService.getMyProfile(user.id),
      message: 'Designer profile retrieved successfully',
    };
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get designer profile by slug (public)' })
  @ApiResponse({ status: 200, description: 'Designer profile retrieved' })
  async findBySlug(@Param('slug') slug: string) {
    const designer = await this.designersService.findBySlug(slug);
    return {
      success: true,
      data: designer,
      message: 'Designer profile retrieved successfully',
    };
  }

  @Get(':slug/designs')
  @ApiOperation({ summary: "List designer's published designs (public)" })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Designs retrieved' })
  async getDesignerDesigns(
    @Param('slug') slug: string,
    @Query() paginationDto: PaginationDto,
  ) {
    const result = await this.designersService.getDesignerDesigns(
      slug,
      paginationDto,
    );
    return {
      success: true,
      ...result,
      message: 'Designs retrieved successfully',
    };
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own designer profile' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  async updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() updateDto: UpdateDesignerProfileDto,
  ) {
    const designer = await this.designersService.updateMyProfile(
      user.id,
      updateDto,
    );
    return {
      success: true,
      data: designer,
      message: 'Designer profile updated successfully',
    };
  }

  @Get('me/orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List orders received (designer only)' })
  @ApiResponse({ status: 200, description: 'Orders retrieved' })
  async getMyOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListOrdersDto,
  ) {
    const result = await this.designersService.getMyOrders(
      user.id,
      query,
      query.status,
      query.search,
    );
    return {
      success: true,
      ...result,
      message: 'Orders retrieved successfully',
    };
  }

  @Get('me/earnings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get earnings summary (designer only)' })
  @ApiResponse({ status: 200, description: 'Earnings retrieved' })
  async getMyEarnings(@CurrentUser() user: AuthenticatedUser) {
    const earnings = await this.designersService.getMyEarnings(user.id);
    return {
      success: true,
      data: earnings,
      message: 'Earnings retrieved successfully',
    };
  }
}
