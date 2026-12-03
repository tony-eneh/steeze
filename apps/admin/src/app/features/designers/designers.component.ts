import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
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
import { DesignerSummary, PaginationMeta } from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readOption, readPage } from '../../shared/utils/list-query';
import { DesignerVerificationService } from './designer-verification.service';

type VerifiedFilter = '' | 'true' | 'false';

@Component({
  selector: 'app-designers',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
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
    StatusChipComponent
  ],
  templateUrl: './designers.component.html'
})
export class DesignersComponent implements OnInit {
  readonly pageSizes = PAGE_SIZES;
  readonly filterControl = new FormControl<VerifiedFilter>('', { nonNullable: true });
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly displayedColumns = ['business', 'owner', 'shop', 'activity', 'status', 'actions'];

  designers: DesignerSummary[] = [];
  meta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = true;
  error = '';
  busyId: string | null = null;

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private verification: DesignerVerificationService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.filterControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((verified) => patchQuery(this.router, this.route, { verified: verified || null, page: null }));

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => patchQuery(this.router, this.route, { search: search.trim() || null, page: null }));
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  open(designer: DesignerSummary): void {
    this.router.navigate(['/designers', designer.user.id]);
  }

  decide(designer: DesignerSummary, verify: boolean): void {
    this.busyId = designer.id;
    this.verification.decide(designer, verify).subscribe({
      next: (updated) => {
        this.designers = this.designers.map((item) =>
          item.id === designer.id
            ? { ...item, isVerified: updated.isVerified, verificationNotes: updated.verificationNotes }
            : item
        );
      },
      complete: () => (this.busyId = null)
    });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    const verified = readOption(params, 'verified', ['true', 'false'] as const);
    const search = params.get('search') ?? '';
    this.filterControl.setValue(verified, { emitEvent: false });
    if (this.searchControl.value.trim() !== search) {
      this.searchControl.setValue(search, { emitEvent: false });
    }

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi
      .listDesigners({
        verified: verified === '' ? undefined : verified === 'true',
        search,
        page: readPage(params),
        limit: readLimit(params)
      })
      .subscribe({
        next: (response) => {
          this.designers = response.data;
          this.meta = response.meta;
          this.isLoading = false;
        },
        error: (error) => {
          this.designers = [];
          this.error = readApiError(error, 'Could not load designers.');
          this.isLoading = false;
        }
      });
  }
}
