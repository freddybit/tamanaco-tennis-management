import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InscriptionModal } from './inscription-modal';
import { TournamentsService } from '../../services/tournaments.service';
import { splitDoublesPreview } from '../../utils/tournament-labels.util';

describe('InscriptionModal (SPEC-022)', () => {
  let fixture: ComponentFixture<InscriptionModal>;
  let component: InscriptionModal;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InscriptionModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: { registerParticipation: vi.fn().mockReturnValue(of({ warnings: [] })) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InscriptionModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tournament', {
      tourKey: 1,
      tourName: 'Copa Dobles',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'DOUBLES',
      defaultFee: 50.01,
      participations: [],
    });
    fixture.componentRef.setInput('players', [
      { profileKey: 1, firstName: 'Ana', firstLastname: 'Gil', statusName: 'Moroso' },
      { profileKey: 2, firstName: 'Luis', firstLastname: 'Paz', statusName: 'Al día' },
    ]);
    fixture.detectChanges();
  });

  it('computes exact 50/50 split preview for odd amounts and shows non-blocking Moroso alert', () => {
    expect(splitDoublesPreview(50.01)).toEqual([25.01, 25]);
    component.playerOneKey.set(1);
    component.playerTwoKey.set(2);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('25.01');
    expect(text).toContain('25.00');
    expect(text).toContain('Moroso');
    expect(component.canSubmit()).toBe(true);
  });
});
