import { Component } from '@angular/core';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DesignsService } from '../../core/services/designs.service';
import { DesignerService } from '../../core/services/designer.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { DESIGN_CATEGORIES, DesignSummary } from '../../core/models/design.models';
import { PublicDesigner } from '../../core/models/designer.models';
import { readApiError } from '../../core/services/api-error';
import { SectionHeaderComponent } from '../../shared/components/section-header/section-header.component';
import { DesignCardComponent } from '../../shared/components/design-card/design-card.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    DecimalPipe,
    IonBadge,
    IonButton,
    IonButtons,
    IonChip,
    IonContent,
    IonHeader,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    RouterLink,
    SectionHeaderComponent,
    DesignCardComponent,
    ListSkeletonComponent,
    ErrorStateComponent,
    EmptyStateComponent
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss'
})
export class HomePage {
  readonly categories = DESIGN_CATEGORIES.slice(0, 8);
  readonly unreadCount = this.notifications.unreadCount;

  designs: DesignSummary[] = [];
  designers: PublicDesigner[] = [];
  isLoading = true;
  errorMessage = '';

  constructor(
    private readonly designsService: DesignsService,
    private readonly designerService: DesignerService,
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService
  ) {}

  get firstName(): string {
    return this.auth.user()?.firstName ?? '';
  }

  ionViewWillEnter(): void {
    this.load();
    this.notifications.refreshUnreadCount();
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      designs: this.designsService.listDesigns({ limit: 6 }),
      // Designers are a nice-to-have here; their failure must not hide designs.
      designers: this.designerService
        .searchDesigners({ limit: 8 })
        .pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ designs, designers }) => {
        this.designs = designs.data ?? [];
        this.designers = designers?.data ?? [];
        this.isLoading = false;
        done?.();
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load designs right now.');
        this.isLoading = false;
        done?.();
      }
    });
  }
}
