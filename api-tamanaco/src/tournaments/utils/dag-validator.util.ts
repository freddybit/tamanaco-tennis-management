export interface DagEdge {
  sourceStageKey: number;
  targetStageKey: number;
}

/**
 * Returns true if adding edge (sourceStageKey -> targetStageKey) would introduce a cycle.
 * Checks whether sourceStageKey is already reachable from targetStageKey.
 */
export function wouldCreateCycle(
  existingEdges: DagEdge[],
  sourceStageKey: number,
  targetStageKey: number,
): boolean {
  if (sourceStageKey === targetStageKey) return true;

  const adjacency = new Map<number, number[]>();
  for (const edge of existingEdges) {
    const list = adjacency.get(edge.sourceStageKey) ?? [];
    list.push(edge.targetStageKey);
    adjacency.set(edge.sourceStageKey, list);
  }

  const visited = new Set<number>();
  const stack: number[] = [targetStageKey];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === sourceStageKey) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        stack.push(next);
      }
    }
  }

  return false;
}

/**
 * Computes topological depth level (0-based) for each stage key in a DAG.
 */
export function computeTopologicalLevels(
  stageKeys: number[],
  edges: DagEdge[],
): Map<number, number> {
  const levels = new Map<number, number>();
  const inDegree = new Map<number, number>();
  const adjacency = new Map<number, number[]>();

  for (const key of stageKeys) {
    levels.set(key, 0);
    inDegree.set(key, 0);
    adjacency.set(key, []);
  }

  for (const edge of edges) {
    if (!inDegree.has(edge.sourceStageKey) || !inDegree.has(edge.targetStageKey)) continue;
    adjacency.get(edge.sourceStageKey)!.push(edge.targetStageKey);
    inDegree.set(edge.targetStageKey, (inDegree.get(edge.targetStageKey) ?? 0) + 1);
  }

  const queue: number[] = [];
  for (const [key, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(key);
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentLevel = levels.get(current) ?? 0;
    for (const next of adjacency.get(current) ?? []) {
      levels.set(next, Math.max(levels.get(next) ?? 0, currentLevel + 1));
      const newDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, newDeg);
      if (newDeg === 0) queue.push(next);
    }
  }

  return levels;
}
