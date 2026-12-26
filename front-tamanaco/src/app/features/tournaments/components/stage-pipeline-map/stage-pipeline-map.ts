import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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

interface DagNodePos {
  stage: TournamentStageNode;
  x: number;
  y: number;
}

@Component({
  selector: 'app-stage-pipeline-map',
  imports: [ReactiveFormsModule, FinanceModal],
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

  readonly templateForm = new FormGroup({
    controlMode: new FormControl<StageControlMode>('AUTO', { nonNullable: true }),
    groupCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    advanceCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    bestRunnersUpCount: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    hasThirdPlaceMatch: new FormControl<boolean>(true, { nonNullable: true }),
  });

  readonly stageForm = new FormGroup({
    stageName: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    format: new FormControl<StageFormat>('SINGLE_ELIMINATION', { nonNullable: true }),
    controlMode: new FormControl<StageControlMode>('SEMI_MANUAL', { nonNullable: true }),
  });

  readonly linkForm = new FormGroup({
    sourceStageKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    targetStageKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    linkType: new FormControl<StageLinkType>('QUALIFIERS', { nonNullable: true }),
  });

  readonly directForm = new FormGroup({
    participationKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    entryType: new FormControl<'RANKING_BYE' | 'WILDCARD' | 'MANUAL'>('RANKING_BYE', { nonNullable: true }),
    seedNumber: new FormControl<number | null>(null, [Validators.min(1)]),
  });

  readonly rootStages = computed(() =>
    this.graph()
      .stages.filter((s) => s.parentStageKey == null)
      .sort((a, b) => a.topologicalLevel - b.topologicalLevel || a.stageOrder - b.stageOrder),
  );

  // Deterministic node coordinates + SVG arrow paths between connected DAG stages
  readonly dagLayout = computed(() => {
    const W = 276;
    const H = 166;
    const X_GAP = 72;
    const Y_GAP = 26;
    const PAD = 18;

    const byLevel = new Map<number, TournamentStageNode[]>();
    for (const s of this.rootStages()) {
      const list = byLevel.get(s.topologicalLevel) ?? [];
      list.push(s);
      byLevel.set(s.topologicalLevel, list);
    }

    const levels = [...byLevel.keys()].sort((a, b) => a - b);
    const nodes: DagNodePos[] = [];
    const posMap = new Map<number, DagNodePos>();
    let maxY = H + PAD * 2;

    levels.forEach((lvl, cIdx) => {
      const list = byLevel.get(lvl) ?? [];
      list.forEach((stage, rIdx) => {
        const pos: DagNodePos = {
          stage,
          x: PAD + cIdx * (W + X_GAP),
          y: PAD + rIdx * (H + Y_GAP),
        };
        nodes.push(pos);
        posMap.set(stage.tournamentStageKey, pos);
        maxY = Math.max(maxY, pos.y + H + PAD);
      });
    });

    const edges = this.graph()
      .links.map((l) => {
        const src = posMap.get(l.sourceStageKey);
        const dst = posMap.get(l.targetStageKey);
        if (!src || !dst) return null;
        const sx = src.x + W;
        const sy = src.y + H / 2;
        const ex = dst.x;
        const ey = dst.y + H / 2;
        const mx = (sx + ex) / 2;
        return {
          id: l.stageLinkKey,
          d: `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`,
          isLoser: l.linkType === 'LOSERS',
        };
      })
      .filter((e): e is { id: number; d: string; isLoser: boolean } => e !== null);

    return {
      nodes,
      edges,
      width: Math.max(320, PAD * 2 + levels.length * W + Math.max(0, levels.length - 1) * X_GAP),
      height: maxY,
      nodeW: W,
      nodeH: H,
    };
  });

  stageNameById(stageKey: number): string {
    return this.graph().stages.find((s) => s.tournamentStageKey === stageKey)?.stageName ?? `#${stageKey}`;
  }

  applyTemplate(): void {
    if (this.templateForm.invalid) return;
    const v = this.templateForm.getRawValue();
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .applyTemplate(this.tourKey(), {
        template: this.selectedTemplate(),
        controlMode: v.controlMode,
        assignAllParticipants: true,
        stageConfig: {
          groupCount: v.groupCount,
          advanceCount: v.advanceCount,
          bestRunnersUpCount: v.bestRunnersUpCount,
          hasThirdPlaceMatch: v.hasThirdPlaceMatch,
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
    if (this.stageForm.invalid) return;
    const v = this.stageForm.getRawValue();
    if (!v.stageName.trim()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .createStage(this.tourKey(), {
        stageName: v.stageName.trim(),
        format: v.format,
        controlMode: v.controlMode,
        stageOrder: this.rootStages().length + 1,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.stageForm.reset({ stageName: '', format: 'SINGLE_ELIMINATION', controlMode: 'SEMI_MANUAL' });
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
    if (this.linkForm.invalid) return;
    const v = this.linkForm.getRawValue();
    if (!v.sourceStageKey || !v.targetStageKey || v.sourceStageKey === v.targetStageKey) {
      this.errorMessage.set('Las fases origen y destino deben ser distintas.');
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .createLink(this.tourKey(), {
        sourceStageKey: v.sourceStageKey,
        targetStageKey: v.targetStageKey,
        linkType: v.linkType,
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

  generate(stage: TournamentStageNode): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.generateStage(this.tourKey(), stage.tournamentStageKey, false).subscribe({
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

  changeMode(stage: TournamentStageNode, event: Event): void {
    const mode = (event.target as HTMLSelectElement).value as StageControlMode;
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
    if (!target || this.directForm.invalid) return;
    const v = this.directForm.getRawValue();
    if (!v.participationKey) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .assignParticipants(this.tourKey(), target.tournamentStageKey, [
        {
          participationKey: v.participationKey,
          seedNumber: v.seedNumber,
          entryType: v.entryType,
        },
      ])
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.directEntryStage.set(null);
          this.directForm.reset({ participationKey: null, entryType: 'RANKING_BYE', seedNumber: null });
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo asignar el participante.');
        },
      });
  }
}
