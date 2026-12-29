import { Component, OnInit, inject } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonRadio,
  IonRadioGroup,
  IonTextarea,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DesignsService } from '../../core/services/designs.service';
import { AccountService } from '../../core/services/account.service';
import { OrdersService } from '../../core/services/orders.service';
import { MeasurementsService } from '../../core/services/measurements.service';
import { SettingsService } from '../../core/services/settings.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { DesignDetail } from '../../core/models/design.models';
import { Address } from '../../core/models/account.models';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';
import { AnalyticsService } from '../../core/services/analytics.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonRadio,
    IonRadioGroup,
    IonTextarea,
    IonTitle,
    IonToolbar,
    FormsModule,
    RouterLink,
    MoneyPipe,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './checkout.page.html',
  styleUrl: './checkout.page.scss'
})
export class CheckoutPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  design: DesignDetail | null = null;
  addresses: Address[] = [];
  selectedAddressId = '';
  specialInstructions = '';
  deliveryFee = 0;

  designId = '';
  fabricOptionId = '';
  sizeLabel = '';
  addOnIds: string[] = [];

  measurementsLinked = false;
  isLoading = true;
  isPlacing = false;
  errorMessage = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly designsService: DesignsService,
    private readonly accountService: AccountService,
    private readonly ordersService: OrdersService,
    private readonly measurementsService: MeasurementsService,
    private readonly settings: SettingsService,
    private readonly auth: AuthService,
    private readonly toast: ToastService
  ) {}

  get isDesigner(): boolean {
    return this.auth.isDesigner();
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.designId = params.get('designId') ?? '';
    this.fabricOptionId = params.get('fabricOptionId') ?? '';
    this.sizeLabel = params.get('sizeLabel') ?? '';
    this.addOnIds = (params.get('addOnIds') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    this.settings.getPublic().subscribe((settings) => {
      this.deliveryFee = Number(settings.deliveryFee) || 0;
    });

    this.loadDesign();
  }

  /** Addresses and measurements change on other pages; re-read on return. */
  ionViewWillEnter(): void {
    this.loadAddresses();
    this.measurementsService.getMine().subscribe({
      next: () => (this.measurementsLinked = true),
      error: () => (this.measurementsLinked = false)
    });
  }

  loadDesign(): void {
    if (!this.designId) {
      this.errorMessage = 'Pick a design before checking out.';
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.designsService.getDesign(this.designId).subscribe({
      next: (response) => {
        this.design = response.data;
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load that design.');
        this.isLoading = false;
      }
    });
  }

  get selectedFabric() {
    return (
      this.design?.fabricOptions.find((option) => option.id === this.fabricOptionId) ??
      null
    );
  }

  get selectedSize() {
    return (
      this.design?.sizePricings.find((pricing) => pricing.sizeLabel === this.sizeLabel) ??
      null
    );
  }

  get selectedAddOns() {
    return (this.design?.addOns ?? []).filter((addOn) =>
      this.addOnIds.includes(addOn.id)
    );
  }

  /** The API's sum: base, options, add-ons and the flat delivery fee. */
  get total(): number {
    if (!this.design) {
      return 0;
    }

    return (
      Number(this.design.basePrice) +
      Number(this.selectedFabric?.priceAdjustment ?? 0) +
      Number(this.selectedSize?.priceAdjustment ?? 0) +
      this.selectedAddOns.reduce((sum, addOn) => sum + Number(addOn.price), 0) +
      this.deliveryFee
    );
  }

  placeOrder(): void {
    if (!this.design || !this.selectedAddressId || this.isPlacing) {
      return;
    }

    this.isPlacing = true;
    this.ordersService
      .createOrder({
        designId: this.design.id,
        deliveryAddressId: this.selectedAddressId,
        fabricOptionId: this.fabricOptionId || undefined,
        sizeLabel: this.sizeLabel || undefined,
        addOnIds: this.addOnIds.length
          ? this.addOnIds.map((addOnId) => ({ addOnId }))
          : undefined,
        specialInstructions: this.specialInstructions.trim() || undefined
      })
      .subscribe({
        next: (response) => {
          this.isPlacing = false;
          this.analytics.track('order_placed', {
            order_id: response.data.id,
            design_id: this.designId
          });
          // Payment takes over from here; back from it should land on the
          // order, not on a checkout that would place a second one.
          void this.router.navigate(['/payment'], {
            queryParams: { orderId: response.data.id },
            replaceUrl: true
          });
        },
        error: (error) => {
          this.isPlacing = false;
          void this.toast.show(readApiError(error, 'Could not place the order.'));
        }
      });
  }

  private loadAddresses(): void {
    this.accountService.listAddresses().subscribe({
      next: (response) => {
        this.addresses = response.data ?? [];
        const stillThere = this.addresses.some(
          (address) => address.id === this.selectedAddressId
        );
        if (!stillThere) {
          this.selectedAddressId =
            this.addresses.find((address) => address.isDefault)?.id ??
            this.addresses[0]?.id ??
            '';
        }
      }
    });
  }
}
