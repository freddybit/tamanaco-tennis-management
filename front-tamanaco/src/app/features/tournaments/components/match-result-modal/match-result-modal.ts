import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  MatchNode,
  MatchSetScore,
  ParticipationDetail,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';

@Component({
  selector: 'app-match-result-modal',
  imports: [FormsModule, FinanceModal],
  templateUrl: './match-result-modal.html',
  styleUrl: './match-result-modal.css',
})
export class MatchResultModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input<boolean>(false);
  readonly tourKey = input.required<number>();
  readonly match = input<MatchNode | null>(null);
  readonly participations = input<ParticipationDetail[]>([]);
  readonly allowManualSlots = input<boolean>(false);
  readonly closed = output<void>();
  readonly saved = output<void>();

  readonly resultStatus = signal<'COMPLETED' | 'WALKOVER' | 'RETIRED'>('COMPLETED');
  readonly winnerSlot = signal<1 | 2>(1);
  readonly sets = signal<MatchSetScore[]>([]);
  readonly slot1ParKey = signal<number | null>(null);
  readonly slot2ParKey = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      const m = this.match();
      if (!m) return;
      this.errorMessage.set(null);
      this.resultStatus.set(
        m.isWalkover ? 'WALKOVER' : m.isRetired ? 'RETIRED' : 'COMPLETED',
      );
      this.sets.set(
        m.sets.length > 0
          ? m.sets.map((s) => ({
              setNumber: s.setNumber,
              gamesPlayerOne: s.gamesPlayerOne,
              gamesPlayerTwo: s.gamesPlayerTwo,
              tieBreak: Boolean(s.tieBreak),
              tiePlayerOne: s.tiePlayerOne ?? null,
              tiePlayerTwo: s.tiePlayerTwo ?? null,
              superTieBreak: Boolean(s.superTieBreak),
            }))
          : [
              { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
              { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
            ],
      );
      this.slot1ParKey.set(m.slots[0]?.participationKey ?? null);
      this.slot2ParKey.set(m.slots[1]?.participationKey ?? null);
      this.winnerSlot.set(
        m.winnerParticipationKey != null && m.slots[1]?.participationKey === m.winnerParticipationKey
          ? 2
          : 1,
      );
    });
  }

  addSet(): void {
    const nextNum = this.sets().length + 1;
    this.sets.update((list) => [
      ...list,
      { setNumber: nextNum, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false },
    ]);
  }

  removeSet(idx: number): void {
    this.sets.update((list) =>
      list.filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })),
    );
  }

  saveSlots(): void {
    const m = this.match();
    if (!m) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .updateManualMatch(this.tourKey(), m.stageKey, m.matchKey, {
        slot1ParticipationKey: this.slot1ParKey(),
        slot2ParticipationKey: this.slot2ParKey(),
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.saved.emit();
          this.closed.emit();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudieron actualizar los cruces.');
        },
      });
  }

  saveResult(): void {
    const m = this.match();
    if (!m) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const status = this.resultStatus();
    const sanitizedSets: MatchSetScore[] =
      status === 'WALKOVER'
        ? []
        : this.sets().map((s) => ({
            setNumber: s.setNumber,
            gamesPlayerOne: Number(s.gamesPlayerOne),
            gamesPlayerTwo: Number(s.gamesPlayerTwo),
            tieBreak: Boolean(s.tieBreak),
            tiePlayerOne: s.tieBreak || s.superTieBreak ? Number(s.tiePlayerOne ?? 0) : null,
            tiePlayerTwo: s.tieBreak || s.superTieBreak ? Number(s.tiePlayerTwo ?? 0) : null,
            superTieBreak: Boolean(s.superTieBreak),
          }));
    const payload = {
      status,
      winnerSlot: status === 'COMPLETED' ? undefined : this.winnerSlot(),
      sets: sanitizedSets,
    };

    this.tournamentsService.recordMatchResult(this.tourKey(), m.matchKey, payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.saved.emit();
        this.closed.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo guardar el resultado.');
      },
    });
  }
}
