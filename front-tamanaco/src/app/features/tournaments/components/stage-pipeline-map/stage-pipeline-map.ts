import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  ParticipationDetail,
  StageControlMode,
  StageFormat,
  StageLinkType,
  TournamentGraph,
  TournamentStageNode,
  TournamentTemplateType,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  CONTROL_MODE_LABELS,
  STAGE_FORMAT_LABELS,
  STAGE_STATUS_LABELS,
  TEMPLATE_OPTIONS,
} from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-stage-pipeline-map',
  imports: [FormsModule, FinanceModal],
  templateUrl: './stage-pipeline-map.html',
  styleUrl: './stage-pipeline-map.css',
})
export class StagePipelineMap {
  private readonly tournamentsService = inject(TournamentsService);

  readonly tourKey = input.required<number>();
  readonly graph = input.required<TournamentGraph>();
  readonly participations = input<ParticipationDetail[]>([]);
  readonly changed = output<void>();
  readonly openStageTab = output<TournamentStageNode>();

  readonly templates = TEMPLATE_OPTIONS;
  readonly formatLabels = STAGE_FORMAT_LABELS;
  readonly modeLabels = CONTROL_MODE_LABELS;
  readonly statusLabels = STAGE_STATUS_LABELS;

  readonly templateModalOpen = signal(false);
  readonly stageModalOpen = signal(false);
  readonly linkModalOpen = signal(false);
  readonly directEntryStage = signal<TournamentStageNode | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly busy = signal(false);

  readonly selectedTemplate = signal<TournamentTemplateType>('GROUPS_TO_KNOCKOUT');
  readonly templateMode = signal<StageControlMode>('AUTO');
  readonly groupCount = signal<number>(2);
  readonly advanceCount = signal<number>(2);
  readonly bestRunnersUpCount = signal<number>(0);
  readonly hasThirdPlaceMatch = signal<boolean>(true);

  readonly newStageName = signal<string>('');
  readonly newStageFormat = signal<StageFormat>('SINGLE_ELIMINATION');
  readonly newStageMode = signal<StageControlMode>('SEMI_MANUAL');

  readonly linkSourceKey = signal<number | null>(null);
  readonly linkTargetKey = signal<number | null>(null);
  readonly linkType = signal<StageLinkType>('QUALIFIERS');

  readonly directParKey = signal<number | null>(null);
  readonly directSeed = signal<number | null>(null);
  readonly directEntryType = signal<'RANKING_BYE' | 'WILDCARD' | 'MANUAL'>('RANKING_BYE');

  readonly rootStages = computed(() =>
    this.graph()
      .stages.filter((s) => s.parentStageKey == null)
      .sort((a, b) => a.topologicalLevel - b.topologicalLevel || a.stageOrder - b.stageOrder),
  );

  readonly levelColumns = computed(() => {
    const map = new Map<number, TournamentStageNode[]>();
    for (const s of this.rootStages()) {
      const list = map.get(s.topologicalLevel) ?? [];
      list.push(s);
      map.set(s.topologicalLevel, list);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([level, stages]) => ({ level, stages }));
  });

  stageNameById(stageKey: number): string {
    return this.graph().stages.find((s) => s.tournamentStageKey === stageKey)?.stageName ?? `#${stageKey}`;
  }

  applyTemplate(): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .applyTemplate(this.tourKey(), {
        template: this.selectedTemplate(),
        controlMode: this.templateMode(),
        assignAllParticipants: true,
        stageConfig: {
          groupCount: this.groupCount(),
          advanceCount: this.advanceCount(),
          bestRunnersUpCount: this.bestRunnersUpCount(),
          hasThirdPlaceMatch: this.hasThirdPlaceMatch(),
        },
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.templateModalOpen.set(false);
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo aplicar la plantilla.');
        },
      });
  }

  createStage(): void {
    if (!this.newStageName().trim()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .createStage(this.tourKey(), {
        stageName: this.newStageName().trim(),
        format: this.newStageFormat(),
        controlMode: this.newStageMode(),
        stageOrder: this.rootStages().length + 1,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.newStageName.set('');
          this.stageModalOpen.set(false);
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo crear la fase.');
        },
      });
  }

  createLink(): void {
    if (!this.linkSourceKey() || !this.linkTargetKey()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .createLink(this.tourKey(), {
        sourceStageKey: this.linkSourceKey()!,
        targetStageKey: this.linkTargetKey()!,
        linkType: this.linkType(),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.linkModalOpen.set(false);
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo enlazar las fases.');
        },
      });
  }

  deleteLink(linkKey: number): void {
    this.tournamentsService.deleteLink(this.tourKey(), linkKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo quitar el enlace.'),
    });
  }

  generate(stage: TournamentStageNode, forceReset = false): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.generateStage(this.tourKey(), stage.tournamentStageKey, forceReset).subscribe({
      next: () => {
        this.busy.set(false);
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo generar la fase.');
      },
    });
  }

  confirm(stage: TournamentStageNode): void {
    this.tournamentsService.confirmStage(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo confirmar la fase.'),
    });
  }

  changeMode(stage: TournamentStageNode, mode: StageControlMode): void {
    this.tournamentsService
      .updateStage(this.tourKey(), stage.tournamentStageKey, { controlMode: mode })
      .subscribe({
        next: () => this.changed.emit(),
        error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo cambiar el modo.'),
      });
  }

  deleteStage(stage: TournamentStageNode): void {
    this.tournamentsService.deleteStage(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo eliminar la fase.'),
    });
  }

  assignDirectParticipant(): void {
    const target = this.directEntryStage();
    const parKey = this.directParKey();
    if (!target || !parKey) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .assignParticipants(this.tourKey(), target.tournamentStageKey, [
        {
          participationKey: parKey,
          seedNumber: this.directSeed(),
          entryType: this.directEntryType(),
        },
      ])
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.directEntryStage.set(null);
          this.directParKey.set(null);
          this.directSeed.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo asignar el participante.');
        },
      });
  }
}
