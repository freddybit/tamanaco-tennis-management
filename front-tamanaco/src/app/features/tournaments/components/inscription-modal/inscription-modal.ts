import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  imports: [CurrencyPipe, FormsModule, FinanceModal],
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

  readonly search = signal<string>('');
  readonly playerOneKey = signal<number | null>(null);
  readonly playerTwoKey = signal<number | null>(null);
  readonly amount = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly isDoubles = computed(() => this.tournament().modality === 'DOUBLES');

  readonly effectiveAmount = computed(() => {
    const custom = this.amount();
    return custom != null && custom >= 0 ? custom : Number(this.tournament().defaultFee ?? 0);
  });

  readonly splitPreview = computed(() => splitDoublesPreview(this.effectiveAmount()));

  readonly filteredPlayers = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.players();
    if (!q) return list;
    return list.filter(
      (p) =>
        `${p.firstName} ${p.firstLastname}`.toLowerCase().includes(q) ||
        (p.docNumber ?? '').toLowerCase().includes(q),
    );
  });

  readonly delinquentAlerts = computed(() => {
    const selected = [this.playerOneKey(), this.isDoubles() ? this.playerTwoKey() : null].filter(
      (k): k is number => k != null && k > 0,
    );
    return this.players()
      .filter((p) => selected.includes(p.profileKey) && p.statusName === 'Moroso')
      .map((p) => `${p.firstName} ${p.firstLastname}`);
  });

  readonly canSubmit = computed(() => {
    if (this.isSubmitting()) return false;
    const p1 = this.playerOneKey();
    if (!p1 || p1 <= 0) return false;
    if (this.isDoubles()) {
      const p2 = this.playerTwoKey();
      return Boolean(p2 && p2 > 0 && p2 !== p1);
    }
    return true;
  });

  onClose(): void {
    this.errorMessage.set(null);
    this.closed.emit();
  }

  onSubmit(): void {
    if (!this.canSubmit()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const payload = this.isDoubles()
      ? {
          playerOneKey: this.playerOneKey()!,
          playerTwoKey: this.playerTwoKey()!,
          tournamentAmount: this.effectiveAmount(),
        }
      : {
          playerKey: this.playerOneKey()!,
          tournamentAmount: this.effectiveAmount(),
        };

    this.tournamentsService.registerParticipation(this.tournament().tourKey, payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.playerOneKey.set(null);
        this.playerTwoKey.set(null);
        this.amount.set(null);
        this.search.set('');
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
