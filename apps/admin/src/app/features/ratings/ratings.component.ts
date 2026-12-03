import { Component, DestroyRef, OnInit } from '@angular/core';
import { AsyncPipe, DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../core/services/admin-api.service';
import { Rating, RatingPerson, RatingsMeta, UserDetail, UserSummary } from '../../core/models/api.types';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EnumLabelPipe } from '../../shared/pipes/enum-label.pipe';
import { NotifyService } from '../../shared/services/notify.service';
import { readApiError } from '../../shared/utils/api-error';
import { PAGE_SIZES, pagePatch, patchQuery, readLimit, readPage } from '../../shared/utils/list-query';

type Person = Pick<UserSummary, 'id' | 'firstName' | 'lastName' | 'email' | 'role'> & {
  designerProfile?: { id: string; businessName: string; averageRating: number | null } | null;
};

const SCORES = [1, 2, 3, 4] as const;

/**
 * Rating moderation. By default every rating, newest first, filtered by a
 * maximum score or comment text; picking a person shows the ratings they
 * received instead. Any rating can be removed with a reason.
 */
@Component({
  selector: 'app-ratings',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    DecimalPipe,
    LowerCasePipe,
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    EnumLabelPipe
  ],
  templateUrl: './ratings.component.html',
  styleUrl: './ratings.component.scss'
})
export class RatingsComponent implements OnInit {
  readonly pageSizes = PAGE_SIZES;
  readonly scores = SCORES;
  readonly stars = [1, 2, 3, 4, 5];
  readonly personControl = new FormControl<string | Person>('', { nonNullable: true });
  readonly scoreControl = new FormControl<number | null>(null);
  readonly commentControl = new FormControl('', { nonNullable: true });

  suggestions$!: Observable<UserSummary[] | null>;
  selected?: Person;
  ratings: Rating[] = [];
  meta: RatingsMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };
  isLoading = true;
  error = '';
  busyId: string | null = null;

  private request?: Subscription;

  constructor(
    private adminApi: AdminApiService,
    private confirm: ConfirmDialogService,
    private notify: NotifyService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.suggestions$ = this.personControl.valueChanges.pipe(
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

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.scoreControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((score) => patchQuery(this.router, this.route, { maxScore: score ?? null, page: null }));

    this.commentControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => patchQuery(this.router, this.route, { search: search.trim() || null, page: null }));
  }

  displayPerson(value: string | Person | null): string {
    return value && typeof value === 'object' ? `${value.firstName} ${value.lastName}` : value ?? '';
  }

  choose(event: MatAutocompleteSelectedEvent): void {
    const person = event.option.value as UserSummary;
    this.selected = person;
    patchQuery(this.router, this.route, { userId: person.id, page: null });
  }

  clearPerson(): void {
    this.personControl.setValue('');
    patchQuery(this.router, this.route, { userId: null, page: null });
  }

  showLowScores(): void {
    this.scoreControl.setValue(2);
  }

  onPage(event: PageEvent): void {
    patchQuery(this.router, this.route, pagePatch(event));
  }

  /** The API's average across every rating the person has received. */
  get average(): number | null {
    return this.meta.total > 0 ? this.meta.averageRating ?? null : null;
  }

  get selectedLink(): string[] {
    const profile = this.selected?.designerProfile;
    return profile ? ['/designers', profile.id] : ['/users', this.selected?.id ?? ''];
  }

  personName(person?: RatingPerson): string {
    return person ? `${person.firstName} ${person.lastName}`.trim() : 'Someone';
  }

  remove(rating: Rating): void {
    if (this.busyId) {
      return;
    }

    const author = this.personName(rating.rater);
    this.confirm
      .ask({
        title: 'Remove this rating?',
        message:
          `${rating.score}/5 from ${author}${rating.order ? ` on ${rating.order.orderNumber}` : ''}` +
          (rating.comment ? `: "${rating.comment}"` : '') +
          `\n\nIt is deleted for good. If it was about a designer, their average is recalculated. ${author} is notified.`,
        confirmText: 'Remove rating',
        confirmColor: 'warn',
        noteLabel: 'Reason, told to the author (optional)',
        noteHint: 'For example: it contained personal details, or it was not about this order.'
      })
      .subscribe((result) => {
        if (!result) {
          return;
        }
        this.busyId = rating.id;
        this.adminApi.removeRating(rating.id, result.note).subscribe({
          next: () => {
            this.busyId = null;
            this.notify.success(`Rating from ${author} removed.`);
            this.load();
          },
          error: (error) => {
            this.busyId = null;
            this.notify.error(error, 'Could not remove the rating.');
          }
        });
      });
  }

  load(): void {
    const params = this.route.snapshot.queryParamMap;
    const userId = params.get('userId');
    const maxScore = Number(params.get('maxScore'));
    const score = (SCORES as readonly number[]).includes(maxScore) ? maxScore : null;
    const search = params.get('search') ?? '';
    const page = { page: readPage(params), limit: readLimit(params) };

    this.scoreControl.setValue(score, { emitEvent: false });
    if (this.commentControl.value.trim() !== search) {
      this.commentControl.setValue(search, { emitEvent: false });
    }

    // One person's ratings come from an endpoint without score or text filters.
    if (userId) {
      this.scoreControl.disable({ emitEvent: false });
      this.commentControl.disable({ emitEvent: false });
      if (this.selected?.id !== userId) {
        this.loadPerson(userId);
      }
    } else {
      this.selected = undefined;
      this.scoreControl.enable({ emitEvent: false });
      this.commentControl.enable({ emitEvent: false });
    }

    this.request?.unsubscribe();
    this.isLoading = true;
    this.error = '';
    const source = userId
      ? this.adminApi.getRatingsForUser(userId, page)
      : this.adminApi.listRatings({ ...page, maxScore: score, search });
    this.request = source.subscribe({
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

  private loadPerson(userId: string): void {
    this.adminApi.getUser(userId).subscribe({
      next: (user: UserDetail) => {
        this.selected = user;
        this.personControl.setValue(user, { emitEvent: false });
      },
      error: () => {
        // The ratings call reports a missing user; nothing more to show here.
      }
    });
  }
}
