import { Component, OnInit } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonTextarea,
  IonTitle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RatingsService } from '../../core/services/ratings.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { readApiError } from '../../core/services/api-error';
import { StarRatingComponent } from '../../shared/components/star-rating/star-rating.component';

const SCORE_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

@Component({
  selector: 'app-rate-order',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonItem,
    IonTextarea,
    IonTitle,
    IonToolbar,
    FormsModule,
    StarRatingComponent
  ],
  templateUrl: './rate-order.page.html',
  styleUrl: './rate-order.page.scss'
})
export class RateOrderPage implements OnInit {
  score = 0;
  comment = '';
  isSubmitting = false;
  errorMessage = '';
  orderId = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly nav: NavController,
    private readonly ratingsService: RatingsService,
    private readonly auth: AuthService,
    private readonly toast: ToastService
  ) {}

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  get scoreLabel(): string {
    return SCORE_LABELS[this.score] ?? '';
  }

  ngOnInit(): void {
    this.orderId = this.route.snapshot.paramMap.get('id') ?? '';
    if (!this.orderId) {
      this.errorMessage = 'No order was given to rate.';
    }
  }

  submit(): void {
    if (!this.orderId || !this.score || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.ratingsService
      .rateOrder(this.orderId, {
        score: this.score,
        comment: this.comment.trim() || undefined
      })
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          void this.toast.show('Thanks for your rating.');
          void this.nav.navigateBack(
            this.isDesigner ? ['/designer/orders', this.orderId] : ['/orders', this.orderId]
          );
        },
        error: (error) => {
          this.isSubmitting = false;
          // Rating twice, or before confirmation, is refused by the API.
          this.errorMessage = readApiError(error, 'Could not submit your rating.');
        }
      });
  }
}
