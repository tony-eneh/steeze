import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../shared/components/copy-id/copy-id.component';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { NairaPipe, formatNaira } from '../../shared/pipes/naira.pipe';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';
import { AdminApiService } from '../../core/services/admin-api.service';
import {
  PAYMENT_STATUSES,
  PaginationMeta,
  PaymentStatus,
  PaymentWithOrder,
  PaymentsOverview
} from '../../core/models/api.types';

type PaymentsTab = 'all' | 'refunds';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatTableModule,
    MatTabsModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatCardComponent,
    StatusChipComponent,
    CopyIdComponent,
    EnumLabelPipe,
    NairaPipe
  ],
  templateUrl: './payments.component.html'
})
export class PaymentsComponent implements OnInit {
  readonly statuses = PAYMENT_STATUSES;
  readonly pageSizes = PAGE_SIZES;
  readonly statusControl = new FormControl<PaymentStatus | ''>('', { nonNullable: true });
  readonly paymentColumns = ['order', 'people', 'amount', 'status', 'reference', 'dates'];
  readonly refundColumns = ['order', 'customer', 'amount', 'since', 'actions'];

  overview?: PaymentsOverview;
  tab: PaymentsTab = 'all';
  rows: PaymentWithOrder[] = [];
  meta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = true;
  error = '';
  refundingId: string | null = null;

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private route: ActivatedRoute,
    private router: Router,
    private confirm: ConfirmDialogService,
    private notify: NotifyService,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.loadOverview();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.statusControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => patchQuery(this.router, this.route, { status: status || null, page: null }));
  }

  get tabIndex(): number {
    return this.tab === 'refunds' ? 1 : 0;
  }

  selectTab(index: number): void {
    patchQuery(this.router, this.route, { tab: index === 1 ? 'refunds' : null, status: null, page: null });
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  sendRefund(payment: PaymentWithOrder): void {
    if (this.refundingId) {
      return;
    }

    const customer = payment.order.customer;
    this.confirm
      .ask({
        title: 'Send this refund?',
        message: `${formatNaira(payment.amount)} goes back to ${customer.firstName} ${customer.lastName} for order ${payment.order.orderNumber}, through Paystack.`,
        confirmText: 'Send refund',
        confirmColor: 'warn'
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.refundingId = payment.id;
        this.adminApi.sendRefund(payment.id).subscribe({
          next: (outcome) => {
            this.refundingId = null;
            this.notify.success(`Refund of ${formatNaira(outcome.amount ?? payment.amount)} sent for ${payment.order.orderNumber}.`);
            this.load();
            this.loadOverview();
          },
          error: (error) => {
            this.refundingId = null;
            this.notify.error(error, 'The refund could not be sent.');
          }
        });
      });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    this.tab = params.get('tab') === 'refunds' ? 'refunds' : 'all';
    const status = readOption(params, 'status', PAYMENT_STATUSES);
    this.statusControl.setValue(status, { emitEvent: false });
    const page = { page: readPage(params), limit: readLimit(params) };

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    const source =
      this.tab === 'refunds' ? this.adminApi.listRefundsDue(page) : this.adminApi.listPayments({ ...page, status });
    this.request = source.subscribe({
      next: (response) => {
        this.rows = response.data;
        this.meta = response.meta;
        this.isLoading = false;
      },
      error: (error) => {
        this.rows = [];
        this.error = readApiError(error, 'Could not load payments.');
        this.isLoading = false;
      }
    });
  }

  private loadOverview(): void {
    this.adminApi.getPaymentsOverview().subscribe({
      next: (overview) => (this.overview = overview),
      error: (error) => this.notify.error(error, 'Could not load the payments overview.')
    });
  }
}
