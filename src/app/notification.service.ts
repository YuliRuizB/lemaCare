import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastNotification {
  tone: ToastTone;
  text: string;
  title?: string;
}

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  readonly toast = signal<ToastNotification | null>(null);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  success(text: string, title = 'Listo') {
    this.show({ tone: 'success', title, text });
  }

  error(text: string, title = 'Revisa la información') {
    this.show({ tone: 'error', title, text });
  }

  info(text: string, title = 'Aviso') {
    this.show({ tone: 'info', title, text });
  }

  warning(text: string, title = 'Atención') {
    this.show({ tone: 'warning', title, text });
  }

  dismiss() {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    this.toast.set(null);
  }

  private show(toast: ToastNotification) {
    this.dismiss();
    this.toast.set(toast);
    this.toastTimer = setTimeout(() => this.toast.set(null), 4500);
  }
}
