import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderTasksService } from './order-tasks.service';
import { OrderTasksController } from './order-tasks.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { MeasurementsModule } from '../measurements/measurements.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [
    PrismaModule,
    MeasurementsModule,
    NotificationsModule,
    PaymentsModule,
  ],
  controllers: [OrdersController, OrderTasksController],
  providers: [OrdersService, OrderTasksService],
  exports: [OrdersService],
})
export class OrdersModule {}
