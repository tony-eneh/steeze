import {
  Controller,
  Get,
  Post,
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
} from '@nestjs/swagger';
import { ReturnsService } from './returns.service';
import { CreateReturnRequestDto } from './dto/create-return-request.dto';
import { UpdateReturnRequestDto } from './dto/update-return-request.dto';
import { ListReturnsDto } from './dto/list-returns.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { UserRole } from '@prisma/client';

@ApiTags('returns')
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Post('orders/:orderId/return')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Request return for an order (customer only, within 2 days of delivery)',
  })
  @ApiResponse({ status: 201, description: 'Return request created' })
  async createReturnRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body() createReturnRequestDto: CreateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.createReturnRequest(
      user.id,
      orderId,
      createReturnRequestDto,
    );
    return {
      success: true,
      data: returnRequest,
      message: 'Return request created successfully',
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'List return requests: all for admins, own orders for customers and designers',
  })
  @ApiResponse({ status: 200, description: 'Return requests retrieved' })
  async findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListReturnsDto,
  ) {
    const result = await this.returnsService.findAll(user, query, query.status);
    return {
      success: true,
      ...result,
      message: 'Return requests retrieved successfully',
    };
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get return request details (admin, or a party to the order)',
  })
  @ApiResponse({ status: 200, description: 'Return request retrieved' })
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const returnRequest = await this.returnsService.findOneFor(user, id);
    return {
      success: true,
      data: returnRequest,
      message: 'Return request retrieved successfully',
    };
  }

  @Patch(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Approve return request (admin only)' })
  @ApiResponse({ status: 200, description: 'Return request approved' })
  async approve(
    @Param('id') id: string,
    @Body() updateDto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.approve(id, updateDto);
    return {
      success: true,
      data: returnRequest,
      message: 'Return request approved',
    };
  }

  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reject return request (admin only)' })
  @ApiResponse({ status: 200, description: 'Return request rejected' })
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.reject(
      id,
      user.id,
      updateDto,
    );
    return {
      success: true,
      data: returnRequest,
      message: 'Return request rejected',
    };
  }

  @Patch(':id/pickup-dispatched')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark courier dispatched for return pickup (admin only)',
  })
  @ApiResponse({ status: 200, description: 'Courier dispatch recorded' })
  async markPickupDispatched(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.markPickupDispatched(
      id,
      user.id,
      updateDto,
    );
    return {
      success: true,
      data: returnRequest,
      message: 'Courier dispatched for return pickup',
    };
  }

  @Patch(':id/in-transit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Mark the returned item collected and on its way to the designer (admin only)',
  })
  @ApiResponse({ status: 200, description: 'Return in transit' })
  async markInTransit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.markInTransit(
      id,
      user.id,
      updateDto,
    );
    return {
      success: true,
      data: returnRequest,
      message: 'Return marked in transit',
    };
  }

  @Patch(':id/returned')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Complete a return: refund the customer and charge the designer the courier fee unless waived (admin only)',
  })
  @ApiResponse({ status: 200, description: 'Return completed' })
  async markReturned(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.returnsService.markReturned(
      id,
      user.id,
      updateDto,
    );
    return {
      success: true,
      data: returnRequest,
      message: 'Return completed successfully',
    };
  }
}
