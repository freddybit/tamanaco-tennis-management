import type { MatchNode } from '../models/tournament.model';

export interface BracketNodeLayout {
  match: MatchNode;
  x: number;
  y: number;
  width: number;
  height: number;
  roundIndex: number;
}

export interface BracketEdgeLayout {
  id: string;
  d: string;
  type: 'winner' | 'loser';
}

export interface BracketLayoutResult {
  nodes: BracketNodeLayout[];
  edges: BracketEdgeLayout[];
  rounds: Array<{ roundNumber: number; label: string; x: number }>;
  width: number;
  height: number;
}

const NODE_WIDTH = 224;
const NODE_HEIGHT = 76;
const COL_GAP = 64;
const BASE_ROW_GAP = 28;
const PADDING = 24;

function getRoundLabel(roundNumber: number, totalRounds: number): string {
  const fromEnd = totalRounds - roundNumber;
  if (fromEnd === 0) return 'Final';
  if (fromEnd === 1) return 'Semifinales';
  if (fromEnd === 2) return 'Cuartos';
  if (fromEnd === 3) return 'Octavos';
  return `Ronda ${roundNumber}`;
}

/**
 * Computes deterministic SVG coordinates and orthogonal connectors for any bracket graph.
 */
export function computeBracketLayout(matches: MatchNode[]): BracketLayoutResult {
  if (!matches || matches.length === 0) {
    return { nodes: [], edges: [], rounds: [], width: 480, height: 220 };
  }

  const byRound = new Map<number, MatchNode[]>();
  for (const m of matches) {
    const list = byRound.get(m.roundNumber) ?? [];
    list.push(m);
    byRound.set(m.roundNumber, list);
  }

  const roundNumbers = [...byRound.keys()].sort((a, b) => a - b);
  const maxRound = roundNumbers[roundNumbers.length - 1];
  const nodes: BracketNodeLayout[] = [];
  const nodeMap = new Map<number, BracketNodeLayout>();

  let maxHeight = 220;

  roundNumbers.forEach((rn, rIdx) => {
    const list = (byRound.get(rn) ?? []).sort(
      (a, b) => a.matchOrder - b.matchOrder || a.matchKey - b.matchKey,
    );
    const x = PADDING + rIdx * (NODE_WIDTH + COL_GAP);
    const spacingMultiplier = Math.max(1, 2 ** Math.min(rIdx, 4));
    const slotStep = (NODE_HEIGHT + BASE_ROW_GAP) * (rIdx === 0 ? 1 : spacingMultiplier);

    list.forEach((match, mIdx) => {
      const incoming = nodes.filter(
        (n) =>
          n.match.nextWinnerMatchKey === match.matchKey ||
          n.match.nextLoserMatchKey === match.matchKey,
      );

      let y: number;
      if (incoming.length >= 2) {
        const avgCenter =
          incoming.reduce((acc, n) => acc + n.y + n.height / 2, 0) / incoming.length;
        y = avgCenter - NODE_HEIGHT / 2;
      } else if (incoming.length === 1 && match.nextWinnerMatchKey == null) {
        y = incoming[0].y + (mIdx > 0 ? NODE_HEIGHT + 44 : 0);
      } else {
        const offset = rIdx === 0 ? 0 : (slotStep - (NODE_HEIGHT + BASE_ROW_GAP)) / 2;
        y = PADDING + 36 + mIdx * slotStep + offset;
      }

      // Prevent vertical collisions in the same round column
      const sameCol = nodes.filter((n) => n.roundIndex === rIdx);
      for (const prev of sameCol) {
        if (Math.abs(prev.y - y) < NODE_HEIGHT + 16) {
          y = prev.y + NODE_HEIGHT + 24;
        }
      }

      const layout: BracketNodeLayout = {
        match,
        x,
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        roundIndex: rIdx,
      };
      nodes.push(layout);
      nodeMap.set(match.matchKey, layout);
      maxHeight = Math.max(maxHeight, y + NODE_HEIGHT + PADDING * 2);
    });
  });

  const edges: BracketEdgeLayout[] = [];
  for (const n of nodes) {
    const startX = n.x + n.width;
    const startY = n.y + n.height / 2;

    if (n.match.nextWinnerMatchKey != null) {
      const target = nodeMap.get(n.match.nextWinnerMatchKey);
      if (target) {
        const endX = target.x;
        const endY =
          target.y +
          (n.match.nextWinnerSlot === 2 ? target.height * 0.72 : target.height * 0.28);
        const midX = startX + (endX - startX) / 2;
        edges.push({
          id: `w-${n.match.matchKey}-${target.match.matchKey}`,
          d: `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`,
          type: 'winner',
        });
      }
    }

    if (n.match.nextLoserMatchKey != null) {
      const target = nodeMap.get(n.match.nextLoserMatchKey);
      if (target) {
        const endX = target.x;
        const endY =
          target.y +
          (n.match.nextLoserSlot === 2 ? target.height * 0.72 : target.height * 0.28);
        const midX = startX + (endX - startX) * 0.35;
        edges.push({
          id: `l-${n.match.matchKey}-${target.match.matchKey}`,
          d: `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`,
          type: 'loser',
        });
      }
    }
  }

  const rounds = roundNumbers.map((rn, rIdx) => ({
    roundNumber: rn,
    label: getRoundLabel(rn, maxRound),
    x: PADDING + rIdx * (NODE_WIDTH + COL_GAP),
  }));

  const width =
    PADDING * 2 + roundNumbers.length * NODE_WIDTH + Math.max(0, roundNumbers.length - 1) * COL_GAP;

  return {
    nodes,
    edges,
    rounds,
    width: Math.max(480, width),
    height: maxHeight,
  };
}
