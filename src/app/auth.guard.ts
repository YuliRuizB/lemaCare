import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const verifiedAuthGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.waitUntilReady();

  const user = authService.user();

  if (!user) {
    return router.createUrlTree(['/login']);
  }

  if (!user.emailVerified) {
    await authService.logout();

    return router.createUrlTree(['/login'], {
      queryParams: { verified: 'required' },
    });
  }

  return true;
};
