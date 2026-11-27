import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CronSecretGuard } from '../../common/guards/cron-secret.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrderTasksService } from './order-tasks.service';

@ApiTags('tasks')
@Controller('tasks')
export class OrderTasksController {
  constructor(private readonly orderTasks: OrderTasksService) {}

  /** Called by Vercel Cron once a week (schedule in apps/api/vercel.json). */
  @Get('auto-confirm')
  @UseGuards(CronSecretGuard)
  @ApiExcludeEndpoint()
  async scheduledAutoConfirm() {
    return this.orderTasks.autoConfirmDeliveredOrders();
  }

  @Post('auto-confirm')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Auto-confirm delivered orders past their confirmation window now (admin only)',
  })
  async manualAutoConfirm() {
    return this.orderTasks.autoConfirmDeliveredOrders();
  }
}
