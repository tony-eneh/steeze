import { Component } from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonTitle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { ToastService } from '../../core/services/toast.service';
import { readApiError } from '../../core/services/api-error';
import { version } from '../../../../package.json';

const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'Customer account',
  DESIGNER: 'Designer account',
  ADMIN: 'Admin account'
};

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    IonBadge,
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonTitle,
    IonToolbar,
    RouterLink
  ],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss'
})
export class ProfilePage {
  readonly user = this.authService.user;
  readonly me = this.authService.me;
  readonly isDesigner = this.authService.isDesigner;
  readonly unreadCount = this.notifications.unreadCount;
  readonly version = version;

  isResending = false;

  constructor(
    private readonly authService: AuthService,
    private readonly notifications: NotificationsService,
    private readonly toast: ToastService,
    private readonly nav: NavController
  ) {}

  get roleLabel(): string {
    return ROLE_LABELS[this.user()?.role ?? ''] ?? '';
  }

  get initials(): string {
    const user = this.user();
    return `${user?.firstName?.charAt(0) ?? ''}${user?.lastName?.charAt(0) ?? ''}`.toUpperCase();
  }

  /** Picks up verification and name changes made elsewhere. */
  ionViewWillEnter(): void {
    this.authService.loadMe().subscribe({ error: () => undefined });
    this.notifications.refreshUnreadCount();
  }

  resendVerification(): void {
    if (this.isResending) {
      return;
    }

    this.isResending = true;
    this.authService.resendVerification().subscribe({
      next: ({ data }) => {
        this.isResending = false;
        void this.toast.show(
          data?.message === 'Email is already verified'
            ? 'Your email is already verified.'
            : `Sent. Check ${this.user()?.email} for the link.`
        );
        this.authService.loadMe().subscribe({ error: () => undefined });
      },
      error: (error) => {
        this.isResending = false;
        void this.toast.show(readApiError(error, 'Could not send the email. Try again later.'));
      }
    });
  }

  logout(): void {
    this.authService.logout();
    void this.nav.navigateRoot('/auth/login');
  }
}
