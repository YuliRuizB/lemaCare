import { Injectable, OnDestroy, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ClockService implements OnDestroy {
  readonly now = signal(new Date());
  private readonly intervalId = setInterval(() => this.now.set(new Date()), 60_000);

  currentShift(): 'Matutino' | 'Vespertino' | 'Nocturno' {
    const hour = this.now().getHours();

    if (hour >= 7 && hour < 15) {
      return 'Matutino';
    }

    if (hour >= 15 && hour < 22) {
      return 'Vespertino';
    }

    return 'Nocturno';
  }

  ngOnDestroy() {
    clearInterval(this.intervalId);
  }
}
