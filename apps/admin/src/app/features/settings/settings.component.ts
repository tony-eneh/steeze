import { Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import { PlatformSetting } from '../../core/models/api.types';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';

interface SettingField {
  key: 'commission_percentage' | 'delivery_fee' | 'return_courier_fee' | 'auto_confirm_days';
  label: string;
  hint: string;
  prefix?: string;
  suffix?: string;
  min: number;
  max?: number;
  wholeNumber?: boolean;
}

/** The admin-editable settings (apps/api/src/modules/settings/settings.service.ts). */
const FIELDS: SettingField[] = [
  {
    key: 'commission_percentage',
    label: 'Commission',
    hint: 'Share of each order total Steeze keeps when escrow is released. Applies to orders placed after the change.',
    suffix: '%',
    min: 0,
    max: 100
  },
  {
    key: 'delivery_fee',
    label: 'Delivery fee',
    hint: 'Flat courier fee added to every new order. 0 means free delivery.',
    prefix: '₦',
    min: 0
  },
  {
    key: 'return_courier_fee',
    label: 'Return courier fee',
    hint: 'Charged to the designer when a return is completed, unless you waive it on that return.',
    prefix: '₦',
    min: 0
  },
  {
    key: 'auto_confirm_days',
    label: 'Confirmation window',
    hint: 'Days after delivery that customers have to confirm or ask for a return. After that the order auto-confirms and escrow is released. Applies to orders delivered after the change.',
    suffix: 'days',
    min: 1,
    max: 60,
    wholeNumber: true
  }
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './settings.component.html'
})
export class SettingsComponent implements OnInit {
  readonly fields = FIELDS;
  readonly form = new FormGroup(
    Object.fromEntries(
      FIELDS.map((field) => [
        field.key,
        new FormControl<number | null>(null, [
          Validators.required,
          Validators.min(field.min),
          ...(field.max !== undefined ? [Validators.max(field.max)] : []),
          ...(field.wholeNumber ? [Validators.pattern(/^\d+$/)] : [])
        ])
      ])
    ) as Record<SettingField['key'], FormControl<number | null>>
  );

  isLoading = true;
  isSaving = false;
  error = '';
  settings = new Map<string, PlatformSetting>();

  constructor(
    private adminApi: AdminApiService,
    private notify: NotifyService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.error = '';
    this.adminApi.getSettings().subscribe({
      next: (settings) => {
        this.settings = new Map(settings.map((item) => [item.key, item]));
        for (const field of FIELDS) {
          const control = this.form.controls[field.key];
          const value = this.settings.get(field.key)?.value;
          control.setValue(value !== undefined && value !== '' ? Number(value) : null);
          // The API can only update rows that exist; a missing one must not block saving the others.
          if (this.settings.has(field.key)) {
            control.enable({ emitEvent: false });
          } else {
            control.disable({ emitEvent: false });
          }
        }
        this.form.markAsPristine();
        this.isLoading = false;
      },
      error: (error) => {
        this.error = readApiError(error, 'Could not load settings.');
        this.isLoading = false;
      }
    });
  }

  errorFor(field: SettingField): string {
    const control = this.form.controls[field.key];
    if (control.hasError('required')) {
      return `Enter the ${field.label.toLowerCase()}.`;
    }
    if (control.hasError('pattern')) {
      return 'Use a whole number of days.';
    }
    if (control.hasError('min')) {
      return `Must be at least ${field.min}.`;
    }
    if (control.hasError('max')) {
      return `Must be ${field.max} or less.`;
    }
    return '';
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const changed = FIELDS.filter((field) => this.form.controls[field.key].enabled && this.form.controls[field.key].dirty);
    if (!changed.length) {
      this.notify.success('Nothing changed.');
      return;
    }

    this.isSaving = true;
    forkJoin(
      changed.map((field) => this.adminApi.updateSetting(field.key, String(this.form.controls[field.key].value)))
    ).subscribe({
      next: (updated) => {
        updated.forEach((setting) => this.settings.set(setting.key, setting));
        this.form.markAsPristine();
        this.isSaving = false;
        this.notify.success(`Saved ${changed.map((field) => field.label.toLowerCase()).join(', ')}.`);
      },
      error: (error) => {
        this.isSaving = false;
        this.notify.error(error, 'Some settings were not saved.');
        this.load();
      }
    });
  }
}
