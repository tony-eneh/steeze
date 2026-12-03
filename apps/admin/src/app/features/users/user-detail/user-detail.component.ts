import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { AuthService } from '../../../core/services/auth.service';
import { DesignSummary, PaginationMeta, UserDetail } from '../../../core/models/api.types';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../../shared/components/copy-id/copy-id.component';
import { NairaPipe } from '../../../shared/pipes/naira.pipe';
import { readApiError } from '../../../shared/utils/api-error';
import { DesignerVerificationService } from '../../designers/designer-verification.service';
import { UserStatusService } from '../user-status.service';

/**
 * One person: account, addresses and recent orders, plus the shop profile,
 * verification and published designs when they are a designer. Served at
 * /users/:userId and /designers/:userId.
 */
@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    CopyIdComponent,
    NairaPipe
  ],
  templateUrl: './user-detail.component.html',
  styleUrl: './user-detail.component.scss'
})
export class UserDetailComponent implements OnInit {
  user?: UserDetail;
  isLoading = true;
  error = '';
  busy = false;
  fromDesigners = false;

  designs: DesignSummary[] = [];
  designsMeta: PaginationMeta = { page: 1, limit: 12, total: 0, totalPages: 0 };
  designsLoading = false;
  designsError = '';

  private userId = '';

  constructor(
    private route: ActivatedRoute,
    private adminApi: AdminApiService,
    private authService: AuthService,
    private userStatus: UserStatusService,
    private verification: DesignerVerificationService,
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
    this.fromDesigners = this.route.snapshot.routeConfig?.path?.startsWith('designers') ?? false;
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.userId = params.get('userId') ?? '';
      this.user = undefined;
      this.designs = [];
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
        const profile = user.designerProfile;
        this.title.setTitle(`${profile?.businessName ?? `${user.firstName} ${user.lastName}`} | Steeze Admin`);
        if (profile?.isVerified) {
          this.loadDesigns(1);
        }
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
      next: (updated) => (this.user = user && { ...user, isActive: updated.isActive }),
      complete: () => (this.busy = false)
    });
  }

  decide(verify: boolean): void {
    const profile = this.user?.designerProfile;
    if (!profile || this.busy) {
      return;
    }
    this.busy = true;
    this.verification.decide(profile, verify).subscribe({
      next: () => this.load(),
      complete: () => (this.busy = false)
    });
  }

  onDesignsPage(event: PageEvent): void {
    this.loadDesigns(event.pageIndex + 1);
  }

  maskAccount(accountNumber?: string | null): string {
    return accountNumber ? `******${accountNumber.slice(-4)}` : '';
  }

  private loadDesigns(page: number): void {
    const profile = this.user?.designerProfile;
    if (!profile) {
      return;
    }
    this.designsLoading = true;
    this.designsError = '';
    this.adminApi.listDesignerDesigns(profile.id, { page, limit: 12 }).subscribe({
      next: (response) => {
        this.designs = response.data;
        this.designsMeta = response.meta;
        this.designsLoading = false;
      },
      error: (error) => {
        this.designsError = readApiError(error, 'Could not load designs.');
        this.designsLoading = false;
      }
    });
  }
}
