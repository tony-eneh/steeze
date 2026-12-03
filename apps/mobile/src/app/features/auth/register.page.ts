import { Component } from '@angular/core';
import { NgIf } from '@angular/common';
import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import {
  GoogleAuthService,
  GoogleSignInCancelledError
} from '../../core/services/google-auth.service';
import { GoogleButtonComponent } from '../../shared/components/google-button/google-button.component';
import { RegisterPayload } from '../../core/models/auth.models';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    NgIf,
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
export class RegisterPage {
  readonly form = this.formBuilder.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    role: ['CUSTOMER', Validators.required],
    businessName: [''],
    shopAddress: [''],
    shopCity: [''],
    shopState: ['']
  });

  isSubmitting = false;
  isGoogleBusy = false;
  errorMessage = '';

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly authService: AuthService,
    readonly googleAuth: GoogleAuthService,
    private readonly router: Router
  ) {}

  submit(): void {
    if (this.form.invalid || this.isSubmitting) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.authService
      .register(this.form.getRawValue() as RegisterPayload)
      .subscribe({
      next: () => this.router.navigateByUrl('/tabs/home'),
      error: (error) => {
        this.errorMessage =
          error?.error?.message ?? 'Unable to register. Please try again.';
        this.isSubmitting = false;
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

    const { role, businessName, shopAddress, shopCity, shopState } =
      this.form.getRawValue();
    const isDesigner = role === 'DESIGNER';

    if (isDesigner && !(businessName && shopAddress && shopCity && shopState)) {
      this.errorMessage =
        'Fill in your business name, shop address, city and state first.';
      return;
    }

    this.isGoogleBusy = true;
    this.errorMessage = '';

    try {
      const idToken = await this.googleAuth.getIdToken();
      this.authService
        .loginWithGoogle({
          idToken,
          role: isDesigner ? 'DESIGNER' : 'CUSTOMER',
          ...(isDesigner && {
            businessName: businessName!,
            shopAddress: shopAddress!,
            shopCity: shopCity!,
            shopState: shopState!
          })
        })
        .subscribe({
          next: () => this.router.navigateByUrl('/tabs/home'),
          error: (error) => {
            this.errorMessage =
              error?.error?.message ??
              'Unable to sign up with Google. Please try again.';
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
}
