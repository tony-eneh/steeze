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
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import {
  GoogleAuthService,
  GoogleSignInCancelledError
} from '../../core/services/google-auth.service';
import { GoogleButtonComponent } from '../../shared/components/google-button/google-button.component';
import { LoginPayload } from '../../core/models/auth.models';
import { readApiError } from '../../core/services/api-error';

@Component({
  selector: 'app-login',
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
    RouterModule,
    GoogleButtonComponent
  ],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss'
})
export class LoginPage {
  readonly form = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  isSubmitting = false;
  isGoogleBusy = false;
  errorMessage = '';
  /** Set when the app signed the user out because the session ran out. */
  readonly sessionExpired = this.route.snapshot.queryParamMap.has('expired');

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly authService: AuthService,
    readonly googleAuth: GoogleAuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  submit(): void {
    if (this.form.invalid || this.isSubmitting) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.authService
      .login(this.form.getRawValue() as LoginPayload)
      .subscribe({
        next: () => this.enterApp(),
        error: (error) => {
          this.errorMessage = readApiError(
            error,
            'Unable to sign in. Please try again.'
          );
          this.isSubmitting = false;
        },
        complete: () => {
          this.isSubmitting = false;
        }
      });
  }

  async continueWithGoogle(): Promise<void> {
    if (this.isGoogleBusy || this.isSubmitting) {
      return;
    }

    this.isGoogleBusy = true;
    this.errorMessage = '';

    try {
      const idToken = await this.googleAuth.getIdToken();
      // A Google account new to Steeze signs up as a customer from here;
      // designers sign up from the register page with their shop details.
      this.authService.loginWithGoogle({ idToken }).subscribe({
        next: () => this.enterApp(),
        error: (error) => {
          this.errorMessage = readApiError(
            error,
            'Unable to sign in with Google. Please try again.'
          );
          this.isGoogleBusy = false;
        },
        complete: () => {
          this.isGoogleBusy = false;
        }
      });
    } catch (error) {
      if (!(error instanceof GoogleSignInCancelledError)) {
        this.errorMessage = 'Google sign-in failed. Please try again.';
      }
      this.isGoogleBusy = false;
    }
  }

  /** Designers land on their dashboard, customers on home. */
  private enterApp(): void {
    void this.router.navigateByUrl(this.authService.homeUrl(), {
      replaceUrl: true
    });
  }
}
