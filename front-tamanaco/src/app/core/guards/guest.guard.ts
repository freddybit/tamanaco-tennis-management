import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../features/auth/services/auth.service';

export const guestGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  if (!authService.getToken()) {
    return true;
  }

  return authService.ensureSession().pipe(
    map((authenticated) => {
      if (authenticated && authService.canAccessBackoffice()) {
        return router.createUrlTree(['/backoffice/players']);
      }
      if (authenticated && authService.canAccessSelfProfile()) {
        return router.createUrlTree(['/my-profile']);
      }
      return true;
    }),
  );
};
