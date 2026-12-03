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
  IonIcon,
  IonInput,
  IonItem,
  IonTextarea,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { DesignerService } from '../../core/services/designer.service';
import { MediaService } from '../../core/services/media.service';
import { ToastService } from '../../core/services/toast.service';
import {
  DesignerProfilePayload,
  DesignerSelf
} from '../../core/models/designer.models';
import {
  UploadRejectedError,
  prepareImageForUpload
} from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

/** The designer edits their shop and sees where verification stands. */
@Component({
  selector: 'app-designer-shop',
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
    IonIcon,
    IonInput,
    IonItem,
    IonTextarea,
    IonTitle,
    IonToolbar,
    FormsModule,
    RouterLink,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './designer-shop.page.html',
  styleUrl: './designer-shop.page.scss'
})
export class DesignerShopPage implements OnInit {
  shop: DesignerSelf | null = null;
  bannerUrl = '';
  form = {
    businessName: '',
    bio: '',
    shopAddress: '',
    shopCity: '',
    shopState: ''
  };

  isLoading = true;
  isSaving = false;
  isUploading = false;
  errorMessage = '';

  constructor(
    private readonly designerService: DesignerService,
    private readonly media: MediaService,
    private readonly toast: ToastService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get canSave(): boolean {
    const { businessName, shopAddress, shopCity, shopState } = this.form;
    return [businessName, shopAddress, shopCity, shopState].every(
      (value) => value.trim().length > 0
    );
  }

  load(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.designerService.getMyProfile().subscribe({
      next: ({ data }) => {
        this.apply(data);
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = readApiError(error, 'Unable to load your shop.');
        this.isLoading = false;
      }
    });
  }

  save(): void {
    if (!this.canSave || this.isSaving || !this.shop) {
      return;
    }

    // Send only what changed: renaming regenerates the public address.
    const payload: DesignerProfilePayload = {};
    for (const key of Object.keys(this.form) as Array<keyof typeof this.form>) {
      const value = this.form[key].trim();
      if (value !== (this.shop[key] ?? '')) {
        payload[key] = value;
      }
    }

    if (!Object.keys(payload).length) {
      void this.toast.show('Nothing to save.');
      return;
    }

    this.isSaving = true;
    this.designerService
      .updateProfile(payload)
      .pipe(switchMap(() => this.designerService.getMyProfile()))
      .subscribe({
        next: ({ data }) => {
          this.isSaving = false;
          this.apply(data);
          void this.toast.show('Shop details saved.');
        },
        error: (error) => {
          this.isSaving = false;
          void this.toast.show(readApiError(error, 'Could not save your shop details.'));
        }
      });
  }

  async onBannerSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked || this.isUploading) {
      return;
    }

    let file: File;
    try {
      file = await prepareImageForUpload(picked);
    } catch (error) {
      void this.toast.show(
        error instanceof UploadRejectedError ? error.message : 'Could not read that photo.'
      );
      return;
    }

    this.isUploading = true;
    this.media
      .upload(file, 'banners')
      .pipe(
        switchMap(({ data }) =>
          this.designerService.updateProfile({ bannerUrl: data.url })
        )
      )
      .subscribe({
        next: ({ data }) => {
          this.isUploading = false;
          this.bannerUrl = data?.bannerUrl ?? this.bannerUrl;
          void this.toast.show('Banner updated.');
          this.load();
        },
        error: (error) => {
          this.isUploading = false;
          void this.toast.show(readApiError(error, 'Could not upload the banner.'));
        }
      });
  }

  private apply(shop: DesignerSelf): void {
    this.shop = shop;
    this.bannerUrl = shop.bannerUrl ?? '';
    this.form = {
      businessName: shop.businessName ?? '',
      bio: shop.bio ?? '',
      shopAddress: shop.shopAddress ?? '',
      shopCity: shop.shopCity ?? '',
      shopState: shop.shopState ?? ''
    };
  }
}
