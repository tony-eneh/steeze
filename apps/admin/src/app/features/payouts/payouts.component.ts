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
  WITHDRAWAL_STATUSES,
  Withdrawal,
  WithdrawalAction,
  WithdrawalStatus
} from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../shared/components/copy-id/copy-id.component';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { NairaPipe, formatNaira } from '../../shared/pipes/naira.pipe';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';
import { enumLabel } from '../../shared/utils/enum-label';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';

interface WithdrawalActionDef {
  action: WithdrawalAction;
  label: string;
  from: WithdrawalStatus[];
  color: 'primary' | 'accent' | 'warn';
  flat?: boolean;
  title: string;
  message: (withdrawal: Withdrawal) => string;
  noteLabel: string;
}

/** Valid from-statuses follow apps/api/src/modules/payments/payouts.service.ts. */
const WITHDRAWAL_ACTIONS: WithdrawalActionDef[] = [
  {
    action: 'approve',
    label: 'Approve and pay',
    from: ['PENDING'],
    color: 'primary',
    flat: true,
    title: 'Send this payout?',
    message: (w) =>
      `${formatNaira(w.amount)} goes to ${w.accountName} (${w.bankName}, ${w.accountNumber}) as a Paystack transfer.`,
    noteLabel: 'Note for the designer (optional)'
  },
  {
    action: 'reject',
    label: 'Reject',
    from: ['PENDING'],
    color: 'warn',
    title: 'Reject this withdrawal?',
    message: (w) => `${formatNaira(w.amount)} goes back to ${w.designer.businessName}'s available balance.`,
    noteLabel: 'Reason, shown to the designer'
  },
  {
    action: 'mark-paid',
    label: 'Mark paid',
    from: ['PENDING', 'PROCESSING'],
    color: 'accent',
    title: 'Paid outside Paystack?',
    message: (w) =>
      `Record that ${formatNaira(w.amount)} reached ${w.accountName} another way, for example a manual bank transfer. Nothing is sent.`,
    noteLabel: 'Payment reference or note (optional)'
  }
];

@Component({
  selector: 'app-payouts',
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
    CopyIdComponent,
    EnumLabelPipe,
    NairaPipe
  ],
  templateUrl: './payouts.component.html'
})
export class PayoutsComponent implements OnInit {
  readonly statuses = WITHDRAWAL_STATUSES;
  readonly pageSizes = PAGE_SIZES;
  readonly statusControl = new FormControl<WithdrawalStatus | ''>('', { nonNullable: true });
  readonly displayedColumns = ['requested', 'designer', 'amount', 'bank', 'status', 'notes', 'actions'];

  withdrawals: Withdrawal[] = [];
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

  actionsFor(withdrawal: Withdrawal): WithdrawalActionDef[] {
    return WITHDRAWAL_ACTIONS.filter((definition) => definition.from.includes(withdrawal.status));
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  run(withdrawal: Withdrawal, definition: WithdrawalActionDef): void {
    if (this.busyId) {
      return;
    }

    this.confirm
      .ask({
        title: definition.title,
        message: definition.message(withdrawal),
        confirmText: definition.label,
        confirmColor: definition.color === 'accent' ? 'primary' : definition.color,
        noteLabel: definition.noteLabel
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.busyId = withdrawal.id;
        this.adminApi.updateWithdrawal(withdrawal.id, definition.action, result.note).subscribe({
          next: (updated) => {
            this.busyId = null;
            const status = enumLabel(updated?.status ?? 'PROCESSING').toLowerCase();
            if (updated?.status === 'FAILED') {
              this.notify.error(null, `The transfer failed${updated.failureReason ? `: ${updated.failureReason}` : '.'}`);
            } else {
              this.notify.success(`Withdrawal for ${withdrawal.designer.businessName} is now ${status}.`);
            }
            this.load();
          },
          error: (error) => {
            this.busyId = null;
            this.notify.error(error, 'Could not update the withdrawal.');
            this.load();
          }
        });
      });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    const status = readOption(params, 'status', WITHDRAWAL_STATUSES);
    this.statusControl.setValue(status, { emitEvent: false });

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi
      .listWithdrawals({ status, page: readPage(params), limit: readLimit(params) })
      .subscribe({
        next: (response) => {
          this.withdrawals = response.data;
          this.meta = response.meta;
          this.isLoading = false;
        },
        error: (error) => {
          this.withdrawals = [];
          this.error = readApiError(error, 'Could not load withdrawals.');
          this.isLoading = false;
        }
      });
  }
}
