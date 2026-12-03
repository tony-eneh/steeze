import {
  Controller,
  Delete,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ListAllRatingsDto, RemoveRatingDto } from './dto/moderate-rating.dto';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { RatingsService } from './ratings.service';
import { CreateRatingDto } from './dto/create-rating.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

@ApiTags('ratings')
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Every rating, newest first, for moderation (admin only)',
  })
  async listAll(@Query() query: ListAllRatingsDto) {
    const result = await this.ratingsService.listAll(query);
    return {
      success: true,
      ...result,
      message: 'Ratings retrieved successfully',
    };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Remove an abusive or fake rating; recalculates the designer average (admin only)',
  })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RemoveRatingDto,
  ) {
    return this.ratingsService.remove(id, user.id, dto.reason);
  }

  @Post('orders/:orderId/rate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Rate the other party on an order (customer rates designer, designer rates customer)',
  })
  @ApiResponse({ status: 201, description: 'Rating created' })
  async createRating(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body() createRatingDto: CreateRatingDto,
  ) {
    const rating = await this.ratingsService.createRating(
      user.id,
      orderId,
      createRatingDto,
    );
    return {
      success: true,
      data: rating,
      message: 'Rating submitted successfully',
    };
  }

  @Get('users/:userId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get ratings received by a user' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Ratings retrieved' })
  async getRatingsForUser(
    @Param('userId') userId: string,
    @Query() paginationDto: PaginationDto,
  ) {
    const result = await this.ratingsService.getRatingsForUser(
      userId,
      paginationDto,
    );
    return {
      success: true,
      ...result,
      message: 'Ratings retrieved successfully',
    };
  }

  @Get('orders/:orderId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get ratings for an order' })
  @ApiResponse({ status: 200, description: 'Ratings retrieved' })
  async getRatingsForOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
  ) {
    const ratings = await this.ratingsService.getRatingsForOrder(
      orderId,
      user.id,
    );
    return {
      success: true,
      data: ratings,
      message: 'Ratings retrieved successfully',
    };
  }

  @Get('designers/:designerProfileId/stats')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get rating statistics for a designer' })
  @ApiResponse({ status: 200, description: 'Rating statistics retrieved' })
  async getDesignerRatingStats(
    @Param('designerProfileId') designerProfileId: string,
  ) {
    const stats =
      await this.ratingsService.getDesignerRatingStats(designerProfileId);
    return {
      success: true,
      data: stats,
      message: 'Rating statistics retrieved successfully',
    };
  }
}
