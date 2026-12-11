import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { API_URL, apiErrorMessage } from '../../core/api';
import { SeoService } from '../../core/seo.service';
import { SUPPORT_EMAIL } from '../../core/site';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { StatusCardComponent } from '../../components/status-card.component';

/** The API's minimum, see apps/api/src/modules/auth/dto/reset-password.dto.ts. */
const MIN_PASSWORD = 8;

type State = 'loading' | 'missing' | 'form' | 'done' | 'expired';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirm } = group.value as { password: string; confirm: string };
  return confirm && password !== confirm ? { mismatch: true } : null;
}

/**
 * Target of the "reset your password" email: /reset-password?token=...
 * Prerendered as a neutral loading card; the token is only read in the browser.
 */
@Component({
  standalone: true,
  selector: 'app-reset-password-page',
  imports: [ReactiveFormsModule, DownloadButtonComponent, IconComponent, StatusCardComponent],
  templateUrl: './reset-password.page.html'
})
export class ResetPasswordPage {
  private readonly http = inject(HttpClient);

  readonly supportEmail = SUPPORT_EMAIL;
  readonly minPassword = MIN_PASSWORD;
  readonly state = signal<State>('loading');
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly showPassword = signal(false);

  readonly form = new FormGroup(
    {
      password: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(MIN_PASSWORD)]
      }),
      confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] })
    },
    { validators: passwordsMatch }
  );

  private token = '';

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Choose a new password',
      description: 'Set a new password for your Steeze account.',
      path: 'reset-password',
      noindex: true
    });

    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this.token = inject(ActivatedRoute).snapshot.queryParamMap.get('token')?.trim() ?? '';
      this.state.set(this.token ? 'form' : 'missing');
    }
  }

  invalid(name: 'password' | 'confirm'): boolean {
    const control = this.form.controls[name];
    if (name === 'confirm' && this.form.hasError('mismatch') && control.touched) {
      return true;
    }
    return control.invalid && control.touched;
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    this.http
      .post(`${API_URL}/auth/reset-password`, {
        token: this.token,
        newPassword: this.form.controls.password.value
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.state.set('done');
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          const expired =
            err instanceof HttpErrorResponse &&
            err.status === 400 &&
            /invalid or has expired/i.test(String(err.error?.message ?? ''));
          if (expired) {
            this.state.set('expired');
          } else {
            this.error.set(apiErrorMessage(err));
          }
        }
      });
  }
}
