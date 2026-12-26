import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BracketTreeSvg } from './bracket-tree-svg';

describe('BracketTreeSvg (SPEC-022)', () => {
  let fixture: ComponentFixture<BracketTreeSvg>;
  let component: BracketTreeSvg;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BracketTreeSvg],
    }).compileComponents();

    fixture = TestBed.createComponent(BracketTreeSvg);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('matches', [
      {
        matchKey: 1,
        stageKey: 1,
        roundNumber: 1,
        matchOrder: 1,
        isBye: true,
        isWalkover: false,
        isRetired: false,
        status: 'BYE',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: 10,
        slots: [
          { slotNumber: 1, participationKey: 10, label: 'Carlos M.', seedNumber: 1, entryType: 'RANKING_BYE' },
          { slotNumber: 2, participationKey: null, label: 'BYE', seedNumber: null, entryType: null },
        ],
        sets: [],
      },
    ]);
    fixture.detectChanges();
  });

  it('renders seed, BYE label, and ignores clicks when readOnly is true', () => {
    const emitSpy = vi.spyOn(component.matchSelected, 'emit');
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('[1]');
    expect(text).toContain('BYE');

    const card = (fixture.nativeElement as HTMLElement).querySelector('.match-card') as HTMLElement;
    card.click();
    expect(emitSpy).not.toHaveBeenCalled();
  });
});
