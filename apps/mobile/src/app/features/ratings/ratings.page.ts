import { Component } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RatingsService } from '../../core/services/ratings.service';
import { AuthService } from '../../core/services/auth.service';
import { Rating } from '../../core/models/engagement.models';
import { readApiError } from '../../core/services/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { StarRatingComponent } from '../../shared/components/star-rating/star-rating.component';

/** Ratings the signed-in user has received. */
@Component({
  selector: 'app-ratings',
  standalone: true,
  imports: [
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent,
    StarRatingComponent
  ],
  templateUrl: './ratings.page.html',
  styleUrl: './ratings.page.scss'
})
export class RatingsPage {
  ratings: Rating[] = [];
  total = 0;
  isLoading = true;
  errorMessage = '';

  constructor(
    private readonly ratingsService: RatingsService,
    private readonly authService: AuthService
  ) {}

  ionViewWillEnter(): void {
    this.load();
  }

  get average(): number {
    if (!this.ratings.length) {
      return 0;
    }
    const sum = this.ratings.reduce((total, rating) => total + rating.score, 0);
    return Math.round((sum / this.ratings.length) * 10) / 10;
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    const userId = this.authService.user()?.id;
    if (!userId) {
      this.isLoading = false;
      done?.();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.ratingsService.listForUser(userId, { limit: 50 }).subscribe({
      next: ({ data, meta }) => {
        this.ratings = data ?? [];
        this.total = meta?.total ?? this.ratings.length;
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your ratings.');
        this.isLoading = false;
        done?.();
      }
    });
  }
}
