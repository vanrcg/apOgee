import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { applyElasticDrag } from '../dagForce';

describe('applyElasticDrag', () => {
  it('pulls 1-hop and 2-hop neighbors elastically without moving unrelated nodes', () => {
    const nodes: Node[] = [
      { id: 'a', position: { x: 100, y: 100 }, data: {} },
      { id: 'b', position: { x: 200, y: 100 }, data: {} },
      { id: 'c', position: { x: 300, y: 100 }, data: {} },
      { id: 'solo', position: { x: 500, y: 500 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ];

    const next = applyElasticDrag(nodes, {
      draggedId: 'a',
      dx: 100,
      dy: 0,
      edges,
      minDistance: 56,
    });

    const b = next.find((n) => n.id === 'b')!;
    const c = next.find((n) => n.id === 'c')!;
    const solo = next.find((n) => n.id === 'solo')!;

    expect(b.position.x).toBeGreaterThan(200);
    expect(c.position.x).toBeGreaterThan(300);
    expect(b.position.x - 200).toBeGreaterThan(c.position.x - 300);
    expect(solo.position).toEqual({ x: 500, y: 500 });
  });

  it('enforces minimum separation distance from dragged anchor', () => {
    const nodes: Node[] = [
      { id: 'a', position: { x: 100, y: 100 }, data: {} },
      { id: 'b', position: { x: 120, y: 100 }, data: {} },
    ];
    const edges: Edge[] = [{ id: 'e1', source: 'a', target: 'b' }];

    const next = applyElasticDrag(nodes, {
      draggedId: 'a',
      dx: 10,
      dy: 0,
      edges,
      minDistance: 60,
    });

    const b = next.find((n) => n.id === 'b')!;
    expect(Math.hypot(b.position.x - 100, b.position.y - 100)).toBeGreaterThanOrEqual(59);
  });
});
