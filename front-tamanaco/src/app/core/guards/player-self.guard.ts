import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../features/auth/services/auth.service';

export const playerSelfGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isPlatformBrowser(platformId)) {
    return false;
  }

  return authService.ensureSession().pipe(
    map((authenticated) => {
      if (authenticated && authService.canAccessSelfProfile()) {
        return true;
      }
      if (authenticated && authService.canAccessBackoffice()) {
        return router.createUrlTree(['/backoffice/players']);
      }
      authService.clearSession();
      return router.createUrlTree(['/auth/login']);
    }),
  );
};
