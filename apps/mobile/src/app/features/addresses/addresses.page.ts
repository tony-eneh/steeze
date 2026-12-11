import { Component } from '@angular/core';
import {
  AlertController,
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
  IonTitle,
  IonToggle,
  IonToolbar
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { AccountService } from '../../core/services/account.service';
import { ToastService } from '../../core/services/toast.service';
import { Address, AddressPayload } from '../../core/models/account.models';
import { readApiError } from '../../core/services/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';

const EMPTY_FORM = {
  label: '',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  isDefault: false
};

@Component({
  selector: 'app-addresses',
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
    IonTitle,
    IonToggle,
    IonToolbar,
    FormsModule,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent,
    StatusPillComponent
  ],
  templateUrl: './addresses.page.html',
  styleUrl: './addresses.page.scss'
})
export class AddressesPage {
  addresses: Address[] = [];
  form = { ...EMPTY_FORM };
  editingId = '';

  isLoading = true;
  isSaving = false;
  errorMessage = '';

  constructor(
    private readonly accountService: AccountService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  ionViewWillEnter(): void {
    this.load();
  }

  get canSave(): boolean {
    return [this.form.street, this.form.city, this.form.state].every(
      (value) => value.trim().length > 0
    );
  }

  load(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.accountService.listAddresses().subscribe({
      next: (response) => {
        this.addresses = response.data ?? [];
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your addresses.');
        this.isLoading = false;
      }
    });
  }

  edit(address: Address): void {
    this.editingId = address.id;
    this.form = {
      label: address.label ?? '',
      street: address.street,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode ?? '',
      isDefault: address.isDefault
    };
  }

  resetForm(): void {
    this.editingId = '';
    this.form = { ...EMPTY_FORM };
  }

  save(): void {
    if (!this.canSave || this.isSaving) {
      return;
    }

    const payload: AddressPayload = {
      label: this.form.label.trim() || undefined,
      street: this.form.street.trim(),
      city: this.form.city.trim(),
      state: this.form.state.trim(),
      postalCode: this.form.postalCode.trim() || undefined,
      isDefault: this.form.isDefault
    };

    this.isSaving = true;
    const request = this.editingId
      ? this.accountService.updateAddress(this.editingId, payload)
      : this.accountService.createAddress(payload);

    request.subscribe({
      next: () => {
        this.isSaving = false;
        void this.toast.show(this.editingId ? 'Address updated.' : 'Address saved.');
        this.resetForm();
        this.load();
      },
      error: (error) => {
        this.isSaving = false;
        void this.toast.show(readApiError(error, 'Could not save the address.'));
      }
    });
  }

  makeDefault(address: Address): void {
    this.accountService.updateAddress(address.id, { isDefault: true }).subscribe({
      next: () => {
        void this.toast.show('Default delivery address updated.');
        this.load();
      },
      error: (error) => {
        void this.toast.show(readApiError(error, 'Could not update the address.'));
      }
    });
  }

  async remove(address: Address): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Delete address',
      message: `Remove ${address.label || address.street}? Orders already placed still go to the address they were placed with.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    this.accountService.deleteAddress(address.id).subscribe({
      next: () => {
        if (this.editingId === address.id) {
          this.resetForm();
        }
        void this.toast.show('Address deleted.');
        this.load();
      },
      error: (error) => {
        void this.toast.show(readApiError(error, 'Could not delete the address.'));
      }
    });
  }
}
