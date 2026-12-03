import { Component } from '@angular/core';
import {
  IonBadge,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs
} from '@ionic/angular/standalone';
import { AuthService } from '../core/services/auth.service';
import { NotificationsService } from '../core/services/notifications.service';

/**
 * Customers get Home and their orders; designers get their dashboard and
 * the orders placed with them. Explore and Profile are shared.
 */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [
    IonBadge,
    IonIcon,
    IonLabel,
    IonRouterOutlet,
    IonTabBar,
    IonTabButton,
    IonTabs
  ],
  templateUrl: './tabs.page.html',
  styleUrl: './tabs.page.scss'
})
export class TabsPage {
  readonly isDesigner = this.auth.isDesigner;
  readonly unreadCount = this.notifications.unreadCount;

  constructor(
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService
  ) {}

  ionViewWillEnter(): void {
    this.notifications.refreshUnreadCount();
  }
}
