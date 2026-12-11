import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { MeasurementsService } from '../../core/services/measurements.service';
import { AccountService } from '../../core/services/account.service';
import { ToastService } from '../../core/services/toast.service';
import {
  MEASUREMENT_GROUPS,
  MeasurementGender,
  MeasurementLinkResult,
  MeasurementRecord,
  MeasurementUnit
} from '../../core/models/account.models';
import {
  MeasurementSection,
  measurementSections
} from '../../core/utils/measurements';
import { readApiError } from '../../core/services/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

interface MeasurementForm {
  gender: MeasurementGender;
  unit: MeasurementUnit;
  values: Record<string, number | string | null>;
}

@Component({
  selector: 'app-measurements',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
    FormsModule,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './measurements.page.html',
  styleUrl: './measurements.page.scss'
})
export class MeasurementsPage {
  readonly groups = MEASUREMENT_GROUPS;

  linkedEmail: string | null = null;
  accountEmail = '';
  record: MeasurementRecord | null = null;
  sections: MeasurementSection[] = [];

  editing = false;
  form: MeasurementForm = { gender: 'female', unit: 'cm', values: {} };

  linkEmailInput = '';
  codeSentTo = '';
  codeExpiresIn = 0;
  code = '';

  isLoading = true;
  isSaving = false;
  isLinking = false;
  loadError = '';

  constructor(
    private readonly measurementsService: MeasurementsService,
    private readonly accountService: AccountService,
    private readonly toast: ToastService
  ) {}

  ionViewWillEnter(): void {
    if (!this.editing) {
      this.load();
    }
  }

  get codeValid(): boolean {
    return /^\d{6}$/.test(this.code.trim());
  }

  load(): void {
    this.isLoading = true;
    this.loadError = '';

    forkJoin({
      profile: this.accountService.getProfile(),
      // Not linked (400) and nothing saved yet (404) are normal states.
      record: this.measurementsService.getMine().pipe(
        map(({ data }) => ({ data, error: null as unknown })),
        catchError((error: unknown) => of({ data: null, error }))
      )
    }).subscribe({
      next: ({ profile, record }) => {
        this.accountEmail = profile.data.email;
        this.linkedEmail = profile.data.openTailorEmail ?? null;
        this.linkEmailInput = this.linkEmailInput || this.linkedEmail || '';

        const status = (record.error as HttpErrorResponse | null)?.status;
        if (record.error && status !== 400 && status !== 404) {
          this.loadError = readApiError(
            record.error,
            'Your measurements could not be fetched right now.'
          );
        }

        this.setRecord(record.data);
        this.isLoading = false;
      },
      error: (error) => {
        this.loadError = readApiError(error, 'Unable to load your profile.');
        this.isLoading = false;
      }
    });
  }

  startEditing(): void {
    const record = this.record;
    const stored = (record?.measurements ?? record ?? {}) as Record<string, unknown>;
    const values: MeasurementForm['values'] = {};

    for (const group of this.groups) {
      for (const field of group.fields) {
        const value = stored[field.key];
        values[field.key] = typeof value === 'number' ? value : null;
      }
    }

    this.form = {
      gender: asGender(record?.gender),
      unit: record?.unit === 'inch' ? 'inch' : 'cm',
      values
    };
    this.editing = true;
  }

  save(): void {
    if (this.isSaving) {
      return;
    }

    const measurements: Record<string, number> = {};
    for (const [key, raw] of Object.entries(this.form.values)) {
      const value = Number(raw);
      if (raw !== null && raw !== '' && Number.isFinite(value) && value > 0) {
        measurements[key] = value;
      }
    }

    const payload = {
      gender: this.form.gender,
      unit: this.form.unit,
      measurements
    };

    this.isSaving = true;
    // Update what exists; otherwise create it under the linked email, or
    // the account's own email when nothing is linked yet.
    const request = this.record
      ? this.measurementsService.update(payload)
      : this.measurementsService.create({
          ...payload,
          email: this.linkedEmail ?? this.accountEmail
        });

    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.editing = false;
        void this.toast.show('Measurements saved.');
        this.load();
      },
      error: (error) => {
        this.isSaving = false;
        void this.toast.show(readApiError(error, 'Could not save your measurements.'));
      }
    });
  }

  /** Own verified email links at once; any other gets a code first. */
  link(): void {
    const email = (this.codeSentTo || this.linkEmailInput).trim();
    if (!email || this.isLinking) {
      return;
    }

    this.isLinking = true;
    this.measurementsService.linkEmail(email).subscribe({
      next: ({ data }) => {
        this.isLinking = false;
        if (data.linked) {
          this.onLinked(data, email);
          return;
        }
        this.codeSentTo = data.email ?? email;
        this.codeExpiresIn = data.expiresInMinutes ?? 0;
        this.code = '';
        void this.toast.show(`Code sent to ${this.codeSentTo}.`);
      },
      error: (error) => {
        this.isLinking = false;
        void this.toast.show(readApiError(error, 'Could not link that email.'));
      }
    });
  }

  confirmLink(): void {
    if (!this.codeValid || this.isLinking) {
      return;
    }

    this.isLinking = true;
    this.measurementsService.confirmLink(this.codeSentTo, this.code.trim()).subscribe({
      next: ({ data }) => {
        this.isLinking = false;
        this.onLinked(data, this.codeSentTo);
      },
      error: (error) => {
        this.isLinking = false;
        void this.toast.show(readApiError(error, 'That code did not work.'));
      }
    });
  }

  cancelLink(): void {
    this.codeSentTo = '';
    this.code = '';
  }

  private onLinked(result: MeasurementLinkResult, email: string): void {
    this.cancelLink();
    this.linkedEmail = result.user?.openTailorEmail ?? email;
    this.linkEmailInput = this.linkedEmail;
    this.setRecord(result.measurements ?? null);
    void this.toast.show(
      result.measurements
        ? 'Linked. Your Open Tailor measurements are in.'
        : 'Linked. No measurements are saved there yet, so add them here.'
    );
  }

  private setRecord(record: MeasurementRecord | null): void {
    this.record = record;
    this.sections = measurementSections(record);
  }
}

function asGender(value: unknown): MeasurementGender {
  return value === 'male' || value === 'other' ? value : 'female';
}
