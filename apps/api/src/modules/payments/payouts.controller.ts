import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PayoutsService } from './payouts.service';
import {
  ListWithdrawalsDto,
  RequestWithdrawalDto,
  SetPayoutAccountDto,
  WithdrawalDecisionDto,
} from './dto/payouts.dto';

@ApiTags('payouts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('banks')
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Banks a payout account can be in' })
  async banks() {
    return {
      success: true,
      data: await this.payouts.listBanks(),
      message: 'Banks retrieved successfully',
    };
  }

  @Get('account')
  @Roles(UserRole.DESIGNER)
  @ApiOperation({ summary: 'The signed-in designer’s payout account, or null' })
  async account(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      data: await this.payouts.getAccount(user.id),
      message: 'Payout account retrieved successfully',
    };
  }

  @Put('account')
  @Roles(UserRole.DESIGNER)
  @ApiOperation({
    summary:
      'Set the payout account. The bank confirms the account name before it is saved.',
  })
  @ApiResponse({ status: 400, description: 'The bank rejected the account' })
  async setAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SetPayoutAccountDto,
  ) {
    return {
      success: true,
      data: await this.payouts.setAccount(user.id, dto),
      message: 'Payout account saved',
    };
  }

  @Get('balance')
  @Roles(UserRole.DESIGNER)
  @ApiOperation({ summary: 'Earnings, withdrawals and available balance' })
  async balance(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      data: await this.payouts.balance(user.id),
      message: 'Balance retrieved successfully',
    };
  }

  @Get('withdrawals')
  @Roles(UserRole.DESIGNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Withdrawals: own for designers, all for admins',
  })
  async withdrawals(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListWithdrawalsDto,
  ) {
    const result = await this.payouts.listWithdrawals(user, query);
    return {
      success: true,
      ...result,
      message: 'Withdrawals retrieved successfully',
    };
  }

  @Post('withdrawals')
  @Roles(UserRole.DESIGNER)
  @ApiOperation({ summary: 'Request a withdrawal from the available balance' })
  @ApiResponse({ status: 400, description: 'More than the available balance' })
  async requestWithdrawal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestWithdrawalDto,
  ) {
    return {
      success: true,
      data: await this.payouts.requestWithdrawal(user.id, dto),
      message: 'Withdrawal requested',
    };
  }

  @Patch('withdrawals/:id/approve')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Approve and send the transfer through Paystack' })
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: WithdrawalDecisionDto,
  ) {
    return {
      success: true,
      data: await this.payouts.approve(id, user.id, dto.notes),
      message: 'Withdrawal approved',
    };
  }

  @Patch('withdrawals/:id/reject')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Decline a pending withdrawal' })
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: WithdrawalDecisionDto,
  ) {
    return {
      success: true,
      data: await this.payouts.reject(id, user.id, dto.notes),
      message: 'Withdrawal rejected',
    };
  }

  @Patch('withdrawals/:id/mark-paid')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Record a payout made outside Paystack' })
  async markPaid(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: WithdrawalDecisionDto,
  ) {
    return {
      success: true,
      data: await this.payouts.markPaid(id, user.id, dto.notes),
      message: 'Withdrawal marked paid',
    };
  }
}
