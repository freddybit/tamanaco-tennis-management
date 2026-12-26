import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { BackofficeSidebar } from './backoffice-sidebar';

describe('BackofficeSidebar (SPEC-015 & SPEC-018)', () => {
  let component: BackofficeSidebar;
  let fixture: ComponentFixture<BackofficeSidebar>;
  let permissions: string[];
  let logoutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    permissions = ['backoffice:access', 'players:read', 'players:create', 'payments:read'];
    logoutSpy = vi.fn();

    const mockAuthService = {
      displayName: signal('Staff Club'),
      primaryRole: signal('Staff'),
      hasPermission: (slug: string) => permissions.includes(slug),
      logout: logoutSpy,
    };

    await TestBed.configureTestingModule({
      imports: [BackofficeSidebar],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BackofficeSidebar);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders authenticated user name and role dynamically without hardcoded values', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Staff Club');
    expect(el.textContent).toContain('Staff');
    expect(el.textContent).not.toContain('Freddy');
  });

  it('filters navigation items by user permissions including Finanzas', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Jugadores');
    expect(el.textContent).toContain('Registrar jugador');
    expect(el.textContent).toContain('Finanzas');
    expect(el.textContent).not.toContain('Torneos');
  });

  it('invokes AuthService.logout() when clicking Desconectarse', () => {
    const logoutBtn = (fixture.nativeElement as HTMLElement).querySelector(
      '.logout-btn',
    ) as HTMLButtonElement | null;
    expect(logoutBtn).toBeTruthy();
    logoutBtn?.click();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});
