import { Component, OnInit } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonRadio,
  IonRadioGroup,
  IonSearchbar,
  IonTitle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PayoutsService } from '../../core/services/payouts.service';
import { ToastService } from '../../core/services/toast.service';
import { Bank, PayoutAccount } from '../../core/models/designer.models';
import { readApiError } from '../../core/services/api-error';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

@Component({
  selector: 'app-bank-account',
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
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonRadio,
    IonRadioGroup,
    IonSearchbar,
    IonTitle,
    IonToolbar,
    FormsModule,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './bank-account.page.html',
  styleUrl: './bank-account.page.scss'
})
export class BankAccountPage implements OnInit {
  banks: Bank[] = [];
  current: PayoutAccount | null = null;
  bankSearch = '';
  bankCode = '';
  accountNumber = '';

  isLoading = true;
  isSaving = false;
  errorMessage = '';

  constructor(
    private readonly payouts: PayoutsService,
    private readonly toast: ToastService,
    private readonly nav: NavController
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get filteredBanks(): Bank[] {
    const query = this.bankSearch.trim().toLowerCase();
    if (!query) {
      return this.banks;
    }
    return this.banks.filter(
      (bank) => bank.name.toLowerCase().includes(query) || bank.code === this.bankCode
    );
  }

  get selectedBank(): Bank | undefined {
    return this.banks.find((bank) => bank.code === this.bankCode);
  }

  get accountNumberValid(): boolean {
    return /^\d{10}$/.test(this.accountNumber.trim());
  }

  get canSave(): boolean {
    return this.accountNumberValid && !!this.bankCode;
  }

  load(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      banks: this.payouts.listBanks(),
      account: this.payouts.getAccount()
    }).subscribe({
      next: ({ banks, account }) => {
        this.banks = [...(banks.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
        this.current = account.data;
        this.bankCode = account.data?.bankCode ?? '';
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load the list of banks.');
        this.isLoading = false;
      }
    });
  }

  save(): void {
    if (!this.canSave || this.isSaving) {
      return;
    }

    this.isSaving = true;
    this.payouts.setAccount(this.bankCode, this.accountNumber.trim()).subscribe({
      next: ({ data }) => {
        this.isSaving = false;
        void this.toast.show(`Saved: ${data.accountName}, ${data.bankName}.`, 4000);
        void this.nav.navigateBack('/wallet');
      },
      error: (error) => {
        this.isSaving = false;
        void this.toast.show(
          readApiError(error, 'Your bank could not confirm that account. Check the number and bank.')
        );
      }
    });
  }
}
