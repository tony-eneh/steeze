import { Component, Input, OnChanges } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { OrderSummary } from '../../../core/models/api.types';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { NairaPipe } from '../../../shared/pipes/naira.pipe';
import { readApiError } from '../../../shared/utils/api-error';

/**
 * The latest orders of one designer (profile id) or one customer (user id),
 * with a link to the full, filtered orders list.
 */
@Component({
  selector: 'app-person-orders',
  standalone: true,
  imports: [DatePipe, RouterLink, MatButtonModule, MatProgressSpinnerModule, StatusChipComponent, NairaPipe],
  template: `
    <section class="panel">
      <h3>{{ title }}</h3>
      @if (isLoading) {
        <div class="loading"><mat-spinner diameter="24"></mat-spinner></div>
      } @else if (error) {
        <p class="failure">{{ error }}</p>
      } @else {
        @for (order of orders; track order.id) {
          <p class="order-line">
            <a [routerLink]="['/orders', order.id]">{{ order.orderNumber }}</a>
            <app-status-chip [status]="order.status"></app-status-chip>
            <span class="muted small">
              {{ order.totalPrice | naira }} · {{ order.createdAt | date: 'd MMM y' }}
              · {{ designerId ? order.customer.firstName + ' ' + order.customer.lastName : order.designer.businessName }}
            </span>
          </p>
        } @empty {
          <p class="muted">No orders yet.</p>
        }
        @if (total > orders.length) {
          <a mat-stroked-button routerLink="/orders" [queryParams]="filter">See all {{ total }} orders</a>
        } @else if (total > 0) {
          <a class="small" routerLink="/orders" [queryParams]="filter">Open in Orders</a>
        }
      }
    </section>
  `,
  styles: [
    `
      .order-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0 0 0.75rem; }
    `
  ]
})
export class PersonOrdersComponent implements OnChanges {
  @Input() title = 'Orders';
  /** Designer profile id. */
  @Input() designerId?: string;
  /** Customer user id. */
  @Input() customerId?: string;
  @Input() limit = 8;

  orders: OrderSummary[] = [];
  total = 0;
  isLoading = true;
  error = '';

  constructor(private adminApi: AdminApiService) {}

  get filter(): Record<string, string> {
    return this.designerId ? { designerId: this.designerId } : { customerId: this.customerId ?? '' };
  }

  ngOnChanges(): void {
    if (!this.designerId && !this.customerId) {
      return;
    }
    this.isLoading = true;
    this.error = '';
    this.adminApi
      .listOrders({ designerId: this.designerId, customerId: this.customerId, limit: this.limit })
      .subscribe({
        next: (response) => {
          this.orders = response.data;
          this.total = response.meta.total;
          this.isLoading = false;
        },
        error: (error) => {
          this.error = readApiError(error, 'Could not load orders.');
          this.isLoading = false;
        }
      });
  }
}
