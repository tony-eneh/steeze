import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import {
  PaginationMeta,
  RETURN_STATUSES,
  ReturnAction,
  ReturnRequestSummary,
  ReturnStatus
} from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { NairaPipe } from '../../shared/pipes/naira.pipe';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';

interface ReturnActionDef {
  action: ReturnAction;
  label: string;
  from: ReturnStatus[];
  color: 'primary' | 'accent' | 'warn';
  title: string;
  message: string;
  done: string;
}

/** Which actions the API accepts from which return status (apps/api/src/modules/returns/returns.service.ts). */
const RETURN_ACTIONS: ReturnActionDef[] = [
  {
    action: 'approve',
    label: 'Approve',
    from: ['PENDING'],
    color: 'primary',
    title: 'Approve this return?',
    message: 'The customer and designer are told the return is approved and a courier will collect the item.',
    done: 'Return approved.'
  },
  {
    action: 'reject',
    label: 'Reject',
    from: ['PENDING'],
    color: 'warn',
    title: 'Reject this return?',
    message: 'The order goes back to delivered and the customer can still confirm it.',
    done: 'Return rejected.'
  },
  {
    action: 'pickup-dispatched',
    label: 'Courier dispatched',
    from: ['APPROVED'],
    color: 'primary',
    title: 'Courier on the way to the customer?',
    message: 'Record that a courier has been sent to collect the item from the customer.',
    done: 'Courier dispatch recorded.'
  },
  {
    action: 'in-transit',
    label: 'In transit',
    from: ['PICKUP_DISPATCHED'],
    color: 'primary',
    title: 'Item collected?',
    message: 'Record that the courier has the item and is taking it back to the designer.',
    done: 'Return marked in transit.'
  },
  {
    action: 'returned',
    label: 'Complete return',
    from: ['PICKUP_DISPATCHED', 'IN_TRANSIT'],
    color: 'warn',
    title: 'Item back with the designer?',
    message:
      'Completing the return refunds the customer in full through Paystack and, unless you waive it, charges the designer the return courier fee.',
    done: 'Return completed.'
  }
];

@Component({
  selector: 'app-returns',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatTableModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    EnumLabelPipe,
    NairaPipe
  ],
  templateUrl: './returns.component.html'
})
export class ReturnsComponent implements OnInit {
  readonly statuses = RETURN_STATUSES;
  readonly pageSizes = PAGE_SIZES;
  readonly statusControl = new FormControl<ReturnStatus | ''>('', { nonNullable: true });
  readonly displayedColumns = ['order', 'people', 'reason', 'status', 'notes', 'actions'];

  returns: ReturnRequestSummary[] = [];
  meta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = true;
  error = '';
  busyId: string | null = null;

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
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.statusControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => patchQuery(this.router, this.route, { status: status || null, page: null }));
  }

  actionsFor(request: ReturnRequestSummary): ReturnActionDef[] {
    return RETURN_ACTIONS.filter((definition) => definition.from.includes(request.status));
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  run(request: ReturnRequestSummary, definition: ReturnActionDef): void {
    if (this.busyId) {
      return;
    }

    const completing = definition.action === 'returned';
    this.confirm
      .ask({
        title: definition.title,
        message: `${request.order.orderNumber}: ${definition.message}`,
        confirmText: definition.label,
        confirmColor: definition.color,
        noteLabel: 'Admin notes (optional)',
        noteHint: definition.action === 'reject' ? 'Say why, so the team and customer support know.' : undefined,
        noteInitial: request.adminNotes ?? '',
        checkboxLabel: completing ? 'Waive the return courier fee' : undefined,
        checkboxHint: completing
          ? 'Tick when the designer is not at fault (for example, the customer changed their mind).'
          : undefined
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.busyId = request.id;
        this.adminApi
          .updateReturnStatus(request.id, definition.action, {
            adminNotes: result.note,
            waiveCourierFee: completing && result.checked
          })
          .subscribe({
            next: (updated) => {
              this.busyId = null;
              if (completing) {
                this.notify.withRefund(definition.done, updated.refund);
              } else {
                this.notify.success(definition.done);
              }
              this.load();
            },
            error: (error) => {
              this.busyId = null;
              this.notify.error(error, `Could not update the return for ${request.order.orderNumber}.`);
              this.load();
            }
          });
      });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    const status = readOption(params, 'status', RETURN_STATUSES);
    this.statusControl.setValue(status, { emitEvent: false });

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi
      .listReturns({ status, page: readPage(params), limit: readLimit(params) })
      .subscribe({
        next: (response) => {
          this.returns = response.data;
          this.meta = response.meta;
          this.isLoading = false;
        },
        error: (error) => {
          this.returns = [];
          this.error = readApiError(error, 'Could not load return requests.');
          this.isLoading = false;
        }
      });
  }
}
