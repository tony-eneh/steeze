import { Component, OnDestroy, OnInit } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonChip,
  IonContent,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonThumbnail,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { DesignerService } from '../../core/services/designer.service';
import {
  ORDER_STATUSES,
  OrderSummary
} from '../../core/models/order.models';
import { statusLabel } from '../../core/utils/status';
import { primaryImageUrl } from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

const PAGE_SIZE = 20;

/** Orders a designer never sees: they are not paid yet. */
const HIDDEN_STATUSES = ['PENDING_PAYMENT'];

@Component({
  selector: 'app-designer-orders',
  standalone: true,
  imports: [
    IonChip,
    IonContent,
    IonHeader,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonSearchbar,
    IonThumbnail,
    IonTitle,
    IonToolbar,
    DatePipe,
    FormsModule,
    RouterLink,
    MoneyPipe,
    StatusPillComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './designer-orders.page.html',
  styleUrl: './designer-orders.page.scss'
})
export class DesignerOrdersPage implements OnInit, OnDestroy {
  readonly filters = [
    { value: '', label: 'All' },
    ...ORDER_STATUSES.filter((status) => !HIDDEN_STATUSES.includes(status)).map(
      (status) => ({ value: status, label: statusLabel(status, 'designer-order') })
    )
  ];

  orders: OrderSummary[] = [];
  status = '';
  search = '';
  page = 1;
  hasMore = false;
  isLoading = true;
  errorMessage = '';

  private readonly searchChanges = new Subject<void>();
  private readonly subscriptions = new Subscription();
  private request?: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly designerService: DesignerService
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.searchChanges.pipe(debounceTime(350)).subscribe(() => this.reload())
    );

    // The dashboard's counters link here with ?status=.
    this.subscriptions.add(
      this.route.queryParamMap.subscribe((params) => {
        const status = params.get('status');
        if (status !== null && status !== this.status) {
          this.status = status;
          this.reload();
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.request?.unsubscribe();
  }

  ionViewWillEnter(): void {
    this.reload();
  }

  thumbnail(order: OrderSummary): string | null {
    return primaryImageUrl(order.design?.images);
  }

  setStatus(status: string): void {
    if (status === this.status) {
      return;
    }
    this.status = status;
    this.reload();
  }

  onSearchChange(): void {
    this.searchChanges.next();
  }

  refresh(event: RefresherCustomEvent): void {
    this.reload(() => void event.target.complete());
  }

  reload(done?: () => void): void {
    this.page = 1;
    this.fetch(false, done);
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetch(true, () => void event.target.complete());
  }

  private fetch(append: boolean, done?: () => void): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.errorMessage = '';

    this.request = this.designerService
      .listOrders({
        status: this.status || undefined,
        search: this.search.trim() || undefined,
        page: this.page,
        limit: PAGE_SIZE
      })
      .subscribe({
        next: ({ data, meta }) => {
          const visible = data.filter(
            (order) => !HIDDEN_STATUSES.includes(order.status)
          );
          this.orders = append ? [...this.orders, ...visible] : visible;
          this.hasMore = meta.page < meta.totalPages;
          this.isLoading = false;
          done?.();
        },
        error: (error) => {
          this.errorMessage = readApiError(error, 'Unable to load your orders.');
          this.isLoading = false;
          done?.();
        }
      });
  }
}
