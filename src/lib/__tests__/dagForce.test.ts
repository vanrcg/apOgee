import { describe, expect, it } from 'vitest';
import { stepForceSimulation, type ForceBody, type ForceLink } from '../dagForce';

describe('stepForceSimulation', () => {
  it('pulls nodes toward their own session gravity anchors so separate constellations stay apart', () => {
    const bodies: ForceBody[] = [
      { id: 'a', x: 400, y: 0, vx: 0, vy: 0, anchorX: 250, anchorY: 0 },
      { id: 'b', x: -400, y: 0, vx: 0, vy: 0, anchorX: -250, anchorY: 0 },
    ];

    for (let i = 0; i < 30; i++) {
      stepForceSimulation(bodies, [], { gravity: 0.018 });
    }

    expect(bodies[0].x).toBeGreaterThan(200);
    expect(bodies[0].x).toBeLessThan(320);
    expect(bodies[1].x).toBeLessThan(-200);
    expect(bodies[1].x).toBeGreaterThan(-320);
  });

  it('allows zero-gravity free placement without pulling toward anchors', () => {
    const bodies: ForceBody[] = [
      { id: 'a', x: 500, y: 120, vx: 0, vy: 0, anchorX: 0, anchorY: 0 },
    ];

    for (let i = 0; i < 30; i++) {
      stepForceSimulation(bodies, [], { gravity: 0 });
    }

    expect(bodies[0].x).toBe(500);
    expect(bodies[0].y).toBe(120);
  });

  it('pulls connected nodes together with link springs and separates overlapping nodes via repulsion', () => {
    const linked: ForceBody[] = [
      { id: 'root', x: 0, y: 0, vx: 0, vy: 0, pinned: true },
      { id: 'turn', x: 260, y: 0, vx: 0, vy: 0 },
    ];
    const links: ForceLink[] = [{ source: 'root', target: 'turn', restLength: 72 }];

    let speed = 1;
    for (let i = 0; i < 120; i++) {
      speed = stepForceSimulation(linked, links);
    }

    // Should settle close to restLength (72px) and auto-sleep
    expect(Math.abs(linked[1].x)).toBeGreaterThan(45);
    expect(Math.abs(linked[1].x)).toBeLessThan(120);
    expect(speed).toBeLessThan(0.5);

    const overlapping: ForceBody[] = [
      { id: 'p1', x: 10, y: 10, vx: 0, vy: 0 },
      { id: 'p2', x: 10, y: 10, vx: 0, vy: 0 },
    ];
    for (let i = 0; i < 15; i++) {
      stepForceSimulation(overlapping, []);
    }
    expect(Math.hypot(overlapping[0].x - overlapping[1].x, overlapping[0].y - overlapping[1].y)).toBeGreaterThan(25);
  });

  it('scales equilibrium link distance when linkScale changes', () => {
    const tight: ForceBody[] = [
      { id: 'r', x: 0, y: 0, vx: 0, vy: 0, pinned: true },
      { id: 't', x: 150, y: 0, vx: 0, vy: 0 },
    ];
    const wide: ForceBody[] = [
      { id: 'r', x: 0, y: 0, vx: 0, vy: 0, pinned: true },
      { id: 't', x: 150, y: 0, vx: 0, vy: 0 },
    ];
    const links: ForceLink[] = [{ source: 'r', target: 't', restLength: 80 }];

    for (let i = 0; i < 80; i++) {
      stepForceSimulation(tight, links, { linkScale: 0.7 });
      stepForceSimulation(wide, links, { linkScale: 1.5 });
    }

    expect(wide[1].x).toBeGreaterThan(tight[1].x + 25);
  });
});
