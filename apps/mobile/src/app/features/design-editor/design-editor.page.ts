import { Component, OnInit } from '@angular/core';
import {
  AlertController,
  AlertInput,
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
  IonLabel,
  IonList,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { DesignerService } from '../../core/services/designer.service';
import { MediaService } from '../../core/services/media.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiResponse } from '../../core/models/api.models';
import {
  AddOnPayload,
  DesignPayload,
  EditableDesign,
  FabricPayload,
  SizePricingPayload
} from '../../core/models/designer.models';
import {
  DESIGN_CATEGORIES,
  DESIGN_GENDERS,
  DesignAddOn,
  FabricOption,
  SizePricing
} from '../../core/models/design.models';
import {
  UploadRejectedError,
  prepareImageForUpload
} from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

type PromptValues = Record<string, string | undefined>;

/**
 * Creates a design, then edits it: details, photos, sizes, fabrics and
 * add-ons. Drafts load through GET /designs/mine/:id, which also returns
 * options the designer has turned off.
 */
@Component({
  selector: 'app-design-editor',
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
    IonLabel,
    IonList,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToggle,
    IonToolbar,
    FormsModule,
    MoneyPipe,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './design-editor.page.html',
  styleUrl: './design-editor.page.scss'
})
export class DesignEditorPage implements OnInit {
  readonly genders = DESIGN_GENDERS;

  designId = '';
  design: EditableDesign | null = null;

  details = {
    title: '',
    description: '',
    category: '',
    gender: '',
    basePrice: null as number | string | null,
    estimatedDays: null as number | string | null,
    isPublished: false
  };

  isLoading = false;
  isSaving = false;
  isUploading = false;
  loadError = '';
  detailsError = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly nav: NavController,
    private readonly designerService: DesignerService,
    private readonly media: MediaService,
    private readonly toast: ToastService,
    private readonly alerts: AlertController
  ) {}

  ngOnInit(): void {
    this.designId = this.route.snapshot.paramMap.get('id') ?? '';
    if (this.designId) {
      this.loadDesign();
    }
  }

  get isEditing(): boolean {
    return Boolean(this.designId);
  }

  /** The preset list, plus a category typed before the list existed. */
  get categoryOptions(): string[] {
    const current = this.details.category;
    return current && !DESIGN_CATEGORIES.includes(current)
      ? [...DESIGN_CATEGORIES, current]
      : DESIGN_CATEGORIES;
  }

  loadDesign(): void {
    this.isLoading = true;
    this.loadError = '';

    this.designerService.getDesign(this.designId).subscribe({
      next: ({ data }) => {
        this.applyDesign(data);
        this.isLoading = false;
      },
      error: (error) => {
        this.loadError = readApiError(error, 'Unable to load this design.');
        this.isLoading = false;
      }
    });
  }

  save(): void {
    if (this.isSaving) {
      return;
    }

    const payload = this.validDetails();
    if (!payload) {
      return;
    }

    this.isSaving = true;

    if (!this.isEditing) {
      this.designerService.createDesign(payload).subscribe({
        next: ({ data }) => {
          this.isSaving = false;
          void this.toast.show('Design created. Now add photos.');
          // Swap the "new" page for the editor of the saved design.
          void this.nav.navigateForward(['/designer/designs', data.id, 'edit'], {
            replaceUrl: true
          });
        },
        error: (error) => {
          this.isSaving = false;
          this.detailsError = readApiError(error, 'Could not create the design.');
        }
      });
      return;
    }

    this.designerService
      .updateDesign(this.designId, payload)
      .pipe(switchMap(() => this.designerService.getDesign(this.designId)))
      .subscribe({
        next: ({ data }) => {
          this.isSaving = false;
          this.applyDesign(data);
          void this.toast.show('Design saved.');
        },
        error: (error) => {
          this.isSaving = false;
          this.detailsError = readApiError(error, 'Could not save the design.');
        }
      });
  }

  // ===== Photos =====

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked || !this.isEditing || this.isUploading) {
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
      .upload(file, 'designs')
      .pipe(
        switchMap(({ data }) =>
          this.designerService.attachImage(this.designId, data.url, this.details.title.trim())
        )
      )
      .subscribe({
        next: () => {
          this.isUploading = false;
          void this.toast.show('Photo added.');
          this.loadDesign();
        },
        error: (error) => {
          this.isUploading = false;
          void this.toast.show(readApiError(error, 'Could not upload the photo.'));
        }
      });
  }

  makePrimary(imageId: string): void {
    this.mutate(
      this.designerService.setPrimaryImage(this.designId, imageId),
      'Thumbnail updated.'
    );
  }

  async removeImage(imageId: string): Promise<void> {
    if (await this.confirm('Remove this photo?')) {
      this.mutate(this.designerService.removeImage(this.designId, imageId), 'Photo removed.');
    }
  }

  // ===== Sizes =====

  async editSize(size?: SizePricing): Promise<void> {
    const values = await this.prompt(size ? 'Edit size' : 'Add a size', [
      {
        name: 'sizeLabel',
        type: 'text',
        placeholder: 'Size, e.g. M, 42 or Custom',
        value: size?.sizeLabel ?? ''
      },
      {
        name: 'priceAdjustment',
        type: 'number',
        placeholder: 'Extra charge in NGN (0 for none)',
        value: size ? Number(size.priceAdjustment) : ''
      }
    ], (input) => {
      if (!input['sizeLabel']?.trim()) {
        return 'Enter the size.';
      }
      return parseAmount(input['priceAdjustment'], true) === null
        ? 'Enter the extra charge as a number.'
        : null;
    });
    if (!values) {
      return;
    }

    const payload: SizePricingPayload = {
      sizeLabel: values['sizeLabel']!.trim(),
      priceAdjustment: parseAmount(values['priceAdjustment'], true) ?? 0
    };
    this.mutate(
      size
        ? this.designerService.updateSizePricing(this.designId, size.id, payload)
        : this.designerService.addSizePricing(this.designId, payload),
      size ? 'Size updated.' : 'Size added.'
    );
  }

  async removeSize(size: SizePricing): Promise<void> {
    if (await this.confirm(`Delete size ${size.sizeLabel}?`)) {
      this.mutate(
        this.designerService.removeSizePricing(this.designId, size.id),
        'Size deleted.'
      );
    }
  }

  // ===== Fabrics =====

  async editFabric(fabric?: FabricOption): Promise<void> {
    const values = await this.prompt(fabric ? 'Edit fabric' : 'Add a fabric', [
      { name: 'name', type: 'text', placeholder: 'Fabric, e.g. Ankara cotton', value: fabric?.name ?? '' },
      { name: 'color', type: 'text', placeholder: 'Colour name (optional)', value: fabric?.color ?? '' },
      { name: 'colorHex', type: 'text', placeholder: 'Colour code, e.g. #22306B (optional)', value: fabric?.colorHex ?? '' },
      {
        name: 'priceAdjustment',
        type: 'number',
        placeholder: 'Extra charge in NGN (0 for none)',
        value: fabric ? Number(fabric.priceAdjustment) : ''
      }
    ], (input) => {
      if (!input['name']?.trim()) {
        return 'Enter the fabric name.';
      }
      const hex = input['colorHex']?.trim();
      if (hex && !/^#?[0-9a-f]{6}$/i.test(hex)) {
        return 'Colour codes look like #22306B.';
      }
      return parseAmount(input['priceAdjustment'], true) === null
        ? 'Enter the extra charge as a number.'
        : null;
    });
    if (!values) {
      return;
    }

    // Only the fields the API's fabric DTO declares; anything else is a 400.
    // Editing sends empty strings so a colour can be cleared.
    const hex = values['colorHex']?.trim();
    const cleared = fabric ? '' : undefined;
    const payload: FabricPayload = {
      name: values['name']!.trim(),
      color: values['color']?.trim() || cleared,
      colorHex: hex ? (hex.startsWith('#') ? hex : `#${hex}`).toUpperCase() : cleared,
      priceAdjustment: parseAmount(values['priceAdjustment'], true) ?? 0
    };
    this.mutate(
      fabric
        ? this.designerService.updateFabric(this.designId, fabric.id, payload)
        : this.designerService.addFabric(this.designId, payload),
      fabric ? 'Fabric updated.' : 'Fabric added.'
    );
  }

  toggleFabric(fabric: FabricOption, isAvailable: boolean): void {
    if (fabric.isAvailable === isAvailable) {
      return;
    }
    this.mutate(
      this.designerService.updateFabric(this.designId, fabric.id, { isAvailable }),
      isAvailable ? `${fabric.name} is available again.` : `${fabric.name} turned off.`
    );
  }

  async removeFabric(fabric: FabricOption): Promise<void> {
    if (await this.confirm(`Delete ${fabric.name}? If it has been ordered, it is turned off instead.`)) {
      this.mutate(this.designerService.removeFabric(this.designId, fabric.id));
    }
  }

  // ===== Add-ons =====

  async editAddOn(addOn?: DesignAddOn): Promise<void> {
    const values = await this.prompt(addOn ? 'Edit add-on' : 'Add an add-on', [
      { name: 'name', type: 'text', placeholder: 'Add-on, e.g. Hand embroidery', value: addOn?.name ?? '' },
      { name: 'description', type: 'textarea', placeholder: 'Short description (optional)', value: addOn?.description ?? '' },
      { name: 'price', type: 'number', placeholder: 'Price in NGN', value: addOn ? Number(addOn.price) : '' }
    ], (input) => {
      if (!input['name']?.trim()) {
        return 'Enter the add-on name.';
      }
      const price = parseAmount(input['price'], false);
      return price === null || price < 0 ? 'Enter the price as a number.' : null;
    });
    if (!values) {
      return;
    }

    const payload: AddOnPayload = {
      name: values['name']!.trim(),
      description: values['description']?.trim() || (addOn ? '' : undefined),
      price: parseAmount(values['price'], false) ?? 0
    };
    this.mutate(
      addOn
        ? this.designerService.updateAddOn(this.designId, addOn.id, payload)
        : this.designerService.addAddOn(this.designId, payload),
      addOn ? 'Add-on updated.' : 'Add-on added.'
    );
  }

  toggleAddOn(addOn: DesignAddOn, isAvailable: boolean): void {
    if (addOn.isAvailable === isAvailable) {
      return;
    }
    this.mutate(
      this.designerService.updateAddOn(this.designId, addOn.id, { isAvailable }),
      isAvailable ? `${addOn.name} is available again.` : `${addOn.name} turned off.`
    );
  }

  async removeAddOn(addOn: DesignAddOn): Promise<void> {
    if (await this.confirm(`Delete ${addOn.name}? If it has been ordered, it is turned off instead.`)) {
      this.mutate(this.designerService.removeAddOn(this.designId, addOn.id));
    }
  }

  // ===== Helpers =====

  private validDetails(): DesignPayload | null {
    const { title, description, category, gender, basePrice, estimatedDays, isPublished } =
      this.details;
    const price = parseAmount(basePrice, false);
    const days = parseAmount(estimatedDays, false);

    this.detailsError = '';
    if (!title.trim() || !description.trim() || !category) {
      this.detailsError = 'Give the design a title, description and category.';
    } else if (price === null || price < 0) {
      this.detailsError = 'Enter the base price as a number.';
    } else if (days !== null && (!Number.isInteger(days) || days < 1)) {
      this.detailsError = 'Days to make should be a whole number, 1 or more.';
    } else if (isPublished && this.isEditing && !this.design?.images.length) {
      this.detailsError = 'Add at least one photo before publishing.';
    }

    if (this.detailsError || price === null) {
      return null;
    }

    return {
      title: title.trim(),
      description: description.trim(),
      category,
      basePrice: price,
      gender: gender || undefined,
      estimatedDays: days ?? undefined,
      ...(this.isEditing && { isPublished })
    };
  }

  private applyDesign(design: EditableDesign): void {
    this.design = design;
    this.details = {
      title: design.title,
      description: design.description,
      category: design.category,
      gender: design.gender ?? '',
      basePrice: Number(design.basePrice),
      estimatedDays: design.estimatedDays ?? null,
      isPublished: design.isPublished
    };
  }

  /** Runs a change, says what happened (the API's word if it differs), reloads. */
  private mutate(request: Observable<ApiResponse<unknown>>, success?: string): void {
    request.subscribe({
      next: (response) => {
        void this.toast.show(success ?? response?.message ?? 'Saved.');
        this.loadDesign();
      },
      error: (error) => {
        void this.toast.show(readApiError(error, 'Could not save that change.'));
        this.loadDesign();
      }
    });
  }

  private async prompt(
    header: string,
    inputs: AlertInput[],
    validate: (values: PromptValues) => string | null
  ): Promise<PromptValues | null> {
    const alert = await this.alerts.create({
      header,
      inputs,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Save',
          role: 'confirm',
          handler: (values: PromptValues) => {
            const problem = validate(values ?? {});
            if (problem) {
              void this.toast.show(problem);
              return false;
            }
            return true;
          }
        }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss<{ values?: PromptValues }>();
    return role === 'confirm' ? data?.values ?? {} : null;
  }

  private async confirm(message: string): Promise<boolean> {
    const alert = await this.alerts.create({
      message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive' }
      ]
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'destructive';
  }
}

/**
 * Reads a typed amount. Empty counts as 0 when `emptyIsZero`, else as
 * missing (null); anything that is not a number is null.
 */
function parseAmount(
  value: number | string | null | undefined,
  emptyIsZero: boolean
): number | null {
  if (value === null || value === undefined || String(value).trim() === '') {
    return emptyIsZero ? 0 : null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}
