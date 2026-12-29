import { Component, inject } from '@angular/core';
import {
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
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ReturnsService } from '../../core/services/returns.service';
import { OrdersService } from '../../core/services/orders.service';
import { SettingsService } from '../../core/services/settings.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ReturnRequest } from '../../core/models/engagement.models';
import { OrderSummary } from '../../core/models/order.models';
import { readApiError } from '../../core/services/api-error';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { AnalyticsService } from '../../core/services/analytics.service';

@Component({
  selector: 'app-returns',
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
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
    DatePipe,
    FormsModule,
    StatusPillComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './returns.page.html',
  styleUrl: './returns.page.scss'
})
export class ReturnsPage {
  private readonly analytics = inject(AnalyticsService);

  returns: ReturnRequest[] = [];
  /** Delivered orders are the ones still inside the return window. */
  eligibleOrders: OrderSummary[] = [];
  returnWindowDays = 2;

  selectedOrderId = '';
  reason = '';

  isLoading = true;
  isSubmitting = false;
  errorMessage = '';

  constructor(
    private readonly returnsService: ReturnsService,
    private readonly ordersService: OrdersService,
    private readonly settings: SettingsService,
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly toast: ToastService
  ) {}

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  ionViewWillEnter(): void {
    this.settings
      .getPublic()
      .subscribe((settings) => (this.returnWindowDays = settings.returnWindowDays));
    this.load();
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.returnsService.list({ limit: 50 }).subscribe({
      next: ({ data }) => {
        this.returns = data ?? [];
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your returns.');
        this.isLoading = false;
        done?.();
      }
    });

    if (!this.isDesigner) {
      this.ordersService.listOrders({ status: 'DELIVERED', limit: 50 }).subscribe({
        next: ({ data }) => {
          this.eligibleOrders = data ?? [];
          if (!this.eligibleOrders.some((order) => order.id === this.selectedOrderId)) {
            this.selectedOrderId = '';
          }
        }
      });
    }
  }

  openOrder(orderId: string): void {
    void this.router.navigate(['/orders', orderId]);
  }

  submit(): void {
    const reason = this.reason.trim();
    if (!this.selectedOrderId || !reason || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    const orderId = this.selectedOrderId;
    this.returnsService.request(orderId, reason).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.analytics.track('dispute_opened', { order_id: orderId, kind: 'return' });
        this.selectedOrderId = '';
        this.reason = '';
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
