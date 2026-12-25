import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AUTH_TOKEN_KEY } from '../../features/auth/services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor (SPEC-015)', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    window.localStorage.clear();
  });

  it('attaches Authorization Bearer header to API requests when token exists', () => {
    window.localStorage.setItem(AUTH_TOKEN_KEY, 'abc.jwt.token');

    http.get(`${environment.apiUrl}/players`).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/players`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc.jwt.token');
    req.flush([]);
  });

  it('clears session and redirects to /auth/login on 401 from protected endpoint', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    window.localStorage.setItem(AUTH_TOKEN_KEY, 'expired.token');

    http.get(`${environment.apiUrl}/players`).subscribe({
      error: () => {
        // expected
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/players`);
    req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(window.localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(navSpy).toHaveBeenCalledWith(['/auth/login']);
  });

  it('does NOT redirect when /auth/login returns 401', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.post(`${environment.apiUrl}/auth/login`, {}).subscribe({
      error: () => {
        // expected
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush({ message: 'Credenciales inválidas' }, { status: 401, statusText: 'Unauthorized' });

    expect(navSpy).not.toHaveBeenCalled();
  });
});
