import { Component } from '@angular/core';
import {
  AlertController,
  InfiniteScrollCustomEvent,
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { PayoutsService } from '../../core/services/payouts.service';
import { DesignerService } from '../../core/services/designer.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import {
  DesignerBalance,
  PayoutAccount,
  Withdrawal
} from '../../core/models/designer.models';
import { readApiError } from '../../core/services/api-error';
import { formatMoney, MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

// Paystack does not send transfers below NGN 100.
const MINIMUM_WITHDRAWAL = 100;
const PAGE_SIZE = 20;

@Component({
  selector: 'app-wallet',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    DatePipe,
    RouterLink,
    MoneyPipe,
    StatusPillComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './wallet.page.html',
  styleUrl: './wallet.page.scss'
})
export class WalletPage {
  readonly minimumWithdrawal = MINIMUM_WITHDRAWAL;

  balance: DesignerBalance | null = null;
  account: PayoutAccount | null = null;
  pendingEarnings = 0;
  withdrawals: Withdrawal[] = [];
  page = 1;
  hasMore = false;

  isLoading = true;
  isWithdrawing = false;
  errorMessage = '';

  constructor(
    private readonly payouts: PayoutsService,
    private readonly designerService: DesignerService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  get canWithdraw(): boolean {
    return (
      !!this.account &&
      (this.balance?.availableBalance ?? 0) >= MINIMUM_WITHDRAWAL
    );
  }

  /** Back from the bank account page, the account may have changed. */
  ionViewWillEnter(): void {
    if (this.isDesigner) {
      this.load();
    }
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.page = 1;

    forkJoin({
      balance: this.payouts.getBalance(),
      account: this.payouts.getAccount().pipe(catchError(() => of(null))),
      earnings: this.designerService.getEarnings().pipe(catchError(() => of(null))),
      withdrawals: this.payouts
        .listWithdrawals({ page: 1, limit: PAGE_SIZE })
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ balance, account, earnings, withdrawals }) => {
        this.balance = balance.data;
        this.account = account?.data ?? null;
        this.pendingEarnings = earnings?.data.pendingEarnings ?? 0;
        this.withdrawals = withdrawals?.data ?? [];
        this.hasMore = !!withdrawals && withdrawals.meta.page < withdrawals.meta.totalPages;
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your balance.');
        this.isLoading = false;
        done?.();
      }
    });
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.payouts.listWithdrawals({ page: this.page, limit: PAGE_SIZE }).subscribe({
      next: ({ data, meta }) => {
        this.withdrawals = [...this.withdrawals, ...data];
        this.hasMore = meta.page < meta.totalPages;
        void event.target.complete();
      },
      error: () => {
        this.hasMore = false;
        void event.target.complete();
      }
    });
  }

  async withdraw(): Promise<void> {
    const available = this.balance?.availableBalance ?? 0;
    if (!this.canWithdraw || !this.account) {
      return;
    }

    const alert = await this.alerts.create({
      header: 'Withdraw',
      message: `Up to ${formatMoney(available)} to ${this.account.bankName} ${this.account.accountNumberMasked}. Steeze reviews each withdrawal before sending it.`,
      inputs: [
        {
          name: 'amount',
          type: 'number',
          min: MINIMUM_WITHDRAWAL,
          max: available,
          value: Math.floor(available),
          placeholder: 'Amount'
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Withdraw',
          role: 'confirm',
          handler: (values: { amount?: string }) => {
            const amount = Number(values?.amount);
            if (!Number.isFinite(amount) || amount < MINIMUM_WITHDRAWAL) {
              void this.toast.show(`Withdraw at least ${formatMoney(MINIMUM_WITHDRAWAL)}.`);
              return false;
            }
            if (amount > available) {
              void this.toast.show(`You can withdraw up to ${formatMoney(available)}.`);
              return false;
            }
            return true;
          }
        }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss<{ values?: { amount?: string } }>();
    if (role !== 'confirm') {
      return;
    }

    // Two decimal places at most, as the API requires.
    const amount = Math.round(Number(data?.values?.amount) * 100) / 100;
    this.isWithdrawing = true;
    this.payouts.requestWithdrawal(amount).subscribe({
      next: () => {
        this.isWithdrawing = false;
        void this.toast.show(
          `Withdrawal of ${formatMoney(amount)} requested. You will be notified when it is sent.`,
          5000
        );
        this.load();
      },
      error: (error) => {
        this.isWithdrawing = false;
        void this.toast.show(readApiError(error, 'Could not request the withdrawal.'));
      }
    });
  }
}
