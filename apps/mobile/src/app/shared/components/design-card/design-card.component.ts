import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DesignSummary } from '../../../core/models/design.models';
import { primaryImageUrl } from '../../../core/utils/images';
import { MoneyPipe } from '../../pipes/money.pipe';

/** A design tile for the two-up grids (home, explore, designer profile). */
@Component({
  selector: 'app-design-card',
  standalone: true,
  imports: [RouterLink, MoneyPipe],
  template: `
    <a class="design-card" [routerLink]="['/designs', design.id]">
      <div class="design-card__image">
        @if (image) {
          <img [src]="image" [alt]="design.title" loading="lazy" />
        }
      </div>
      <div class="design-card__body">
        <p class="design-card__title">{{ design.title }}</p>
        @if (showDesigner && design.designer) {
          <p class="design-card__meta">{{ design.designer.businessName }}</p>
        } @else {
          <p class="design-card__meta">{{ design.category }}</p>
        }
        <p class="design-card__price">{{ design.basePrice | money: design.currency }}</p>
      </div>
    </a>
  `
})
export class DesignCardComponent {
  @Input({ required: true }) design!: DesignSummary;
  @Input() showDesigner = true;

  get image(): string | null {
    return primaryImageUrl(this.design.images);
  }
}
