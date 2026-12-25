import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';

export const permissionGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const requiredPermissions = (route.data?.['permissions'] as string[] | undefined) ?? [];
  if (requiredPermissions.length === 0 || authService.hasAllPermissions(requiredPermissions)) {
    return true;
  }

  if (authService.hasPermission('players:read')) {
    return router.createUrlTree(['/backoffice/players']);
  }

  return router.createUrlTree(['/auth/login']);
};
