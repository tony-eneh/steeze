import { Component, OnInit, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  alertCircleOutline,
  arrowForwardOutline,
  bagHandleOutline,
  businessOutline,
  cameraOutline,
  cardOutline,
  checkmarkCircle,
  checkmarkCircleOutline,
  chevronForwardOutline,
  closeCircleOutline,
  cloudOfflineOutline,
  colorPaletteOutline,
  compassOutline,
  createOutline,
  cubeOutline,
  ellipseOutline,
  gridOutline,
  homeOutline,
  imageOutline,
  imagesOutline,
  locationOutline,
  logOutOutline,
  mailOutline,
  notificationsOutline,
  personOutline,
  pricetagOutline,
  receiptOutline,
  resizeOutline,
  returnDownBackOutline,
  searchOutline,
  settingsOutline,
  shieldCheckmarkOutline,
  shirtOutline,
  star,
  starHalf,
  starOutline,
  storefrontOutline,
  timeOutline,
  trashOutline,
  walletOutline
} from 'ionicons/icons';
import { DeepLinkService } from './core/services/deep-link.service';
import { AnalyticsService } from './core/services/analytics.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [IonApp, IonRouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  constructor(private readonly deepLinks: DeepLinkService) {
    // Standalone Ionic does not load icons by name; register the ones in use.
    addIcons({
      addOutline,
      alertCircleOutline,
      arrowForwardOutline,
      bagHandleOutline,
      businessOutline,
      cameraOutline,
      cardOutline,
      checkmarkCircle,
      checkmarkCircleOutline,
      chevronForwardOutline,
      closeCircleOutline,
      cloudOfflineOutline,
      colorPaletteOutline,
      compassOutline,
      createOutline,
      cubeOutline,
      ellipseOutline,
      gridOutline,
      homeOutline,
      imageOutline,
      imagesOutline,
      locationOutline,
      logOutOutline,
      mailOutline,
      notificationsOutline,
      personOutline,
      pricetagOutline,
      receiptOutline,
      resizeOutline,
      returnDownBackOutline,
      searchOutline,
      settingsOutline,
      shieldCheckmarkOutline,
      shirtOutline,
      star,
      starHalf,
      starOutline,
      storefrontOutline,
      timeOutline,
      trashOutline,
      walletOutline
    });
  }

  ngOnInit(): void {
    // Payment returns (steeze://payment) and order links (steeze://orders/ID).
    void this.deepLinks.start();
    this.analytics.start();
  }
}
