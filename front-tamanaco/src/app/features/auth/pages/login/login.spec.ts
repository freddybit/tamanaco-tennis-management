import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { Login } from './login';

describe('Login (SPEC-015 & SPEC-018)', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    window.localStorage.clear();
  });

  it('should create with invalid empty form', () => {
    expect(component).toBeTruthy();
    expect(component.loginForm.invalid).toBe(true);
  });

  it('should show validation error when submitting empty form', () => {
    component.onLogin();
    expect(component.errorMessage()).toBe(
      'Ingresa tu correo electrónico o cédula y tu contraseña.',
    );
  });

  it('should navigate to /backoffice/players on successful STAFF/ADMIN login', () => {
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    component.loginForm.setValue({
      identifier: 'staff@tamanaco.com',
      password: 'Password123!',
    });

    component.onLogin();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush({
      accessToken: 'jwt-staff',
      expiresIn: '8h',
      user: {
        profileKey: 2,
        email: 'staff@tamanaco.com',
        playerKey: null,
        displayName: 'staff',
        roles: ['STAFF'],
        permissions: ['backoffice:access', 'players:read'],
        player: null,
      },
    });

    expect(navSpy).toHaveBeenCalledWith('/backoffice/players');
    expect(component.errorMessage()).toBeNull();
  });

  it('should redirect PLAYER with self-profile permissions to /my-profile', () => {
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    component.loginForm.setValue({
      identifier: '28123456',
      password: 'Password123!',
    });

    component.onLogin();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush({
      accessToken: 'jwt-player',
      expiresIn: '8h',
      user: {
        profileKey: 3,
        email: 'player@tamanaco.com',
        playerKey: 10,
        displayName: 'Juan Perez',
        roles: ['PLAYER'],
        permissions: ['players:read_self', 'payments:read_self'],
        player: { profileKey: 10, firstName: 'Juan', firstLastname: 'Perez' },
      },
    });

    expect(navSpy).toHaveBeenCalledWith('/my-profile');
    expect(component.errorMessage()).toBeNull();
  });

  it('should block accounts without backoffice or self-profile permissions', () => {
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    component.loginForm.setValue({
      identifier: 'sinrol@tamanaco.com',
      password: 'Password123!',
    });

    component.onLogin();

    httpMock.expectOne(`${environment.apiUrl}/auth/login`).flush({
      accessToken: 'jwt-none',
      expiresIn: '8h',
      user: {
        profileKey: 4,
        email: 'sinrol@tamanaco.com',
        playerKey: null,
        displayName: 'Sin Rol',
        roles: [],
        permissions: [],
        player: null,
      },
    });

    expect(navSpy).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe(
      'Tu cuenta no tiene permisos para acceder al panel administrativo.',
    );
  });

  it('should display invalid credentials banner on HTTP 401', () => {
    component.loginForm.setValue({
      identifier: 'admin@tamanaco.com',
      password: 'WrongPassword',
    });

    component.onLogin();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush(
      { message: 'Credenciales inválidas' },
      new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' }),
    );

    expect(component.errorMessage()).toBe('Credenciales inválidas. Verifica tus datos.');
  });
});
