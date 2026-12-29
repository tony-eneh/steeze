import { Component, OnInit, inject } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCheckbox,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonRadio,
  IonRadioGroup,
  IonSkeletonText,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DesignsService } from '../../core/services/designs.service';
import { AuthService } from '../../core/services/auth.service';
import { DESIGN_GENDERS, DesignDetail } from '../../core/models/design.models';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { StarRatingComponent } from '../../shared/components/star-rating/star-rating.component';
import { AnalyticsService } from '../../core/services/analytics.service';

@Component({
  selector: 'app-design-detail',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCheckbox,
    IonChip,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonRadio,
    IonRadioGroup,
    IonSkeletonText,
    IonTitle,
    IonToolbar,
    FormsModule,
    DecimalPipe,
    RouterLink,
    MoneyPipe,
    ErrorStateComponent,
    ListSkeletonComponent,
    StarRatingComponent
  ],
  templateUrl: './design-detail.page.html',
  styleUrl: './design-detail.page.scss'
})
export class DesignDetailPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  design: DesignDetail | null = null;
  isLoading = true;
  errorMessage = '';
  activeImage = 0;

  selectedFabricId = '';
  selectedSizeLabel = '';
  selectedAddOnIds: string[] = [];

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly designsService: DesignsService,
    private readonly auth: AuthService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  /** The API refuses an order without a size when the design prices sizes. */
  get sizeMissing(): boolean {
    return !!this.design?.sizePricings.length && !this.selectedSizeLabel;
  }

  load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.errorMessage = 'Design not found.';
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.designsService.getDesign(id).subscribe({
      next: (response) => {
        this.design = response.data;
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load this design.');
        this.isLoading = false;
      }
    });
  }

  genderLabel(gender: string): string {
    return (
      DESIGN_GENDERS.find((option) => option.value === gender.toLowerCase())
        ?.label ?? gender
    );
  }

  onGalleryScroll(event: Event): void {
    const gallery = event.target as HTMLElement;
    this.activeImage = Math.round(gallery.scrollLeft / Math.max(1, gallery.clientWidth));
  }

  /** Mirrors the API's calculation so the price shown matches the order. */
  get total(): number {
    if (!this.design) {
      return 0;
    }

    const fabric = this.design.fabricOptions.find(
      (option) => option.id === this.selectedFabricId
    );
    const size = this.design.sizePricings.find(
      (pricing) => pricing.sizeLabel === this.selectedSizeLabel
    );
    const addOns = this.design.addOns.filter((addOn) =>
      this.selectedAddOnIds.includes(addOn.id)
    );

    return (
      Number(this.design.basePrice) +
      Number(fabric?.priceAdjustment ?? 0) +
      Number(size?.priceAdjustment ?? 0) +
      addOns.reduce((sum, addOn) => sum + Number(addOn.price), 0)
    );
  }

  toggleAddOn(addOnId: string): void {
    this.selectedAddOnIds = this.selectedAddOnIds.includes(addOnId)
      ? this.selectedAddOnIds.filter((id) => id !== addOnId)
      : [...this.selectedAddOnIds, addOnId];
  }

  isAddOnSelected(addOnId: string): boolean {
    return this.selectedAddOnIds.includes(addOnId);
  }

  startOrder(): void {
    if (!this.design || this.sizeMissing) {
      return;
    }

    this.analytics.track('order_started', {
      design_id: this.design.id,
      designer_id: this.design.designer?.id,
      add_ons: this.selectedAddOnIds.length
    });

    void this.router.navigate(['/checkout'], {
      queryParams: {
        designId: this.design.id,
        fabricOptionId: this.selectedFabricId || undefined,
        sizeLabel: this.selectedSizeLabel || undefined,
        addOnIds: this.selectedAddOnIds.length
          ? this.selectedAddOnIds.join(',')
          : undefined
      }
    });
  }
}
