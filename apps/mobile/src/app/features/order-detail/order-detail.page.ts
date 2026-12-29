import { Component, OnInit, inject } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonTextarea,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { OrdersService } from '../../core/services/orders.service';
import { ReturnsService } from '../../core/services/returns.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { OrderDetail, RefundOutcome } from '../../core/models/order.models';
import { primaryImageUrl } from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { formatMoney, MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusLabelPipe } from '../../shared/pipes/status-label.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { AnalyticsService } from '../../core/services/analytics.service';

const PAYMENT_LABELS: Record<string, string> = {
  PENDING: 'not paid yet',
  HELD_IN_ESCROW: 'held in escrow',
  RELEASED: 'released to the designer',
  REFUNDED: 'refunded to you',
  PARTIALLY_REFUNDED: 'partly refunded'
};

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonRefresher,
    IonRefresherContent,
    IonTextarea,
    IonTitle,
    IonToolbar,
    DatePipe,
    FormsModule,
    RouterLink,
    MoneyPipe,
    StatusLabelPipe,
    StatusPillComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './order-detail.page.html',
  styleUrl: './order-detail.page.scss'
})
export class OrderDetailPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  order: OrderDetail | null = null;
  isLoading = true;
  isSubmitting = false;
  errorMessage = '';
  returnReason = '';

  private orderId = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly ordersService: OrdersService,
    private readonly returnsService: ReturnsService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  ngOnInit(): void {
    this.orderId = this.route.snapshot.paramMap.get('id') ?? '';
  }

  /** Re-read on every visit: payment, rating or a courier may have moved it on. */
  ionViewWillEnter(): void {
    this.load();
  }

  get image(): string | null {
    return primaryImageUrl(this.order?.design.images);
  }

  get canCancel(): boolean {
    return ['PENDING_PAYMENT', 'PAID'].includes(this.order?.status ?? '');
  }

  /** Returns are open from delivery until the order is confirmed. */
  get canReturn(): boolean {
    const order = this.order;
    if (order?.status !== 'DELIVERED' || order.returnRequest) {
      return false;
    }
    return (
      !order.autoConfirmDeadline ||
      new Date(order.autoConfirmDeadline).getTime() > Date.now()
    );
  }

  get canRate(): boolean {
    const order = this.order;
    const userId = this.auth.user()?.id;
    return (
      !!order &&
      ['CONFIRMED', 'AUTO_CONFIRMED'].includes(order.status) &&
      !order.ratings.some((rating) => rating.raterId === userId)
    );
  }

  get paymentLabel(): string {
    const status = this.order?.payment?.status ?? '';
    return PAYMENT_LABELS[status] ?? status.toLowerCase();
  }

  get refundSentence(): string {
    switch (this.order?.payment?.status) {
      case 'REFUNDED':
        return 'Your payment has been refunded.';
      case 'HELD_IN_ESCROW':
        return 'Your refund is being processed.';
      default:
        return '';
    }
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    if (!this.orderId) {
      this.errorMessage = 'Order not found.';
      this.isLoading = false;
      done?.();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.ordersService.getOrder(this.orderId).subscribe({
      next: (response) => {
        this.order = response.data;
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load this order.');
        this.isLoading = false;
        done?.();
      }
    });
  }

  pay(): void {
    if (this.order) {
      void this.router.navigate(['/payment'], {
        queryParams: { orderId: this.order.id }
      });
    }
  }

  async confirmOrder(): Promise<void> {
    const order = this.order;
    if (!order || this.isSubmitting) {
      return;
    }

    const alert = await this.alerts.create({
      header: 'Confirm delivery?',
      message: `This releases your payment to ${order.designer.businessName} and closes the return window.`,
      buttons: [
        { text: 'Not yet', role: 'cancel' },
        { text: 'Confirm', role: 'confirm' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }

    this.isSubmitting = true;
    this.ordersService.confirmOrder(order.id).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.analytics.track('order_released', { order_id: order.id, trigger: 'customer' });
        void this.toast.show('Delivery confirmed. Thank you!');
        this.load();
      },
      error: (error) => {
        this.isSubmitting = false;
        void this.toast.show(readApiError(error, 'Could not confirm the order.'));
      }
    });
  }

  async cancelOrder(): Promise<void> {
    const order = this.order;
    if (!order || this.isSubmitting) {
      return;
    }

    const paid = order.status === 'PAID';
    const alert = await this.alerts.create({
      header: 'Cancel this order?',
      message: paid
        ? 'The designer has not accepted it yet, so you get a full refund.'
        : 'Nothing has been paid yet.',
      inputs: [
        {
          name: 'note',
          type: 'textarea',
          placeholder: 'Reason (optional)'
        }
      ],
      buttons: [
        { text: 'Keep order', role: 'cancel' },
        { text: 'Cancel order', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss<{ values?: { note?: string } }>();
    if (role !== 'destructive') {
      return;
    }

    this.isSubmitting = true;
    const note = data?.values?.note?.trim() || undefined;
    this.ordersService.cancelOrder(order.id, note).subscribe({
      next: ({ data: result }) => {
        this.isSubmitting = false;
        void this.toast.show(cancelMessage(result?.refund, order.currency), 5000);
        this.load();
      },
      error: (error) => {
        this.isSubmitting = false;
        void this.toast.show(readApiError(error, 'Could not cancel the order.'));
      }
    });
  }

  requestReturn(): void {
    const order = this.order;
    const reason = this.returnReason.trim();
    if (!order || !reason || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    this.returnsService.request(order.id, reason).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.analytics.track('dispute_opened', { order_id: order.id, kind: 'return' });
        this.returnReason = '';
        void this.toast.show('Return requested. Steeze will arrange a courier.');
        this.load();
      },
      error: (error) => {
        this.isSubmitting = false;
        void this.toast.show(readApiError(error, 'Could not request a return.'));
      }
    });
  }
}

function cancelMessage(refund: RefundOutcome | undefined, currency: string): string {
  switch (refund?.status) {
    case 'refunded':
      return `Order cancelled. ${
        refund.amount ? formatMoney(refund.amount, currency) + ' is' : 'Your money is'
      } on its way back to you.`;
    case 'pending':
      return 'Order cancelled. Your refund is queued and Steeze will send it shortly.';
    default:
      return 'Order cancelled.';
  }
}
