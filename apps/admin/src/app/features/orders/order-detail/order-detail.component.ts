import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe, LowerCasePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { AuthService } from '../../../core/services/auth.service';
import { OrderDetail, StatusHistoryEntry } from '../../../core/models/api.types';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../../shared/components/copy-id/copy-id.component';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EnumLabelPipe } from '../../../shared/pipes/enum-label.pipe';
import { NairaPipe } from '../../../shared/pipes/naira.pipe';
import { NotifyService } from '../../../shared/services/notify.service';
import { readApiError } from '../../../shared/utils/api-error';
import { enumLabel } from '../../../shared/utils/enum-label';
import { OrderActionDef, actionsFor } from './order-actions';

interface Fact {
  label: string;
  value: string;
}

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    DatePipe,
    LowerCasePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    CopyIdComponent,
    EnumLabelPipe,
    NairaPipe
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss'
})
export class OrderDetailComponent implements OnInit {
  order?: OrderDetail;
  isLoading = true;
  error = '';
  busyAction: string | null = null;

  courierActions: OrderActionDef[] = [];
  overrideActions: OrderActionDef[] = [];
  measurements: Fact[] = [];

  private orderId = '';

  constructor(
    private route: ActivatedRoute,
    private adminApi: AdminApiService,
    private authService: AuthService,
    private confirm: ConfirmDialogService,
    private notify: NotifyService,
    private title: Title,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.orderId = params.get('id') ?? '';
      this.order = undefined;
      this.load();
    });
  }

  load(): void {
    this.isLoading = !this.order;
    this.error = '';
    this.adminApi.getOrder(this.orderId).subscribe({
      next: (order) => {
        this.order = order;
        this.courierActions = actionsFor(order.status).filter((a) => a.group === 'courier');
        this.overrideActions = actionsFor(order.status).filter((a) => a.group === 'override');
        this.measurements = flattenMeasurements(order.measurementSnapshot);
        this.title.setTitle(`${order.orderNumber} | Steeze Admin`);
        this.isLoading = false;
      },
      error: (error) => {
        this.error = readApiError(error, 'Could not load this order.');
        this.isLoading = false;
      }
    });
  }

  run(definition: OrderActionDef): void {
    const order = this.order;
    if (!order || this.busyAction) {
      return;
    }

    this.confirm
      .ask({
        title: definition.title,
        message: `${order.orderNumber}: ${definition.message}`,
        confirmText: definition.confirmText,
        confirmColor: definition.color,
        noteLabel: 'Note for the order history (optional)',
        noteHint: 'The customer and designer can see this note.'
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.busyAction = definition.action;
        this.adminApi.updateOrderStatus(order.id, definition.action, result.note).subscribe({
          next: (updated) => {
            this.busyAction = null;
            const message = `${order.orderNumber} is now ${enumLabel(updated.status).toLowerCase()}.`;
            if (definition.refunds) {
              this.notify.withRefund(message, updated.refund);
            } else {
              this.notify.success(message);
            }
            this.load();
          },
          error: (error) => {
            this.busyAction = null;
            this.notify.error(error, `Could not ${definition.label.toLowerCase()}.`);
            this.load();
          }
        });
      });
  }

  /** Who made a status change: the customer, the designer, the system or an admin. */
  actor(entry: StatusHistoryEntry): string {
    const order = this.order;
    if (!entry.changedBy) {
      return '';
    }
    if (entry.changedBy === 'SYSTEM') {
      return 'System';
    }
    if (entry.changedBy === this.authService.currentUser?.id) {
      return 'You';
    }
    if (order && entry.changedBy === order.customerId) {
      return 'Customer';
    }
    if (order && entry.changedBy === order.designer.userId) {
      return 'Designer';
    }
    return 'Admin';
  }

  /** What escrow releases to the designer: the total less commission and the delivery fee (which pays the courier). */
  designerShare(order: OrderDetail): number {
    return Number(order.totalPrice) - Number(order.platformCommission) - Number(order.deliveryFee ?? 0);
  }

  isNonZero(value: string | number | null | undefined): boolean {
    return Number(value ?? 0) !== 0;
  }

  addressLines(order: OrderDetail): string[] {
    const address = order.deliveryAddress;
    if (!address) {
      return [];
    }
    return [
      address.street,
      [address.city, address.state].filter(Boolean).join(', '),
      [address.country, address.postalCode].filter(Boolean).join(' ')
    ].filter((line): line is string => !!line);
  }
}

/** Measurement snapshots are free-form JSON from Open Tailor: show them as label and value pairs. */
function flattenMeasurements(snapshot: unknown): Fact[] {
  const facts: Fact[] = [];

  const visit = (value: unknown, path: string[]): void => {
    if (facts.length >= 80) {
      return;
    }
    if (value === null || value === undefined || value === '') {
      return;
    }
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item !== 'object' || item === null)) {
        facts.push({ label: labelFor(path), value: value.join(', ') });
      } else {
        value.forEach((item, index) => visit(item, [...path, String(index + 1)]));
      }
      return;
    }
    if (typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([key, inner]) => {
        if (!SKIPPED_KEYS.has(key)) {
          visit(inner, TRANSPARENT_KEYS.has(key) ? path : [...path, key]);
        }
      });
      return;
    }
    facts.push({ label: labelFor(path), value: String(value) });
  };

  visit(snapshot, []);
  return facts;
}

const SKIPPED_KEYS = new Set(['id', '_id', 'userId', 'createdAt', 'updatedAt', '__v']);
/** Wrapper objects whose name adds nothing to the label ("Measurements chest" becomes "Chest"). */
const TRANSPARENT_KEYS = new Set(['measurements', 'data']);

function labelFor(path: string[]): string {
  const text = path
    .join(' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Value';
}
