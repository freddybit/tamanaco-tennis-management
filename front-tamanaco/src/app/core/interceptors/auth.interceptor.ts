import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../features/auth/services/auth.service';

function isApiEndpoint(url: string): boolean {
  const base = environment.apiUrl.replace(/\/+$/, '');
  return url === base || url.startsWith(`${base}/`);
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = isApiEndpoint(req.url);
  const token = authService.getToken();

  const authReq =
    isApiRequest && token
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest &&
        !req.url.endsWith('/auth/login')
      ) {
        authService.clearSession();
        // Let authGuard handle redirect with returnUrl when /auth/me fails during route hydration
        if (!req.url.endsWith('/auth/me') && !router.url.startsWith('/auth/login')) {
          void router.navigate(['/auth/login']);
        }
      }
      return throwError(() => error);
    }),
  );
};
