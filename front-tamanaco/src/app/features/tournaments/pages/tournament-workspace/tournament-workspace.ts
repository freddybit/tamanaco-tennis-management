import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import type {
  MatchNode,
  PlayerOption,
  TournamentDetail,
  TournamentGraph,
  TournamentStageNode,
  TournamentWarning,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  MODALITY_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../utils/tournament-labels.util';
import { InscriptionModal } from '../../components/inscription-modal/inscription-modal';
import { StagePipelineMap } from '../../components/stage-pipeline-map/stage-pipeline-map';
import { GroupsBoard } from '../../components/groups-board/groups-board';
import { BracketTreeSvg } from '../../components/bracket-tree-svg/bracket-tree-svg';
import { MatchResultModal } from '../../components/match-result-modal/match-result-modal';

@Component({
  selector: 'app-tournament-workspace',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    InscriptionModal,
    StagePipelineMap,
    GroupsBoard,
    BracketTreeSvg,
    MatchResultModal,
  ],
  templateUrl: './tournament-workspace.html',
  styleUrl: './tournament-workspace.css',
})
export class TournamentWorkspace implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  readonly authService = inject(AuthService);

  readonly id = input.required<string>();

  readonly tournament = signal<TournamentDetail | null>(null);
  readonly graph = signal<TournamentGraph>({ stages: [], links: [] });
  readonly players = signal<PlayerOption[]>([]);
  readonly activeTab = signal<'inscriptions' | 'pipeline' | 'groups' | 'bracket'>('inscriptions');
  readonly selectedBracketStageKey = signal<number | null>(null);
  readonly selectedGroupStageKey = signal<number | null>(null);

  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly warningsBanner = signal<TournamentWarning[]>([]);

  readonly inscriptionModalOpen = signal<boolean>(false);
  readonly activeMatch = signal<MatchNode | null>(null);

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly modalityLabels = MODALITY_LABELS;

  readonly tourKey = computed(() => Number(this.id()));

  readonly bracketStages = computed(() =>
    this.graph().stages.filter(
      (s) =>
        s.parentStageKey == null &&
        (s.format === 'SINGLE_ELIMINATION' ||
          s.format === 'DOUBLE_ELIMINATION' ||
          s.format === 'CUSTOM'),
    ),
  );

  readonly activeBracketStage = computed<TournamentStageNode | null>(() => {
    const key = this.selectedBracketStageKey();
    return (
      this.bracketStages().find((s) => s.tournamentStageKey === key) ??
      this.bracketStages()[0] ??
      null
    );
  });

  readonly canEditActiveMatch = computed(() => {
    const m = this.activeMatch();
    if (!m) return false;
    const stage = this.graph().stages.find((s) => s.tournamentStageKey === m.stageKey);
    return stage?.controlMode === 'SEMI_MANUAL' || stage?.controlMode === 'MANUAL';
  });

  ngOnInit(): void {
    this.reloadAll();
  }

  reloadAll(): void {
    const key = this.tourKey();
    if (!Number.isInteger(key) || key <= 0) {
      this.errorMessage.set('ID de torneo inválido.');
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      detail: this.tournamentsService.findOne(key),
      graph: this.tournamentsService.getGraph(key),
    }).subscribe({
      next: ({ detail, graph }) => {
        this.tournament.set(detail);
        this.graph.set(graph);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo cargar el torneo.');
      },
    });

    if (this.players().length === 0) {
      this.tournamentsService.getPlayers().subscribe({
        next: (rows: any[]) => {
          this.players.set(
            (rows ?? []).map((r) => {
              const sortedStatuses = [...(r.playerStatus ?? [])].sort((a: any, b: any) => {
                const diff =
                  new Date(b.playerStatusDate ?? 0).getTime() -
                  new Date(a.playerStatusDate ?? 0).getTime();
                return diff !== 0 ? diff : (b.playerStatusKey ?? 0) - (a.playerStatusKey ?? 0);
              });
              return {
                profileKey: r.profileKey,
                firstName: r.firstName,
                firstLastname: r.firstLastname,
                docNumber: r.identityDocument?.docNumber ?? null,
                statusName: sortedStatuses[0]?.status?.statusName ?? 'Al día',
              };
            }),
          );
        },
        error: () => {},
      });
    }
  }

  onInscribed(event: { warnings: TournamentWarning[] }): void {
    this.warningsBanner.set(event.warnings ?? []);
    this.reloadAll();
  }

  removeParticipation(parKey: number): void {
    this.tournamentsService.removeParticipation(this.tourKey(), parKey).subscribe({
      next: () => this.reloadAll(),
      error: (err) =>
        this.errorMessage.set(err?.error?.message || 'No se pudo eliminar la inscripción.'),
    });
  }

  onOpenStageTab(stage: TournamentStageNode): void {
    if (stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS') {
      this.selectedGroupStageKey.set(stage.tournamentStageKey);
      this.activeTab.set('groups');
    } else {
      this.selectedBracketStageKey.set(stage.tournamentStageKey);
      this.activeTab.set('bracket');
    }
  }
}
