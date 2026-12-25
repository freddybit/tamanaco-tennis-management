import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { Login } from './login';

describe('Login (SPEC-015)', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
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
});
