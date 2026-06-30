import { Injectable, effect, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class BranchContextService {
  readonly allBranchesValue = 'all';
  readonly selectedBranchId = signal(this.readInitialBranch());

  constructor() {
    effect(() => {
      const branchId = this.selectedBranchId();

      if (typeof window !== 'undefined') {
        window.localStorage.setItem('lemaCare.selectedBranchId', branchId);
      }
    });
  }

  setSelectedBranch(branchId: string) {
    this.selectedBranchId.set(branchId || this.allBranchesValue);
  }

  private readInitialBranch(): string {
    if (typeof window === 'undefined') {
      return this.allBranchesValue;
    }

    return window.localStorage.getItem('lemaCare.selectedBranchId') || this.allBranchesValue;
  }
}
