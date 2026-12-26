import { Component, computed, input, output, signal } from '@angular/core';
import type { MatchNode } from '../../models/tournament.model';
import { computeBracketLayout } from '../../utils/bracket-layout.util';
import { formatSetSummary, MATCH_STATUS_LABELS } from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-bracket-tree-svg',
  templateUrl: './bracket-tree-svg.html',
  styleUrl: './bracket-tree-svg.css',
})
export class BracketTreeSvg {
  readonly matches = input<MatchNode[]>([]);
  readonly title = input<string>('Árbol de Llaves');
  readonly readOnly = input<boolean>(false);
  readonly highlightParticipationKey = input<number | null>(null);
  readonly matchSelected = output<MatchNode>();

  readonly zoom = signal<number>(1);
  readonly layout = computed(() => computeBracketLayout(this.matches()));
  readonly formatSetSummary = formatSetSummary;
  readonly statusLabels = MATCH_STATUS_LABELS;

  zoomIn(): void {
    this.zoom.update((z) => Math.min(1.6, +(z + 0.15).toFixed(2)));
  }

  zoomOut(): void {
    this.zoom.update((z) => Math.max(0.55, +(z - 0.15).toFixed(2)));
  }

  resetZoom(): void {
    this.zoom.set(1);
  }

  onMatchClick(match: MatchNode): void {
    if (this.readOnly()) return;
    this.matchSelected.emit(match);
  }

  isWinner(match: MatchNode, participationKey: number | null): boolean {
    return participationKey != null && match.winnerParticipationKey === participationKey;
  }

  isHighlighted(participationKey: number | null): boolean {
    const target = this.highlightParticipationKey();
    return target != null && participationKey === target;
  }
}
