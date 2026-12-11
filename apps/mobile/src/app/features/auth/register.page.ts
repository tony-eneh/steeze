import { Component, OnDestroy, OnInit } from '@angular/core';
import { NgIf } from '@angular/common';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import {
  FormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import {
  GoogleAuthService,
  GoogleSignInCancelledError
} from '../../core/services/google-auth.service';
import { ToastService } from '../../core/services/toast.service';
import { readApiError } from '../../core/services/api-error';
import { GoogleButtonComponent } from '../../shared/components/google-button/google-button.component';
import { RegisterPayload } from '../../core/models/auth.models';

// The API's rule (RegisterDto): at least 8 characters.
export const MIN_PASSWORD_LENGTH = 8;

const SHOP_FIELDS = ['businessName', 'shopAddress', 'shopCity', 'shopState'] as const;

/** Rejects values that are only spaces, which `required` lets through. */
const notBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim().length === 0
    ? { required: true }
    : null;

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    NgIf,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    RouterModule,
    GoogleButtonComponent
  ],
  templateUrl: './register.page.html',
  styleUrl: './register.page.scss'
})
export class RegisterPage implements OnInit, OnDestroy {
  readonly form = this.formBuilder.nonNullable.group({
    firstName: ['', [Validators.required, notBlank]],
    lastName: ['', [Validators.required, notBlank]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)]],
    role: ['CUSTOMER' as RegisterPayload['role'], Validators.required],
    businessName: [''],
    shopAddress: [''],
    shopCity: [''],
    shopState: ['']
  });

  isSubmitting = false;
  isGoogleBusy = false;
  errorMessage = '';

  private roleChanges?: Subscription;

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly authService: AuthService,
    readonly googleAuth: GoogleAuthService,
    private readonly router: Router,
    private readonly toast: ToastService
  ) {}

  get isDesigner(): boolean {
    return this.form.controls.role.value === 'DESIGNER';
  }

  ngOnInit(): void {
    // The API requires the shop details from designers only.
    this.roleChanges = this.form.controls.role.valueChanges.subscribe(() =>
      this.applyShopValidators()
    );
  }

  ngOnDestroy(): void {
    this.roleChanges?.unsubscribe();
  }

  submit(): void {
    if (this.isSubmitting) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage = 'Check the highlighted fields.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.authService.register(this.payload()).subscribe({
      next: () => {
        void this.toast.show(
          `Welcome to Steeze! We sent a link to ${this.form.controls.email.value} to verify your email.`,
          5000
        );
        this.enterApp();
      },
      error: (error) => {
        this.isSubmitting = false;
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.form.controls.email.setErrors({
            server: 'An account with this email already exists. Sign in instead.'
          });
          this.form.controls.email.markAsTouched();
          this.errorMessage = '';
          return;
        }
        this.errorMessage = readApiError(error, 'Unable to create your account. Please try again.');
      },
      complete: () => {
        this.isSubmitting = false;
      }
    });
  }

  /**
   * Signs up with Google as the chosen account type. Names and email come
   * from Google; a designer still needs the shop details filled in first.
   */
  async continueWithGoogle(): Promise<void> {
    if (this.isGoogleBusy || this.isSubmitting) {
      return;
    }

    const isDesigner = this.isDesigner;
    if (isDesigner) {
      const shopInvalid = SHOP_FIELDS.some((field) => this.form.controls[field].invalid);
      if (shopInvalid) {
        SHOP_FIELDS.forEach((field) => this.form.controls[field].markAsTouched());
        this.errorMessage = 'Fill in your shop details first.';
        return;
      }
    }

    this.isGoogleBusy = true;
    this.errorMessage = '';

    try {
      const idToken = await this.googleAuth.getIdToken();
      const { businessName, shopAddress, shopCity, shopState } = this.form.getRawValue();
      this.authService
        .loginWithGoogle({
          idToken,
          role: isDesigner ? 'DESIGNER' : 'CUSTOMER',
          ...(isDesigner && {
            businessName: businessName.trim(),
            shopAddress: shopAddress.trim(),
            shopCity: shopCity.trim(),
            shopState: shopState.trim()
          })
        })
        .subscribe({
          next: () => this.enterApp(),
          error: (error) => {
            this.errorMessage = readApiError(
              error,
              'Unable to sign up with Google. Please try again.'
            );
            this.isGoogleBusy = false;
          },
          complete: () => {
            this.isGoogleBusy = false;
          }
        });
    } catch (error) {
      if (!(error instanceof GoogleSignInCancelledError)) {
        this.errorMessage = 'Google sign-up failed. Please try again.';
      }
      this.isGoogleBusy = false;
    }
  }

  private applyShopValidators(): void {
    for (const field of SHOP_FIELDS) {
      const control = this.form.controls[field];
      control.setValidators(this.isDesigner ? [Validators.required, notBlank] : []);
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** Only the fields the API declares; it rejects unknown ones. */
  private payload(): RegisterPayload {
    const value = this.form.getRawValue();
    const payload: RegisterPayload = {
      email: value.email.trim(),
      password: value.password,
      firstName: value.firstName.trim(),
      lastName: value.lastName.trim(),
      role: value.role
    };

    if (value.role === 'DESIGNER') {
      payload.businessName = value.businessName.trim();
      payload.shopAddress = value.shopAddress.trim();
      payload.shopCity = value.shopCity.trim();
      payload.shopState = value.shopState.trim();
    }

    return payload;
  }

  private enterApp(): void {
    void this.router.navigateByUrl(this.authService.homeUrl(), {
      replaceUrl: true
    });
  }
}
