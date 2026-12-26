import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  MatchNode,
  StageStandings,
  TiebreakerCriterion,
  TournamentGraph,
  TournamentStageNode,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  formatSetSummary,
  MATCH_STATUS_LABELS,
  TIEBREAKER_LABELS,
} from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-groups-board',
  imports: [FormsModule, FinanceModal],
  templateUrl: './groups-board.html',
  styleUrl: './groups-board.css',
})
export class GroupsBoard {
  private readonly tournamentsService = inject(TournamentsService);

  readonly tourKey = input.required<number>();
  readonly graph = input.required<TournamentGraph>();
  readonly initialStageKey = input<number | null>(null);
  readonly changed = output<void>();
  readonly matchSelected = output<MatchNode>();

  readonly selectedStageKey = signal<number | null>(null);
  readonly standings = signal<StageStandings | null>(null);
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly configModalOpen = signal<boolean>(false);
  readonly promoteTargetKey = signal<number | null>(null);
  readonly swapPick = signal<{ stageKey: number; parKey: number; label: string } | null>(null);

  readonly pointsWin = signal(3);
  readonly pointsLoss = signal(1);
  readonly pointsWoWin = signal(3);
  readonly pointsWoLoss = signal(0);
  readonly advanceCount = signal(2);
  readonly bestRunnersUpCount = signal(0);
  readonly tiebreakers = signal<TiebreakerCriterion[]>([
    'POINTS',
    'HEAD_TO_HEAD',
    'SETS_DIFF',
    'GAMES_DIFF',
    'RANKING',
    'MANUAL',
  ]);

  readonly tiebreakerLabels = TIEBREAKER_LABELS;
  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly groupStages = computed(() =>
    this.graph().stages.filter(
      (s) => s.parentStageKey == null && (s.format === 'ROUND_ROBIN' || s.format === 'SWISS'),
    ),
  );

  readonly knockoutTargets = computed(() =>
    this.graph().stages.filter(
      (s) => s.parentStageKey == null && s.tournamentStageKey !== this.selectedStageKey(),
    ),
  );

  readonly currentStage = computed<TournamentStageNode | null>(() => {
    const key = this.selectedStageKey();
    return this.groupStages().find((s) => s.tournamentStageKey === key) ?? this.groupStages()[0] ?? null;
  });

  private lastAppliedInitialStageKey: number | null = null;

  constructor() {
    effect(() => {
      const stages = this.groupStages();
      const preferred = this.initialStageKey();
      const current = untracked(() => this.selectedStageKey());

      if (
        preferred != null &&
        preferred !== this.lastAppliedInitialStageKey &&
        stages.some((s) => s.tournamentStageKey === preferred)
      ) {
        this.lastAppliedInitialStageKey = preferred;
        this.selectedStageKey.set(preferred);
      } else if ((!current || !stages.some((s) => s.tournamentStageKey === current)) && stages.length > 0) {
        this.selectedStageKey.set(stages[0].tournamentStageKey);
      }
    });

    effect(() => {
      const stage = this.currentStage();
      if (stage) {
        this.loadStandings(stage.tournamentStageKey);
      } else {
        this.standings.set(null);
      }
    });
  }

  loadStandings(stageKey: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.getStandings(this.tourKey(), stageKey).subscribe({
      next: (data) => {
        this.standings.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudieron calcular las posiciones.');
      },
    });
  }

  matchesForGroup(groupStageKey: number): MatchNode[] {
    const node = this.graph().stages.find((s) => s.tournamentStageKey === groupStageKey);
    return node?.matches ?? [];
  }

  openConfig(): void {
    const stage = this.currentStage();
    if (!stage) return;
    const cfg = stage.stageConfig ?? {};
    this.pointsWin.set(cfg.pointsWin ?? 3);
    this.pointsLoss.set(cfg.pointsLoss ?? 1);
    this.pointsWoWin.set(cfg.pointsWalkoverWin ?? 3);
    this.pointsWoLoss.set(cfg.pointsWalkoverLoss ?? 0);
    this.advanceCount.set(cfg.advanceCount ?? 2);
    this.bestRunnersUpCount.set(cfg.bestRunnersUpCount ?? 0);
    this.tiebreakers.set(
      cfg.tiebreakers?.length
        ? [...cfg.tiebreakers]
        : ['POINTS', 'HEAD_TO_HEAD', 'SETS_DIFF', 'GAMES_DIFF', 'RANKING', 'MANUAL'],
    );
    this.configModalOpen.set(true);
  }

  moveTiebreaker(index: number, delta: -1 | 1): void {
    const list = [...this.tiebreakers()];
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
    this.tiebreakers.set(list);
  }

  saveConfig(): void {
    const stage = this.currentStage();
    if (!stage) return;
    this.tournamentsService
      .updateStage(this.tourKey(), stage.tournamentStageKey, {
        stageConfig: {
          ...stage.stageConfig,
          pointsWin: this.pointsWin(),
          pointsLoss: this.pointsLoss(),
          pointsWalkoverWin: this.pointsWoWin(),
          pointsWalkoverLoss: this.pointsWoLoss(),
          advanceCount: this.advanceCount(),
          bestRunnersUpCount: this.bestRunnersUpCount(),
          tiebreakers: this.tiebreakers(),
        },
      })
      .subscribe({
        next: () => {
          this.configModalOpen.set(false);
          this.loadStandings(stage.tournamentStageKey);
          this.changed.emit();
        },
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al guardar reglas.'),
      });
  }

  onSwapClick(groupStageKey: number, parKey: number, label: string): void {
    const first = this.swapPick();
    if (!first) {
      this.swapPick.set({ stageKey: groupStageKey, parKey, label });
      return;
    }
    if (first.stageKey === groupStageKey && first.parKey === parKey) {
      this.swapPick.set(null);
      return;
    }
    const stage = this.currentStage();
    if (!stage) return;

    this.tournamentsService
      .swapParticipants(this.tourKey(), stage.tournamentStageKey, {
        sourceStageKey: first.stageKey,
        sourceParticipationKey: first.parKey,
        targetStageKey: groupStageKey,
        targetParticipationKey: parKey,
      })
      .subscribe({
        next: () => {
          this.swapPick.set(null);
          this.changed.emit();
          this.loadStandings(stage.tournamentStageKey);
        },
        error: (err) => {
          this.swapPick.set(null);
          this.errorMessage.set(err?.error?.message || 'No se pudo realizar el intercambio.');
        },
      });
  }

  promote(): void {
    const stage = this.currentStage();
    const target = this.promoteTargetKey();
    if (!stage || !target) return;
    this.tournamentsService
      .promoteStage(this.tourKey(), stage.tournamentStageKey, target, true)
      .subscribe({
        next: () => this.changed.emit(),
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al promover clasificados.'),
      });
  }

  nextSwissRound(): void {
    const stage = this.currentStage();
    if (!stage) return;
    this.tournamentsService.swissNextRound(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo generar la ronda Suiza.'),
    });
  }
}
