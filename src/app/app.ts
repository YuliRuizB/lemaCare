import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationService } from './notification.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private readonly notificationService = inject(NotificationService);

  protected readonly toast = this.notificationService.toast;

  protected dismissToast() {
    this.notificationService.dismiss();
  }
}
