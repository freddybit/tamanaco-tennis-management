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
      { setNumber: nextNum, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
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
    if (this.slot1ParKey() != null && this.slot1ParKey() === this.slot2ParKey()) {
      this.errorMessage.set('Los slots 1 y 2 no pueden tener el mismo participante.');
      return;
    }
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
    const status = this.resultStatus();

    if (status === 'COMPLETED' && this.sets().length === 0) {
      this.errorMessage.set('Agrega al menos un set para finalizar el partido.');
      return;
    }

    const sanitizedSets: MatchSetScore[] = [];
    if (status !== 'WALKOVER') {
      let w1 = 0;
      let w2 = 0;
      for (const s of this.sets()) {
        const g1 = Number(s.gamesPlayerOne);
        const g2 = Number(s.gamesPlayerTwo);
        if (!Number.isInteger(g1) || !Number.isInteger(g2) || g1 < 0 || g2 < 0) {
          this.errorMessage.set(`Los games del set ${s.setNumber} deben ser enteros >= 0.`);
          return;
        }
        const hasTb = Boolean(s.tieBreak || s.superTieBreak);
        if (hasTb && (s.tiePlayerOne == null || s.tiePlayerTwo == null || s.tiePlayerOne < 0 || s.tiePlayerTwo < 0)) {
          this.errorMessage.set(`Indica ambos puntajes de tie-break (>= 0) en el set ${s.setNumber}.`);
          return;
        }
        if (g1 > g2) w1 += 1;
        else if (g2 > g1) w2 += 1;
        else if (hasTb && Number(s.tiePlayerOne) !== Number(s.tiePlayerTwo)) {
          if (Number(s.tiePlayerOne) > Number(s.tiePlayerTwo)) w1 += 1;
          else w2 += 1;
        } else if (status === 'COMPLETED') {
          this.errorMessage.set(`El set ${s.setNumber} no puede terminar empatado sin tie-break válido.`);
          return;
        }

        sanitizedSets.push({
          setNumber: s.setNumber,
          gamesPlayerOne: g1,
          gamesPlayerTwo: g2,
          tieBreak: Boolean(s.tieBreak),
          tiePlayerOne: hasTb ? Number(s.tiePlayerOne) : null,
          tiePlayerTwo: hasTb ? Number(s.tiePlayerTwo) : null,
          superTieBreak: Boolean(s.superTieBreak),
        });
      }
      if (status === 'COMPLETED' && w1 === w2) {
        this.errorMessage.set('El partido no puede terminar empatado en sets ganados.');
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.tournamentsService
      .recordMatchResult(this.tourKey(), m.matchKey, {
        status,
        winnerSlot: status === 'COMPLETED' ? undefined : this.winnerSlot(),
        sets: sanitizedSets,
      })
      .subscribe({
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
