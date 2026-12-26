import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ManageTournaments } from './manage-tournaments';
import { TournamentsService } from '../../services/tournaments.service';
import { AuthService } from '../../../auth/services/auth.service';

describe('ManageTournaments (SPEC-022)', () => {
  let fixture: ComponentFixture<ManageTournaments>;
  let component: ManageTournaments;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManageTournaments],
      providers: [
        provideRouter([]),
        {
          provide: TournamentsService,
          useValue: {
            findAll: vi.fn().mockReturnValue(
              of([
                {
                  tourKey: 1,
                  tourName: 'Open Tamanaco',
                  tourDescription: 'Torneo principal',
                  startDate: '2026-12-20T00:00:00Z',
                  endDate: null,
                  status: 'OPEN',
                  modality: 'SINGLES',
                  defaultFee: 40,
                  participantsCount: 8,
                  stagesCount: 2,
                },
              ]),
            ),
            getCategories: vi.fn().mockReturnValue(of([{ catKey: 1, categoryName: '1ra' }])),
            create: vi.fn().mockReturnValue(of({})),
            update: vi.fn().mockReturnValue(of({})),
          },
        },
        {
          provide: AuthService,
          useValue: { hasPermission: () => true },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageTournaments);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders tournament cards and opens create modal in-place', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Open Tamanaco');
    component.openCreateModal();
    fixture.detectChanges();
    expect(component.modalOpen()).toBe(true);
    expect(el.textContent).toContain('Nuevo Torneo');
  });
});
