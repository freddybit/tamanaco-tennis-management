import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  GroupStandings,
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
  imports: [FormsModule, ReactiveFormsModule, FinanceModal],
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
  readonly tiebreakModalGroup = signal<GroupStandings | null>(null);
  readonly manualRanks = signal<Record<number, number>>({});
  readonly promoteTargetKey = signal<number | null>(null);
  readonly swapPick = signal<{ stageKey: number; parKey: number; label: string } | null>(null);

  readonly cfgForm = new FormGroup({
    pointsWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsLoss: new FormControl<number>(1, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWoWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWoLoss: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    advanceCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    bestRunnersUpCount: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
  });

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
      if (stage) this.loadStandings(stage.tournamentStageKey);
      else this.standings.set(null);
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
    return this.graph().stages.find((s) => s.tournamentStageKey === groupStageKey)?.matches ?? [];
  }

  matrixMatch(groupStageKey: number, rowParKey: number, colParKey: number): MatchNode | null {
    if (rowParKey === colParKey) return null;
    return (
      this.matchesForGroup(groupStageKey).find((m) => {
        const keys = m.slots.map((s) => s.participationKey);
        return keys.includes(rowParKey) && keys.includes(colParKey);
      }) ?? null
    );
  }

  matrixLabel(m: MatchNode | null, rowParKey: number): string {
    if (!m) return '—';
    if (m.sets.length > 0) {
      const isSlot1 = m.slots[0]?.participationKey === rowParKey;
      return m.sets
        .map((s) => (isSlot1 ? `${s.gamesPlayerOne}-${s.gamesPlayerTwo}` : `${s.gamesPlayerTwo}-${s.gamesPlayerOne}`))
        .join(' ');
    }
    return m.status === 'WALKOVER' ? 'WO' : m.status === 'RETIRED' ? 'RET' : 'vs';
  }

  openConfig(): void {
    const stage = this.currentStage();
    if (!stage) return;
    const cfg = stage.stageConfig ?? {};
    this.cfgForm.reset({
      pointsWin: cfg.pointsWin ?? 3,
      pointsLoss: cfg.pointsLoss ?? 1,
      pointsWoWin: cfg.pointsWalkoverWin ?? 3,
      pointsWoLoss: cfg.pointsWalkoverLoss ?? 0,
      advanceCount: cfg.advanceCount ?? 2,
      bestRunnersUpCount: cfg.bestRunnersUpCount ?? 0,
    });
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
    if (!stage || this.cfgForm.invalid) return;
    const v = this.cfgForm.getRawValue();
    this.tournamentsService
      .updateStage(this.tourKey(), stage.tournamentStageKey, {
        stageConfig: {
          ...stage.stageConfig,
          pointsWin: v.pointsWin,
          pointsLoss: v.pointsLoss,
          pointsWalkoverWin: v.pointsWoWin,
          pointsWalkoverLoss: v.pointsWoLoss,
          advanceCount: v.advanceCount,
          bestRunnersUpCount: v.bestRunnersUpCount,
          tiebreakers: this.tiebreakers(),
        },
      })
      .subscribe({
        next: () => {
          this.configModalOpen.set(false);
          this.changed.emit();
        },
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al guardar reglas.'),
      });
  }

  openManualTiebreak(g: GroupStandings): void {
    const map: Record<number, number> = {};
    g.rows.forEach((r) => {
      map[r.participationKey] = r.manualTiebreakRank ?? r.position;
    });
    this.manualRanks.set(map);
    this.tiebreakModalGroup.set(g);
  }

  setRank(parKey: number, val: number): void {
    this.manualRanks.update((m) => ({ ...m, [parKey]: Math.max(1, Number(val) || 1) }));
  }

  saveManualTiebreak(): void {
    const stage = this.currentStage();
    const g = this.tiebreakModalGroup();
    if (!stage || !g) return;
    const rankings = g.rows.map((r) => ({
      participationKey: r.participationKey,
      rank: this.manualRanks()[r.participationKey] ?? r.position,
    }));
    this.tournamentsService
      .setManualTiebreak(this.tourKey(), stage.tournamentStageKey, rankings)
      .subscribe({
        next: (updated) => {
          this.standings.set(updated);
          this.tiebreakModalGroup.set(null);
        },
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al guardar desempate manual.'),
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
