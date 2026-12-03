import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserDetail } from '../../../core/models/api.types';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../../shared/components/copy-id/copy-id.component';
import { readApiError } from '../../../shared/utils/api-error';
import { PersonOrdersComponent } from '../../orders/person-orders/person-orders.component';
import { UserStatusService } from '../user-status.service';

/** One account: details, addresses and the orders they placed. Designers link on to their shop page. */
@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    CopyIdComponent,
    PersonOrdersComponent
  ],
  templateUrl: './user-detail.component.html'
})
export class UserDetailComponent implements OnInit {
  user?: UserDetail;
  isLoading = true;
  error = '';
  busy = false;

  private userId = '';

  constructor(
    private route: ActivatedRoute,
    private adminApi: AdminApiService,
    private authService: AuthService,
    private userStatus: UserStatusService,
    private title: Title,
    private destroyRef: DestroyRef
  ) {}

  get isMe(): boolean {
    return !!this.user && this.user.id === this.authService.currentUser?.id;
  }

  get statusKey(): string {
    const user = this.user;
    return !user ? '' : user.deletedAt ? 'DELETED' : user.isActive ? 'ACTIVE' : 'INACTIVE';
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.userId = params.get('userId') ?? '';
      this.user = undefined;
      this.load();
    });
  }

  load(): void {
    this.isLoading = !this.user;
    this.error = '';
    this.adminApi.getUser(this.userId).subscribe({
      next: (user) => {
        this.user = user;
        this.isLoading = false;
        this.title.setTitle(`${user.firstName} ${user.lastName} | Steeze Admin`);
      },
      error: (error) => {
        this.error = readApiError(error, 'Could not load this user.');
        this.isLoading = false;
      }
    });
  }

  toggleActive(): void {
    const user = this.user;
    if (!user || this.busy) {
      return;
    }
    this.busy = true;
    this.userStatus.toggle(user).subscribe({
      next: (updated) => (this.user = { ...user, isActive: updated.isActive }),
      complete: () => (this.busy = false)
    });
  }
}
