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
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { ListOrdersDto } from './dto/list-orders.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { UserRole } from '@prisma/client';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new order (customer only)' })
  @ApiResponse({ status: 201, description: 'Order created' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createOrderDto: CreateOrderDto,
  ) {
    const order = await this.ordersService.create(user.id, createOrderDto);
    return {
      success: true,
      data: order,
      message: 'Order created successfully',
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List own orders (customer or designer)' })
  @ApiResponse({ status: 200, description: 'Orders retrieved' })
  async findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListOrdersDto,
  ) {
    const result = await this.ordersService.findAll(user.id, user.role, query);
    return {
      success: true,
      ...result,
      message: 'Orders retrieved successfully',
    };
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get order detail' })
  @ApiResponse({ status: 200, description: 'Order retrieved' })
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const order = await this.ordersService.findOne(id, user.id);
    return {
      success: true,
      data: order,
      message: 'Order retrieved successfully',
    };
  }

  @Patch(':id/accept')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Accept order (designer, or an admin)' })
  @ApiResponse({ status: 200, description: 'Order accepted' })
  async acceptOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.acceptOrder(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order accepted successfully',
    };
  }

  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Reject a paid order and refund the customer (designer, or an admin)',
  })
  @ApiResponse({ status: 200, description: 'Order rejected' })
  async rejectOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.rejectOrder(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order rejected',
    };
  }

  @Patch(':id/in-progress')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark order as in progress (designer, or an admin)',
  })
  @ApiResponse({ status: 200, description: 'Order status updated' })
  async markInProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.markInProgress(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order marked as in progress',
    };
  }

  @Patch(':id/ready')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark order as ready for pickup (designer, or an admin)',
  })
  @ApiResponse({ status: 200, description: 'Order marked as ready' })
  async markReady(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.markReady(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order marked as ready for pickup',
    };
  }

  @Patch(':id/picked-up')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark order as picked up (admin only)' })
  @ApiResponse({ status: 200, description: 'Order marked as picked up' })
  async markPickedUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.markPickedUp(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order marked as picked up',
    };
  }

  @Patch(':id/in-transit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark order as in transit (admin only)' })
  @ApiResponse({ status: 200, description: 'Order marked as in transit' })
  async markInTransit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.markInTransit(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order marked as in transit',
    };
  }

  @Patch(':id/delivered')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark order as delivered (admin only)' })
  @ApiResponse({ status: 200, description: 'Order marked as delivered' })
  async markDelivered(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.markDelivered(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order marked as delivered',
    };
  }

  @Patch(':id/confirm')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Confirm the order arrived as agreed and release escrow (customer, or an admin)',
  })
  @ApiResponse({ status: 200, description: 'Order confirmed' })
  async confirmOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.confirmOrder(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order confirmed successfully',
    };
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Cancel before the designer accepts; a paid order is refunded (customer, or an admin)',
  })
  @ApiResponse({ status: 200, description: 'Order cancelled' })
  async cancelOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateDto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersService.cancelOrder(user, id, updateDto);
    return {
      success: true,
      data: order,
      message: 'Order cancelled',
    };
  }

  @Get(':id/status-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get order status history' })
  @ApiResponse({ status: 200, description: 'Status history retrieved' })
  async getStatusHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const history = await this.ordersService.getStatusHistory(id, user.id);
    return {
      success: true,
      data: history,
      message: 'Status history retrieved successfully',
    };
  }
}
