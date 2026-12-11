import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import { AuthService } from '../../core/services/auth.service';
import { PaginationMeta, USER_ROLES, UserRole, UserSummary } from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../shared/components/copy-id/copy-id.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';
import { UserStatusService } from './user-status.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatTableModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    CopyIdComponent,
    EnumLabelPipe
  ],
  templateUrl: './users.component.html'
})
export class UsersComponent implements OnInit {
  readonly roles = USER_ROLES;
  readonly pageSizes = PAGE_SIZES;
  readonly roleControl = new FormControl<UserRole | ''>('', { nonNullable: true });
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly displayedColumns = ['name', 'id', 'role', 'status', 'joined', 'actions'];

  users: UserSummary[] = [];
  meta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = true;
  error = '';
  busyId: string | null = null;

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private userStatus: UserStatusService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef
  ) {}

  get myId(): string | undefined {
    return this.authService.currentUser?.id;
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.roleControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((role) => patchQuery(this.router, this.route, { role: role || null, page: null }));

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => patchQuery(this.router, this.route, { search: search.trim() || null, page: null }));
  }

  statusOf(user: UserSummary): string {
    return user.deletedAt ? 'DELETED' : user.isActive ? 'ACTIVE' : 'INACTIVE';
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  open(user: UserSummary): void {
    this.router.navigate(['/users', user.id]);
  }

  toggle(user: UserSummary): void {
    this.busyId = user.id;
    this.userStatus.toggle(user).subscribe({
      next: (updated) => {
        this.users = this.users.map((item) => (item.id === user.id ? { ...item, isActive: updated.isActive } : item));
      },
      complete: () => (this.busyId = null)
    });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    const role = readOption(params, 'role', USER_ROLES);
    const search = params.get('search') ?? '';
    this.roleControl.setValue(role, { emitEvent: false });
    if (this.searchControl.value.trim() !== search) {
      this.searchControl.setValue(search, { emitEvent: false });
    }

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi
      .listUsers({ role, search, page: readPage(params), limit: readLimit(params) })
      .subscribe({
        next: (response) => {
          this.users = response.data;
          this.meta = response.meta;
          this.isLoading = false;
        },
        error: (error) => {
          this.users = [];
          this.error = readApiError(error, 'Could not load users.');
          this.isLoading = false;
        }
      });
  }
}
