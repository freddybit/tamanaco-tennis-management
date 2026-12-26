import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  PlayerOption,
  TournamentDetail,
  TournamentWarning,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { splitDoublesPreview } from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-inscription-modal',
  imports: [CurrencyPipe, ReactiveFormsModule, FinanceModal],
  templateUrl: './inscription-modal.html',
  styleUrl: './inscription-modal.css',
})
export class InscriptionModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input<boolean>(false);
  readonly tournament = input.required<TournamentDetail>();
  readonly players = input<PlayerOption[]>([]);
  readonly closed = output<void>();
  readonly inscribed = output<{ warnings: TournamentWarning[] }>();

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = new FormGroup({
    search: new FormControl<string>('', { nonNullable: true }),
    playerOneKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    playerTwoKey: new FormControl<number | null>(null),
    amount: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly isDoubles = computed(() => this.tournament().modality === 'DOUBLES');

  readonly amountInvalid = computed(() => {
    const raw = (this.formValue().amount ?? '').toString().trim();
    if (raw === '') return false;
    const num = Number(raw);
    return !Number.isFinite(num) || num < 0 || !/^\d+(\.\d{1,2})?$/.test(raw);
  });

  readonly effectiveAmount = computed(() => {
    const raw = (this.formValue().amount ?? '').toString().trim();
    if (raw === '') return Number(this.tournament().defaultFee ?? 0);
    const num = Number(raw);
    return Number.isFinite(num) ? num : Number(this.tournament().defaultFee ?? 0);
  });

  readonly splitPreview = computed(() => splitDoublesPreview(Math.max(0, this.effectiveAmount())));

  readonly filteredPlayers = computed(() => {
    const q = (this.formValue().search ?? '').trim().toLowerCase();
    const list = this.players();
    if (!q) return list;
    return list.filter(
      (p) =>
        `${p.firstName} ${p.firstLastname}`.toLowerCase().includes(q) ||
        (p.docNumber ?? '').toLowerCase().includes(q),
    );
  });

  readonly delinquentAlerts = computed(() => {
    const v = this.formValue();
    const selected = [v.playerOneKey, this.isDoubles() ? v.playerTwoKey : null]
      .map((k) => (k != null ? Number(k) : null))
      .filter((k): k is number => k != null && k > 0);
    return this.players()
      .filter((p) => selected.includes(p.profileKey) && p.statusName === 'Moroso')
      .map((p) => `${p.firstName} ${p.firstLastname}`);
  });

  readonly canSubmit = computed(() => {
    if (this.isSubmitting() || this.amountInvalid()) return false;
    const v = this.formValue();
    const p1 = v.playerOneKey != null ? Number(v.playerOneKey) : null;
    if (!p1 || p1 <= 0) return false;
    if (this.isDoubles()) {
      const p2 = v.playerTwoKey != null ? Number(v.playerTwoKey) : null;
      return Boolean(p2 && p2 > 0 && p2 !== p1);
    }
    return true;
  });

  // Backwards-compatible signal accessors used by unit tests
  get playerOneKey() {
    return {
      set: (val: number | null) => this.form.controls.playerOneKey.setValue(val),
    };
  }
  get playerTwoKey() {
    return {
      set: (val: number | null) => this.form.controls.playerTwoKey.setValue(val),
    };
  }

  constructor() {
    effect(() => {
      if (this.open()) {
        const fee = Number(this.tournament().defaultFee ?? 0);
        this.form.controls.amount.setValue(fee.toFixed(2), { emitEvent: true });
        this.errorMessage.set(null);
      }
    });
  }

  onClose(): void {
    this.errorMessage.set(null);
    this.closed.emit();
  }

  onSubmit(): void {
    if (!this.canSubmit()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const v = this.form.getRawValue();
    const p1 = Number(v.playerOneKey);
    const amountVal = this.effectiveAmount();

    const payload = this.isDoubles()
      ? {
          playerOneKey: p1,
          playerTwoKey: Number(v.playerTwoKey),
          tournamentAmount: amountVal,
        }
      : {
          playerKey: p1,
          tournamentAmount: amountVal,
        };

    this.tournamentsService.registerParticipation(this.tournament().tourKey, payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.form.reset({
          search: '',
          playerOneKey: null,
          playerTwoKey: null,
          amount: Number(this.tournament().defaultFee ?? 0).toFixed(2),
        });
        this.inscribed.emit({ warnings: res.warnings ?? [] });
        this.closed.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo completar la inscripción.');
      },
    });
  }
}
