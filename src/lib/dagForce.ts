import type { Edge, Node } from '@xyflow/react';

export interface ElasticDragOptions {
  draggedId: string;
  dx: number;
  dy: number;
  edges: Edge[];
  minDistance?: number;
}

/**
 * Obsidian-style elastic force-drag: pulls 1-hop (0.36x) and 2-hop (0.14x)
 * connected neighbors smoothly along with the dragged node while enforcing a
 * minimum separation distance so nodes never collapse onto each other.
 */
export function applyElasticDrag<T extends Node>(
  nodes: T[],
  options: ElasticDragOptions
): T[] {
  const { draggedId, dx, dy, edges, minDistance = 56 } = options;
  if (dx === 0 && dy === 0) return nodes;

  const adj = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, new Set());
    if (!adj.has(edge.target)) adj.set(edge.target, new Set());
    adj.get(edge.source)!.add(edge.target);
    adj.get(edge.target)!.add(edge.source);
  }

  const hop1 = adj.get(draggedId) ?? new Set<string>();
  const hop2 = new Set<string>();
  for (const n1 of hop1) {
    for (const n2 of adj.get(n1) ?? []) {
      if (n2 !== draggedId && !hop1.has(n2)) {
        hop2.add(n2);
      }
    }
  }

  if (hop1.size === 0 && hop2.size === 0) return nodes;

  const draggedNode = nodes.find((n) => n.id === draggedId);
  const anchorX = draggedNode?.position.x ?? 0;
  const anchorY = draggedNode?.position.y ?? 0;

  return nodes.map((node) => {
    const factor = hop1.has(node.id) ? 0.36 : hop2.has(node.id) ? 0.14 : 0;
    if (factor === 0) return node;

    let nx = node.position.x + dx * factor;
    let ny = node.position.y + dy * factor;

    // Preserve minimum separation from the dragged anchor
    const vx = nx - anchorX;
    const vy = ny - anchorY;
    const dist = Math.hypot(vx, vy);
    if (dist > 0 && dist < minDistance) {
      const scale = minDistance / dist;
      nx = anchorX + vx * scale;
      ny = anchorY + vy * scale;
    }

    return {
      ...node,
      position: { x: Math.round(nx), y: Math.round(ny) },
    };
  });
}
