import { Component, OnDestroy, OnInit } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { DesignsService } from '../../core/services/designs.service';
import { DesignerService } from '../../core/services/designer.service';
import {
  DESIGN_CATEGORIES,
  DESIGN_GENDERS,
  DesignFilters,
  DesignSummary
} from '../../core/models/design.models';
import { PublicDesigner } from '../../core/models/designer.models';
import { readApiError } from '../../core/services/api-error';
import { DesignCardComponent } from '../../shared/components/design-card/design-card.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-explore',
  standalone: true,
  imports: [
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
    FormsModule,
    RouterLink,
    DecimalPipe,
    DesignCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './explore.page.html',
  styleUrl: './explore.page.scss'
})
export class ExplorePage implements OnInit, OnDestroy {
  readonly categories = DESIGN_CATEGORIES;
  readonly genders = DESIGN_GENDERS;

  mode: 'designs' | 'designers' = 'designs';
  search = '';
  category = '';
  gender = '';
  sortBy: NonNullable<DesignFilters['sortBy']> = 'newest';

  designs: DesignSummary[] = [];
  designers: PublicDesigner[] = [];
  page = 1;
  hasMore = false;
  isLoading = true;
  errorMessage = '';

  // Typing fires a request per keystroke otherwise.
  private readonly searchChanges = new Subject<void>();
  private readonly subscriptions = new Subscription();
  private request?: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly designsService: DesignsService,
    private readonly designerService: DesignerService
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.searchChanges.pipe(debounceTime(350)).subscribe(() => this.reload())
    );

    // Home's category chips link here with ?category=.
    this.subscriptions.add(
      this.route.queryParamMap.subscribe((params) => {
        const category = params.get('category');
        if (category !== null && category !== this.category) {
          this.mode = 'designs';
          this.category = category;
          this.reload();
        }
      })
    );

    this.reload();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.request?.unsubscribe();
  }

  onSearchChange(): void {
    this.searchChanges.next();
  }

  onModeChange(): void {
    this.reload();
  }

  clearFilters(): void {
    this.search = '';
    this.category = '';
    this.gender = '';
    this.sortBy = 'newest';
    this.reload();
  }

  refresh(event: RefresherCustomEvent): void {
    this.reload(() => void event.target.complete());
  }

  reload(done?: () => void): void {
    this.page = 1;
    this.fetch(false, done);
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetch(true, () => void event.target.complete());
  }

  private fetch(append: boolean, done?: () => void): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.errorMessage = '';

    const search = this.search.trim() || undefined;
    const fail = (error: unknown) => {
      this.errorMessage = readApiError(error, 'Unable to load results right now.');
      this.isLoading = false;
      this.hasMore = false;
      done?.();
    };

    if (this.mode === 'designers') {
      this.request = this.designerService
        .searchDesigners({ search, page: this.page, limit: PAGE_SIZE })
        .subscribe({
          next: ({ data, meta }) => {
            this.designers = append ? [...this.designers, ...data] : data;
            this.hasMore = meta.page < meta.totalPages;
            this.isLoading = false;
            done?.();
          },
          error: fail
        });
      return;
    }

    this.request = this.designsService
      .listDesigns({
        search,
        category: this.category || undefined,
        gender: this.gender || undefined,
        sortBy: this.sortBy,
        page: this.page,
        limit: PAGE_SIZE
      })
      .subscribe({
        next: ({ data, meta }) => {
          this.designs = append ? [...this.designs, ...data] : data;
          this.hasMore = meta.page < meta.totalPages;
          this.isLoading = false;
          done?.();
        },
        error: fail
      });
  }
}
