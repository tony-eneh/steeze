import { Component } from '@angular/core';
import {
  AlertController,
  AlertInput,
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
  IonTitle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AccountService } from '../../core/services/account.service';
import { MediaService } from '../../core/services/media.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { UserProfile } from '../../core/models/account.models';
import { readApiError } from '../../core/services/api-error';
import {
  UploadRejectedError,
  prepareImageForUpload
} from '../../core/utils/images';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

// The API's rule for new passwords.
const MIN_PASSWORD_LENGTH = 8;

@Component({
  selector: 'app-profile-settings',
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
    IonTitle,
    IonToolbar,
    FormsModule,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './profile-settings.page.html',
  styleUrl: './profile-settings.page.scss'
})
export class ProfileSettingsPage {
  profile: UserProfile | null = null;
  /** Google-only accounts have none and set a first one without the old. */
  hasPassword = true;

  firstName = '';
  lastName = '';
  phone = '';

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';

  isLoading = true;
  isSaving = false;
  isUpdatingPhoto = false;
  isResending = false;
  isChangingPassword = false;
  isSigningOutEverywhere = false;
  isDeleting = false;
  errorMessage = '';

  constructor(
    private readonly accountService: AccountService,
    private readonly media: MediaService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController,
    private readonly nav: NavController
  ) {}

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  get initials(): string {
    return `${this.firstName.charAt(0)}${this.lastName.charAt(0)}`.toUpperCase();
  }

  get canSaveProfile(): boolean {
    return this.firstName.trim().length > 0 && this.lastName.trim().length > 0;
  }

