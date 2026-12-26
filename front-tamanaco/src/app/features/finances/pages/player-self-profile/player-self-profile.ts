import { Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { TournamentsService } from '../../../tournaments/services/tournaments.service';
import { BracketTreeSvg } from '../../../tournaments/components/bracket-tree-svg/bracket-tree-svg';
import {
  chargeProgressPercent,
  chargeStatusLabel,
  getInitials,
} from '../../utils/finance-labels.util';
import type { PlayerSelfAccount } from '../../../../shared/models/finance.model';
import type {
  PlayerTournamentView,
  TournamentStageNode,
} from '../../../tournaments/models/tournament.model';

@Component({
  selector: 'app-player-self-profile',
  imports: [CurrencyPipe, DatePipe, BracketTreeSvg],
  templateUrl: './player-self-profile.html',
  styleUrl: './player-self-profile.css',
})
export class PlayerSelfProfile implements OnInit {
  private readonly financesService = inject(FinancesService);
  private readonly tournamentsService = inject(TournamentsService);
  readonly authService = inject(AuthService);

  readonly accountData = signal<PlayerSelfAccount | null>(null);
  readonly activeTab = signal<'pending' | 'completed' | 'tournaments'>('pending');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly myTournaments = signal<PlayerTournamentView[]>([]);
  readonly tournamentsLoaded = signal<boolean>(false);
  readonly tournamentsLoading = signal<boolean>(false);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly getInitials = getInitials;
  readonly chargeProgressPercent = chargeProgressPercent;

  ngOnInit(): void {
    this.loadMyAccount();
  }

  loadMyAccount(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getMyAccount().subscribe({
      next: (data) => {
        this.accountData.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar tu información financiera.',
        );
      },
    });
  }

  openTournamentsTab(): void {
    this.activeTab.set('tournaments');
    if (this.tournamentsLoaded()) return;
    this.tournamentsLoading.set(true);
    this.tournamentsService.getMyTournaments().subscribe({
      next: (list) => {
        this.myTournaments.set(list ?? []);
        this.tournamentsLoaded.set(true);
        this.tournamentsLoading.set(false);
      },
      error: (err) => {
        this.tournamentsLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar tus torneos.',
        );
      },
    });
  }

  bracketStagesFor(tour: PlayerTournamentView): TournamentStageNode[] {
    return (tour.stages ?? []).filter(
      (s) =>
        s.parentStageKey == null &&
        (s.format === 'SINGLE_ELIMINATION' ||
          s.format === 'DOUBLE_ELIMINATION' ||
          s.format === 'CUSTOM'),
    );
  }

  onLogout(): void {
    this.authService.logout();
  }
}
