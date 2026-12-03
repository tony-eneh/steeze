import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaystackService } from './paystack.service';
import { RefundsService } from './refunds.service';
import { PayoutsService } from './payouts.service';
import { PayoutsController } from './payouts.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    // A hung Paystack call must not hold a serverless function open.
    HttpModule.register({ timeout: 15_000 }),
    PrismaModule,
    NotificationsModule,
  ],
  controllers: [PaymentsController, PayoutsController],
  providers: [PaymentsService, PaystackService, RefundsService, PayoutsService],
  exports: [PaymentsService, PaystackService, RefundsService, PayoutsService],
})
export class PaymentsModule {}
