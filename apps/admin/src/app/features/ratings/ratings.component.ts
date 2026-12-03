import { Component, DestroyRef, OnInit } from '@angular/core';
import { AsyncPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import { Rating, RatingsMeta, UserDetail, UserSummary } from '../../core/models/api.types';
import { StatusChipComponent } from '../../shared/components/status-chip/status-chip.component';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readPage } from '../../shared/utils/list-query';

type Person = Pick<UserSummary, 'id' | 'firstName' | 'lastName' | 'email' | 'role'> & {
  designerProfile?: { businessName: string; averageRating: number | null } | null;
};

@Component({
  selector: 'app-ratings',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    StatusChipComponent
  ],
  templateUrl: './ratings.component.html',
  styleUrl: './ratings.component.scss'
})
export class RatingsComponent implements OnInit {
  readonly pageSizes = PAGE_SIZES;
  readonly searchControl = new FormControl<string | Person>('', { nonNullable: true });
  readonly stars = [1, 2, 3, 4, 5];

  suggestions$!: Observable<UserSummary[] | null>;
  selected?: Person;
  ratings: Rating[] = [];
  meta: RatingsMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = false;
  error = '';

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.suggestions$ = this.searchControl.valueChanges.pipe(
      startWith(''),
      map((value) => (typeof value === 'string' ? value.trim() : '')),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((search) =>
        search.length < 2
          ? of(null)
          : this.adminApi.listUsers({ search, limit: 8 }).pipe(
              map((response) => response.data),
              catchError(() => of([]))
            )
      )
    );

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const userId = params.get('userId');
      if (!userId) {
        this.selected = undefined;
        this.ratings = [];
        return;
      }
      if (this.selected?.id !== userId) {
        this.loadPerson(userId);
      }
      this.load(userId, readPage(params), readLimit(params));
    });
  }

  displayPerson(value: string | Person | null): string {
    return value && typeof value === 'object' ? `${value.firstName} ${value.lastName}` : value ?? '';
  }

  choose(event: MatAutocompleteSelectedEvent): void {
    const person = event.option.value as UserSummary;
    this.selected = person;
    patchQuery(this.router, this.route, { userId: person.id, page: null });
  }

  clear(): void {
    this.searchControl.setValue('');
    patchQuery(this.router, this.route, { userId: null, page: null });
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  /** The designer profile's running average, else the average the API reports for the ratings returned. */
  get average(): number | null {
    const designerAverage = this.selected?.designerProfile?.averageRating;
    if (designerAverage !== undefined && designerAverage !== null && this.selected?.role === 'DESIGNER') {
      return designerAverage;
    }
    return this.meta.total > 0 ? this.meta.averageRating ?? null : null;
  }

  get averageIsPartial(): boolean {
    return this.selected?.role !== 'DESIGNER' && this.meta.totalPages > 1;
  }

  retry(): void {
    const params = this.route.snapshot.queryParamMap;
    const userId = params.get('userId');
    if (userId) {
      this.load(userId, readPage(params), readLimit(params));
    }
  }

  private loadPerson(userId: string): void {
    this.adminApi.getUser(userId).subscribe({
      next: (user: UserDetail) => {
        this.selected = user;
        this.searchControl.setValue(user, { emitEvent: false });
      },
      error: () => {
        // The ratings call reports a missing user; nothing more to show here.
      }
    });
  }

  private load(userId: string, page: number, limit: number): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    this.request = this.adminApi.getRatingsForUser(userId, { page, limit }).subscribe({
      next: (response) => {
        this.ratings = response.data;
        this.meta = response.meta;
        this.isLoading = false;
      },
      error: (error) => {
        this.ratings = [];
        this.error = readApiError(error, 'Could not load ratings.');
        this.isLoading = false;
      }
    });
  }
}
