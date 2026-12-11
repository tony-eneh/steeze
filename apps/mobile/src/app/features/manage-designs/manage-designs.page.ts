import { Component } from '@angular/core';
import {
  AlertController,
  InfiniteScrollCustomEvent,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonThumbnail,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { RouterLink } from '@angular/router';
import { DesignerService } from '../../core/services/designer.service';
import { ToastService } from '../../core/services/toast.service';
import { ManagedDesign } from '../../core/models/designer.models';
import { primaryImageUrl } from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-manage-designs',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonItemOption,
    IonItemOptions,
    IonItemSliding,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonThumbnail,
    IonTitle,
    IonToolbar,
    RouterLink,
    MoneyPipe,
    StatusPillComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './manage-designs.page.html',
  styleUrl: './manage-designs.page.scss'
})
export class ManageDesignsPage {
  designs: ManagedDesign[] = [];
  page = 1;
  hasMore = false;
  isLoading = true;
  errorMessage = '';

  constructor(
    private readonly designerService: DesignerService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  /** Ionic re-enters the page without re-running ngOnInit. */
  ionViewWillEnter(): void {
    this.load();
  }

  primaryImage(design: ManagedDesign): string | null {
    return primaryImageUrl(design.images);
  }

  refresh(event: RefresherCustomEvent): void {
    this.load(() => void event.target.complete());
  }

  load(done?: () => void): void {
    this.page = 1;
    this.fetch(false, done);
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetch(true, () => void event.target.complete());
  }

  togglePublished(design: ManagedDesign): void {
    const isPublished = !design.isPublished;
    this.designerService.updateDesign(design.id, { isPublished }).subscribe({
      next: () => {
        design.isPublished = isPublished;
        void this.toast.show(isPublished ? 'Design published.' : 'Design unpublished.');
      },
      error: (error) => {
        void this.toast.show(readApiError(error, 'Could not update the design.'));
      }
    });
  }

  async remove(design: ManagedDesign): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Delete design',
      message: `Delete "${design.title}"? Orders already placed keep their details.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    this.designerService.deleteDesign(design.id).subscribe({
      next: () => {
        this.designs = this.designs.filter((item) => item.id !== design.id);
        void this.toast.show('Design deleted.');
      },
      error: (error) => {
        void this.toast.show(readApiError(error, 'Could not delete the design.'));
      }
    });
  }

  private fetch(append: boolean, done?: () => void): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.designerService
      .listMyDesigns({ page: this.page, limit: PAGE_SIZE })
      .subscribe({
        next: ({ data, meta }) => {
          // The API now leaves deleted designs out; older deployments did not.
          const live = data.filter((design) => design.isActive);
          this.designs = append ? [...this.designs, ...live] : live;
          this.hasMore = meta.page < meta.totalPages;
          this.isLoading = false;
          done?.();
        },
        error: (error) => {
          this.errorMessage = readApiError(error, 'Unable to load your designs.');
          this.isLoading = false;
          done?.();
        }
      });
  }
}
