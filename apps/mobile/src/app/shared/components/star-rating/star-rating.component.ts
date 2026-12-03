import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';

/** Five stars: tappable when `readonly` is false, a display otherwise. */
@Component({
  selector: 'app-star-rating',
  standalone: true,
  imports: [IonIcon],
  template: `
    <div
      class="stars"
      [class.readonly]="readonly"
      [attr.role]="readonly ? 'img' : 'radiogroup'"
      [attr.aria-label]="readonly ? value + ' out of 5 stars' : 'Rating'"
    >
      @for (star of stars; track star) {
        @if (readonly) {
          <ion-icon
            [name]="iconFor(star)"
            [style.font-size.px]="size"
            aria-hidden="true"
          ></ion-icon>
        } @else {
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="star === value"
            [attr.aria-label]="star + (star === 1 ? ' star' : ' stars')"
            (click)="select(star)"
          >
            <ion-icon [name]="iconFor(star)" [style.font-size.px]="size"></ion-icon>
          </button>
        }
      }
    </div>
  `,
  styles: [
    `
      .stars {
        display: inline-flex;
        gap: 4px;
        color: #f2a93b;
      }
      button {
        background: none;
        border: 0;
        padding: 4px;
        color: inherit;
        cursor: pointer;
      }
    `
  ]
})
export class StarRatingComponent {
  @Input() value = 0;
  @Input() readonly = false;
  @Input() size = 32;
  @Output() valueChange = new EventEmitter<number>();

  readonly stars = [1, 2, 3, 4, 5];

  iconFor(star: number): string {
    if (this.value >= star) {
      return 'star';
    }
    return this.value >= star - 0.5 ? 'star-half' : 'star-outline';
  }

  select(star: number): void {
    this.value = star;
    this.valueChange.emit(star);
  }
}
