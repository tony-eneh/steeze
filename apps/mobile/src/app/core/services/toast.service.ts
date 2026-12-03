import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular/standalone';

@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private readonly toasts: ToastController) {}

  async show(message: string, duration = 3000): Promise<void> {
    const toast = await this.toasts.create({
      message,
      duration,
      position: 'bottom'
    });
    await toast.present();
  }
}
