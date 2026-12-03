import { Component } from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DesignerService } from '../../core/services/designer.service';
import { NotificationsService } from '../../core/services/notifications.service';
import {
  DesignerEarnings,
  DesignerSelf
} from '../../core/models/designer.models';
import { OrderSummary } from '../../core/models/order.models';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

@Component({
  selector: 'app-designer-dashboard',
  standalone: true,
  imports: [
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    RouterLink,
    DecimalPipe,
    MoneyPipe,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './designer-dashboard.page.html',
  styleUrl: './designer-dashboard.page.scss'
})
export class DesignerDashboardPage {
  readonly unreadCount = this.notifications.unreadCount;

  earnings: DesignerEarnings | null = null;
  shop: DesignerSelf | null = null;
  newOrders: OrderSummary[] = [];
  isLoading = true;
  errorMessage = '';

  constructor(
    private readonly designerService: DesignerService,
    private readonly notifications: NotificationsService
  ) {}

  ionViewWillEnter(): void {
    this.load();
    this.notifications.refreshUnreadCount();
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      earnings: this.designerService.getEarnings(),
      shop: this.designerService.getMyProfile().pipe(catchError(() => of(null))),
      orders: this.designerService
        .listOrders({ status: 'PAID', limit: 5 })
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ earnings, shop, orders }) => {
        this.earnings = earnings.data;
        this.shop = shop?.data ?? this.shop;
        this.newOrders = orders?.data ?? [];
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your dashboard.');
        this.isLoading = false;
        done?.();
      }
    });
  }
}
