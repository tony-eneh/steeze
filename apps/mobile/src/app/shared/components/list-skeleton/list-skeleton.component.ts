import { Component, Input } from '@angular/core';
import {
  IonItem,
  IonLabel,
  IonList,
  IonSkeletonText,
  IonThumbnail
} from '@ionic/angular/standalone';

/** Placeholder rows shown while a list loads. */
@Component({
  selector: 'app-list-skeleton',
  standalone: true,
  imports: [IonItem, IonLabel, IonList, IonSkeletonText, IonThumbnail],
  template: `
    <ion-list [inset]="inset" aria-busy="true" aria-label="Loading">
      @for (row of rowList; track $index) {
        <ion-item lines="full">
          @if (thumbnail) {
            <ion-thumbnail slot="start">
              <ion-skeleton-text [animated]="true"></ion-skeleton-text>
            </ion-thumbnail>
          }
          <ion-label>
            <h3><ion-skeleton-text [animated]="true" style="width: 60%"></ion-skeleton-text></h3>
            <p><ion-skeleton-text [animated]="true" style="width: 85%"></ion-skeleton-text></p>
            <p><ion-skeleton-text [animated]="true" style="width: 40%"></ion-skeleton-text></p>
          </ion-label>
        </ion-item>
      }
    </ion-list>
  `
})
export class ListSkeletonComponent {
  @Input() rows = 4;
  @Input() thumbnail = false;
  @Input() inset = false;

  get rowList(): number[] {
    return Array.from({ length: this.rows }, (_, index) => index);
  }
}
