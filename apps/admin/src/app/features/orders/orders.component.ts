import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ORDER_STATUSES, OrderStatus, OrderSummary, PaginationMeta } from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { NairaPipe } from '../../shared/pipes/naira.pipe';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatTableModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatIconModule,
    MatButtonModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    EnumLabelPipe,
    NairaPipe
  ],
  templateUrl: './orders.component.html'
})
export class OrdersComponent implements OnInit {
  readonly statuses = ORDER_STATUSES;
  readonly pageSizes = PAGE_SIZES;
  readonly statusControl = new FormControl<OrderStatus | ''>('', { nonNullable: true });
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly displayedColumns = ['orderNumber', 'customer', 'designer', 'status', 'payment', 'total'];

  orders: OrderSummary[] = [];
  meta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  /** Set when the list is narrowed to one designer (profile id) or one customer (user id). */
  designerId = '';
  customerId = '';
  isLoading = true;
  error = '';

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const status = readOption(params, 'status', ORDER_STATUSES);
      const search = params.get('search') ?? '';
      this.statusControl.setValue(status, { emitEvent: false });
      if (this.searchControl.value.trim() !== search) {
        this.searchControl.setValue(search, { emitEvent: false });
      }
      this.designerId = params.get('designerId') ?? '';
      this.customerId = params.get('customerId') ?? '';
      this.load(status, search, readPage(params), readLimit(params));
    });

    this.statusControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => patchQuery(this.router, this.route, { status: status || null, page: null }));

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => patchQuery(this.router, this.route, { search: search.trim() || null, page: null }));
  }

  /** Who the person filter is for, taken from the rows (every row matches it). */
  get personFilterLabel(): string {
    const first = this.orders[0];
    if (this.designerId) {
      return `Designer: ${first?.designer.businessName ?? 'selected designer'}`;
    }
    return `Customer: ${first ? `${first.customer.firstName} ${first.customer.lastName}` : 'selected customer'}`;
  }

  get personLink(): string[] {
    return this.designerId ? ['/designers', this.designerId] : ['/users', this.customerId];
  }

  clearPersonFilter(): void {
    patchQuery(this.router, this.route, { designerId: null, customerId: null, page: null });
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  open(order: OrderSummary): void {
    this.router.navigate(['/orders', order.id]);
  }

  retry(): void {
    const params = this.route.snapshot.queryParamMap;
    this.load(this.statusControl.value, this.searchControl.value, readPage(params), readLimit(params));
  }

  private load(status: OrderStatus | '', search: string, page: number, limit: number): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi
      .listOrders({
        status,
        search,
        page,
        limit,
        designerId: this.designerId || undefined,
        customerId: this.customerId || undefined
      })
      .subscribe({
      next: (response) => {
        this.orders = response.data;
        this.meta = response.meta;
        this.isLoading = false;
      },
      error: (error) => {
        this.orders = [];
        this.error = readApiError(error, 'Could not load orders.');
        this.isLoading = false;
      }
    });
  }
}
