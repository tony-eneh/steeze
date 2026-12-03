import { Component, EventEmitter, Output } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterModule, MatListModule, MatIconModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent {
  /** Emitted when a link is followed, so the phone drawer can close. */
  @Output() readonly navigate = new EventEmitter<void>();

  readonly items: NavItem[] = [
    { label: 'Dashboard', icon: 'insights', route: '/dashboard' },
    { label: 'Orders', icon: 'local_shipping', route: '/orders' },
    { label: 'Returns', icon: 'assignment_return', route: '/returns' },
    { label: 'Payments', icon: 'account_balance_wallet', route: '/payments' },
    { label: 'Payouts', icon: 'payments', route: '/payouts' },
    { label: 'Designers', icon: 'verified', route: '/designers' },
    { label: 'Users', icon: 'group', route: '/users' },
    { label: 'Ratings', icon: 'stars', route: '/ratings' },
    { label: 'Settings', icon: 'tune', route: '/settings' }
  ];

  readonly quickActions: NavItem[] = [
    { label: 'Orders ready for pickup', icon: 'inventory_2', route: '/orders', queryParams: { status: 'READY_FOR_PICKUP' } },
    { label: 'Return requests', icon: 'assignment_late', route: '/returns', queryParams: { status: 'PENDING' } },
    { label: 'Designers to verify', icon: 'how_to_reg', route: '/designers', queryParams: { verified: 'false' } },
    { label: 'Refunds due', icon: 'currency_exchange', route: '/payments', queryParams: { tab: 'refunds' } },
    { label: 'Withdrawals to approve', icon: 'outbox', route: '/payouts', queryParams: { status: 'PENDING' } }
  ];
}
