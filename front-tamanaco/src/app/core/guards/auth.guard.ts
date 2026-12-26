import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateChildFn,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { map, Observable } from 'rxjs';
import { AuthService } from '../../features/auth/services/auth.service';

function checkBackofficeAccess(
  _route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
): boolean | UrlTree | Observable<boolean | UrlTree> {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isPlatformBrowser(platformId)) {
    return false;
  }

  return authService.ensureSession().pipe(
    map((authenticated) => {
      if (authenticated && authService.canAccessBackoffice()) {
        return true;
      }
      if (authenticated && authService.canAccessSelfProfile()) {
        return router.createUrlTree(['/my-profile']);
      }
      authService.clearSession();
      return router.createUrlTree(['/auth/login'], {
        queryParams: { returnUrl: state.url },
      });
    }),
  );
}

export const authGuard: CanActivateFn = checkBackofficeAccess;
export const authChildGuard: CanActivateChildFn = checkBackofficeAccess;