  get passwordProblem(): string {
    if (!this.newPassword) {
      return '';
    }
    if (this.newPassword.length < MIN_PASSWORD_LENGTH) {
      return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (this.confirmPassword && this.confirmPassword !== this.newPassword) {
      return 'The two passwords do not match.';
    }
    return '';
  }

  get canChangePassword(): boolean {
    return (
      (!this.hasPassword || this.currentPassword.length > 0) &&
      this.newPassword.length >= MIN_PASSWORD_LENGTH &&
      this.newPassword === this.confirmPassword
    );
  }

  ionViewWillEnter(): void {
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      profile: this.accountService.getProfile(),
      me: this.auth.loadMe().pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ profile, me }) => {
        this.profile = profile.data;
        this.firstName = profile.data.firstName ?? '';
        this.lastName = profile.data.lastName ?? '';
        this.phone = profile.data.phone ?? '';
        this.hasPassword = me?.hasPassword ?? true;
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your profile.');
        this.isLoading = false;
      }
    });
  }

  saveProfile(): void {
    if (this.isSaving || !this.canSaveProfile) {
      return;
    }

    this.isSaving = true;
    this.accountService
      .updateProfile({
        firstName: this.firstName.trim(),
        lastName: this.lastName.trim(),
        // An empty string clears the number.
        phone: this.phone.trim()
      })
      .subscribe({
        next: ({ data }) => {
          this.profile = data;
          this.phone = data.phone ?? '';
          this.isSaving = false;
          // Keep the name shown around the app in step.
          this.auth.updateUser({ firstName: data.firstName, lastName: data.lastName });
          void this.toast.show('Details saved.');
        },
        error: (error) => {
          this.isSaving = false;
          void this.toast.show(readApiError(error, 'Could not save your details.'));
        }
      });
  }

  /** Uploads to the avatars folder (checked and downscaled first), then sets it. */
  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked || this.isUpdatingPhoto) {
      return;
    }

    let file: File;
    try {
      file = await prepareImageForUpload(picked);
    } catch (error) {
      void this.toast.show(
        error instanceof UploadRejectedError ? error.message : 'Could not read that photo.'
      );
      return;
    }

    this.isUpdatingPhoto = true;
    this.media
      .upload(file, 'avatars')
      .pipe(switchMap(({ data }) => this.accountService.updateAvatar(data.url)))
      .subscribe({
        next: ({ data }) => this.onPhotoChanged(data.avatarUrl, 'Profile photo updated.'),
        error: (error) => {
          this.isUpdatingPhoto = false;
          void this.toast.show(readApiError(error, 'Could not update your photo.'));
        }
      });
  }

  removePhoto(): void {
    if (this.isUpdatingPhoto) {
      return;
    }

    this.isUpdatingPhoto = true;
    this.accountService.updateAvatar(null).subscribe({
      next: () => this.onPhotoChanged(null, 'Profile photo removed.'),
      error: (error) => {
        this.isUpdatingPhoto = false;
        void this.toast.show(readApiError(error, 'Could not remove your photo.'));
      }
    });
  }

  resendVerification(): void {
    if (this.isResending) {
      return;
    }

    this.isResending = true;
    this.auth.resendVerification().subscribe({
      next: () => {
        this.isResending = false;
        void this.toast.show(`Sent. Check ${this.profile?.email} for the link.`);
      },
      error: (error) => {
        this.isResending = false;
        void this.toast.show(readApiError(error, 'Could not send the email. Try again later.'));
      }
    });
  }

  changePassword(): void {
    if (this.isChangingPassword || !this.canChangePassword) {
      return;
    }

    const hadPassword = this.hasPassword;
    this.isChangingPassword = true;
    this.auth
      .changePassword({
        ...(hadPassword && { currentPassword: this.currentPassword }),
        newPassword: this.newPassword
      })
      .subscribe({
        next: () => {
          this.isChangingPassword = false;
          this.hasPassword = true;
          this.currentPassword = '';
          this.newPassword = '';
          this.confirmPassword = '';
          void this.toast.show(
            hadPassword
              ? 'Password changed. Your other devices have been signed out.'
              : 'Password set. You can now also sign in with your email.',
            4000
          );
        },
        error: (error) => {
          this.isChangingPassword = false;
          void this.toast.show(readApiError(error, 'Could not update your password.'));
        }
      });
  }

  private onPhotoChanged(avatarUrl: string | null, message: string): void {
    this.isUpdatingPhoto = false;
    if (this.profile) {
      this.profile = { ...this.profile, avatarUrl };
    }
    // The Profile tab reads the photo from the stored user.
    this.auth.updateUser({ avatarUrl });
    void this.toast.show(message);
  }

  async signOutEverywhere(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Sign out everywhere?',
      message: 'Every device signed in to your account, including this one, will need to sign in again.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Sign out everywhere', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    this.isSigningOutEverywhere = true;
    this.auth.logoutEverywhere().subscribe({
      next: () => {
        this.isSigningOutEverywhere = false;
        void this.nav.navigateRoot('/auth/login');
        void this.toast.show('Signed out on every device.');
      },
      error: (error) => {
        this.isSigningOutEverywhere = false;
        void this.toast.show(readApiError(error, 'Could not sign out other devices.'));
      }
    });
  }

  async deleteAccount(): Promise<void> {
    const inputs: AlertInput[] = [
      ...(this.hasPassword
        ? [
            {
              name: 'password',
              type: 'password' as const,
              placeholder: 'Your password',
              attributes: { autocomplete: 'current-password' }
            }
          ]
        : []),
      { name: 'confirm', type: 'text', placeholder: 'Type DELETE to confirm' }
    ];

    const alert = await this.alerts.create({
      header: 'Delete your account?',
      message:
        'This cannot be undone. Your name, contact details and addresses are erased and you are signed out.',
      inputs,
      buttons: [
        { text: 'Keep account', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: (values: { password?: string; confirm?: string }) => {
            if (this.hasPassword && !values?.password) {
              void this.toast.show('Enter your password.');
              return false;
            }
            if (values?.confirm?.trim() !== 'DELETE') {
              void this.toast.show('Type DELETE in capitals to confirm.');
              return false;
            }
            return true;
          }
        }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss<{
      values?: { password?: string; confirm?: string };
    }>();
    if (role !== 'destructive') {
      return;
    }

    this.isDeleting = true;
    this.auth
      .deleteAccount({
        ...(this.hasPassword && { password: data?.values?.password }),
        confirm: 'DELETE'
      })
      .subscribe({
        next: () => {
          this.isDeleting = false;
          void this.nav.navigateRoot('/auth/login');
          void this.toast.show('Your account has been deleted.', 4000);
        },
        error: (error) => {
          this.isDeleting = false;
          // e.g. orders still in progress, or a balance left to withdraw
          void this.toast.show(readApiError(error, 'Could not delete your account.'), 5000);
        }
      });
  }
}
