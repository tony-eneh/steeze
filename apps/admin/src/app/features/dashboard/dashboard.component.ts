import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { BaseChartDirective, provideCharts } from 'ng2-charts';
import { BarController, BarElement, CategoryScale, ChartConfiguration, LinearScale, Tooltip } from 'chart.js';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { NairaPipe } from '../../shared/pipes/naira.pipe';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';
import { enumLabel } from '../../shared/utils/enum-label';
import { AdminApiService } from '../../core/services/admin-api.service';
import {
  AutoConfirmResult,
  DashboardStats,
  ORDER_STATUSES,
  OrdersStats,
  PaymentsOverview
} from '../../core/models/api.types';

interface AttentionItem {
  label: string;
  caption: string;
  count: number;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
}

const INDIGO_700 = '#22306b';
const INDIGO_900 = '#141b3d';
const INK_600 = '#52525f';
const LINEN_200 = '#eae1d2';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule, BaseChartDirective, StatCardComponent, NairaPipe],
  providers: [provideCharts({ registerables: [BarController, BarElement, CategoryScale, LinearScale, Tooltip] })],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {
  stats?: DashboardStats;
  payments?: PaymentsOverview;
  ordersStats: OrdersStats = {};
  statusRows: { status: string; label: string; count: number }[] = [];
  attention: AttentionItem[] = [];
  isLoading = true;
  error = '';

  autoConfirmRunning = false;
  autoConfirmResult?: AutoConfirmResult & { ranAt: Date };

  barChartData: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };

  readonly barChartOptions: ChartConfiguration<'bar'>['options'] = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: INDIGO_900,
        titleFont: { family: 'Inter', weight: 'bold' },
        bodyFont: { family: 'Inter' },
        displayColors: false,
        callbacks: {
          label: (item) => `${item.formattedValue} order${item.raw === 1 ? '' : 's'}`
        }
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: LINEN_200 },
        ticks: { precision: 0, color: INK_600, font: { family: 'Inter', size: 12 } }
      },
      y: {
        border: { display: false },
        grid: { display: false },
        ticks: { color: INK_600, font: { family: 'Inter', size: 12 } }
      }
    }
  };

  constructor(
    private adminApi: AdminApiService,
    private confirm: ConfirmDialogService,
    private notify: NotifyService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading = !this.stats;
    this.error = '';
    forkJoin({
      stats: this.adminApi.getDashboardStats(),
      orders: this.adminApi.getOrdersStats(),
      payments: this.adminApi.getPaymentsOverview()
    }).subscribe({
      next: ({ stats, orders, payments }) => {
        this.stats = stats;
        this.ordersStats = orders;
        this.payments = payments;
        this.attention = this.buildAttention(stats, orders);
        this.buildChart(orders);
        this.isLoading = false;
      },
      error: (error) => {
        this.error = readApiError(error, 'Could not load the dashboard.');
        this.isLoading = false;
      }
    });
  }

  runAutoConfirm(): void {
    if (this.autoConfirmRunning) {
      return;
    }

    this.confirm
      .ask({
        title: 'Run auto-confirm now?',
        message:
          'Delivered orders whose confirmation window has ended are confirmed now, and their escrow is released to the designers. This also runs on a schedule; use this to catch up.',
        confirmText: 'Run auto-confirm'
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.autoConfirmRunning = true;
        this.adminApi.runAutoConfirm().subscribe({
          next: (outcome) => {
            this.autoConfirmRunning = false;
            this.autoConfirmResult = { ...outcome, ranAt: new Date() };
            this.notify.success(
              outcome.found
                ? `Auto-confirm: ${outcome.confirmed} of ${outcome.found} orders confirmed.`
                : 'Auto-confirm: no delivered orders were due.'
            );
            this.load();
          },
          error: (error) => {
            this.autoConfirmRunning = false;
            this.notify.error(error, 'Auto-confirm did not run.');
          }
        });
      });
  }

  private buildAttention(stats: DashboardStats, orders: OrdersStats): AttentionItem[] {
    return [
      {
        label: 'Ready for pickup',
        caption: 'Send a courier to the designer',
        count: orders['READY_FOR_PICKUP'] ?? 0,
        icon: 'inventory_2',
        route: '/orders',
        queryParams: { status: 'READY_FOR_PICKUP' }
      },
      {
        label: 'Picked up',
        caption: 'Mark in transit when on the road',
        count: orders['PICKED_UP'] ?? 0,
        icon: 'two_wheeler',
        route: '/orders',
        queryParams: { status: 'PICKED_UP' }
      },
      {
        label: 'In transit',
        caption: 'Mark delivered on arrival',
        count: orders['IN_TRANSIT'] ?? 0,
        icon: 'local_shipping',
        route: '/orders',
        queryParams: { status: 'IN_TRANSIT' }
      },
      {
        label: 'Returns to handle',
        caption: 'Pending or approved returns',
        count: stats.pendingReturns,
        icon: 'assignment_return',
        route: '/returns'
      },
      {
        label: 'Designers to verify',
        caption: 'Shops waiting for a decision',
        count: stats.unverifiedDesigners,
        icon: 'how_to_reg',
        route: '/designers',
        queryParams: { verified: 'false' }
      },
      {
        label: 'Withdrawals to approve',
        caption: 'Designer payout requests',
        count: stats.pendingWithdrawals,
        icon: 'outbox',
        route: '/payouts',
        queryParams: { status: 'PENDING' }
      },
      {
        label: 'Refunds due',
        caption: 'Customers owed money back',
        count: stats.refundsDue,
        icon: 'currency_exchange',
        route: '/payments',
        queryParams: { tab: 'refunds' }
      }
    ];
  }

  /** Every status the API counts, in lifecycle order, as one indigo series. */
  private buildChart(orders: OrdersStats): void {
    const known = ORDER_STATUSES as readonly string[];
    const statuses = [...known, ...Object.keys(orders).filter((status) => !known.includes(status))];
    this.statusRows = statuses.map((status) => ({ status, label: enumLabel(status), count: orders[status] ?? 0 }));

    this.barChartData = {
      labels: this.statusRows.map((row) => row.label),
      datasets: [
        {
          label: 'Orders',
          data: this.statusRows.map((row) => row.count),
          backgroundColor: INDIGO_700,
          hoverBackgroundColor: INDIGO_900,
          borderRadius: 4,
          borderSkipped: 'start',
          barPercentage: 0.7,
          categoryPercentage: 0.9,
          maxBarThickness: 18
        }
      ]
    };
  }
}
