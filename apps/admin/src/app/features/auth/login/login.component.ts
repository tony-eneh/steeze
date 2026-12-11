import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ADMIN_ROLE, AuthService } from '../../../core/services/auth.service';
import { readApiError } from '../../../shared/utils/api-error';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  isLoading = false;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private snackBar: MatSnackBar
  ) {}

  /** Only same-app paths, so the login page cannot be used to bounce people elsewhere. */
  private get returnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    return value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login') ? value : '/dashboard';
  }

  submit(): void {
    if (this.form.invalid || this.isLoading) {
      return;
    }

    this.isLoading = true;
    const { email, password } = this.form.getRawValue();

    this.authService.login(email ?? '', password ?? '').subscribe({
      next: (user) => {
        this.isLoading = false;
        if (user.role !== ADMIN_ROLE) {
          this.authService.logout();
          this.snackBar.open('Admin access only. Please use an admin account.', 'Close', {
            duration: 4000
          });
          return;
        }

        this.router.navigateByUrl(this.returnUrl);
      },
      error: (error) => {
        this.isLoading = false;
        this.snackBar.open(readApiError(error, 'Sign-in failed. Check your email and password.'), 'Close', {
          duration: 5000
        });
      }
    });
  }
}
