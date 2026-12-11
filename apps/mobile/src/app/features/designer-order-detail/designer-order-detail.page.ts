import { Component, OnInit } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { DesignerService } from '../../core/services/designer.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiResponse } from '../../core/models/api.models';
import {
  OrderDetail,
  OrderTransitionResult
} from '../../core/models/order.models';
import { primaryImageUrl } from '../../core/utils/images';
import {
  MeasurementSection,
  measurementSections
} from '../../core/utils/measurements';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusLabelPipe } from '../../shared/pipes/status-label.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

/** The tailor's view of an order: what to make, for whom, and what is next. */
@Component({
  selector: 'app-designer-order-detail',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    DatePipe,
    RouterLink,
    MoneyPipe,
    StatusLabelPipe,
    StatusPillComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './designer-order-detail.page.html',
  styleUrl: './designer-order-detail.page.scss'
})
export class DesignerOrderDetailPage implements OnInit {
  order: OrderDetail | null = null;
  measurements: MeasurementSection[] = [];
  isLoading = true;
  isSubmitting = false;
  errorMessage = '';

  private orderId = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly designerService: DesignerService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  ngOnInit(): void {
    this.orderId = this.route.snapshot.paramMap.get('id') ?? '';
  }

  ionViewWillEnter(): void {
    this.load();
  }

  get image(): string | null {
    return primaryImageUrl(this.order?.design.images);
  }

  /**
   * What the designer is credited, as the API's escrow release works it out:
   * the total less Steeze's commission and the delivery fee (the courier's).
   */
  get payout(): number {
    if (!this.order) {
      return 0;
    }
    return (
      Number(this.order.totalPrice) -
      Number(this.order.platformCommission) -
      Number(this.order.deliveryFee ?? 0)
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
    this.designerService.getOrder(this.orderId).subscribe({
      next: (response) => {
        this.order = response.data;
        this.measurements = measurementSections(response.data.measurementSnapshot);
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

  accept(): void {
    this.run(
      this.designerService.acceptOrder(this.orderId),
      'Order accepted. The customer has been told.'
    );
  }

  start(): void {
    this.run(this.designerService.startOrder(this.orderId), 'Marked as in progress.');
  }

  markReady(): void {
    this.run(
      this.designerService.markReady(this.orderId),
      'Marked ready. Steeze will send a courier.'
    );
  }

  /** Declining refunds the customer, so it asks first and needs a reason. */
  async reject(): Promise<void> {
    if (!this.order || this.isSubmitting) {
      return;
    }

    const alert = await this.alerts.create({
      header: 'Decline this order?',
      message:
        'The customer is refunded in full and told why. This cannot be undone.',
      inputs: [
        {
          name: 'reason',
          type: 'textarea',
          placeholder: 'Why are you declining? (required)'
        }
      ],
      buttons: [
        { text: 'Keep order', role: 'cancel' },
        {
          text: 'Decline',
          role: 'destructive',
          handler: (values: { reason?: string }) => {
            if (!values?.reason?.trim()) {
              void this.toast.show('Give the customer a reason first.');
              return false;
            }
            return true;
          }
        }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss<{
      values?: { reason?: string };
    }>();
    const reason = data?.values?.reason?.trim();
    if (role !== 'destructive' || !reason) {
      return;
    }

    this.run(this.designerService.rejectOrder(this.orderId, reason), (result) => {
      switch (result?.refund?.status) {
        case 'refunded':
          return 'Order declined. The customer has been refunded.';
        case 'pending':
          return 'Order declined. Steeze will send the customer their refund.';
        default:
          return 'Order declined.';
      }
    });
  }

  private run(
    request: Observable<ApiResponse<OrderTransitionResult>>,
    success: string | ((result: OrderTransitionResult | undefined) => string)
  ): void {
    if (!this.order || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    request.subscribe({
      next: (response) => {
        this.isSubmitting = false;
        const message =
          typeof success === 'string' ? success : success(response.data);
        void this.toast.show(message, 4000);
        this.load();
      },
      error: (error) => {
        this.isSubmitting = false;
        void this.toast.show(readApiError(error, 'Could not update the order.'));
      }
    });
  }
}
