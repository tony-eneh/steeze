import { Component, OnInit, inject } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { DesignerService } from '../../core/services/designer.service';
import { PublicDesigner } from '../../core/models/designer.models';
import { DesignSummary } from '../../core/models/design.models';
import { readApiError } from '../../core/services/api-error';
import { DesignCardComponent } from '../../shared/components/design-card/design-card.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { StarRatingComponent } from '../../shared/components/star-rating/star-rating.component';
import { AnalyticsService } from '../../core/services/analytics.service';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-designer-profile',
  standalone: true,
  imports: [
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    DecimalPipe,
    DesignCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent,
    StarRatingComponent
  ],
  templateUrl: './designer-profile.page.html',
  styleUrl: './designer-profile.page.scss'
})
export class DesignerProfilePage implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  designer: PublicDesigner | null = null;
  designs: DesignSummary[] = [];
  page = 1;
  hasMore = false;
  isLoading = true;
  isLoadingDesigns = true;
  errorMessage = '';

  private slug = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly designerService: DesignerService
  ) {}

  ngOnInit(): void {
    this.slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.load();
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    if (!this.slug) {
      this.errorMessage = 'Designer not found.';
      this.isLoading = false;
      done?.();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.designerService.getPublicProfile(this.slug).subscribe({
      next: (response) => {
        this.designer = response.data;
        this.isLoading = false;
        // Not on pull-to-refresh: one view per visit.
        if (!done) {
          this.analytics.track('designer_viewed', { designer_id: response.data.id });
        }
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load this designer.');
        this.isLoading = false;
        done?.();
      }
    });

    this.page = 1;
    this.fetchDesigns(false);
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetchDesigns(true, () => void event.target.complete());
  }

  private fetchDesigns(append: boolean, done?: () => void): void {
    this.isLoadingDesigns = true;
    this.designerService
      .getPublicDesigns(this.slug, { page: this.page, limit: PAGE_SIZE })
      .subscribe({
        next: ({ data, meta }) => {
          this.designs = append ? [...this.designs, ...data] : data;
          this.hasMore = meta.page < meta.totalPages;
          this.isLoadingDesigns = false;
          done?.();
        },
        error: () => {
          this.hasMore = false;
          this.isLoadingDesigns = false;
          done?.();
        }
      });
  }
}
