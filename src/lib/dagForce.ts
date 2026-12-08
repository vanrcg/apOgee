export interface ForceBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  anchorX?: number;
  anchorY?: number;
  pinned?: boolean;
}

export interface ForceLink {
  source: string;
  target: string;
  restLength: number;
  strength?: number;
}

export interface ForceStepConfig {
  gravity?: number;
  repulsion?: number;
  damping?: number;
  maxVelocity?: number;
  cellSize?: number;
}

/**
 * Single tick of an Obsidian-style continuous force-directed simulation:
 * - Center gravity pulls all constellations gently toward (0, 0)
 * - O(N) spatial-hash grid repulsion keeps nodes cleanly separated
 * - Hooke's law link springs bind connected nodes at target rest lengths
 * - Velocity damping settles the system to rest (returns maxSpeed for auto-sleep)
 */
export function stepForceSimulation(
  bodies: ForceBody[],
  links: ForceLink[],
  config: ForceStepConfig = {}
): number {
  const gravity = config.gravity ?? 0.018;
  const repulsion = config.repulsion ?? 1800;
  const damping = config.damping ?? 0.82;
  const maxVelocity = config.maxVelocity ?? 24;
  const cellSize = config.cellSize ?? 140;

  if (bodies.length === 0) return 0;

  const byId = new Map<string, ForceBody>();
  const grid = new Map<string, ForceBody[]>();

  for (const b of bodies) {
    byId.set(b.id, b);
    const cx = Math.floor(b.x / cellSize);
    const cy = Math.floor(b.y / cellSize);
    const key = `${cx},${cy}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(b);
  }

  // 1. Center gravity + local spatial-hash repulsion
  for (const a of bodies) {
    if (a.pinned) {
      a.vx = 0;
      a.vy = 0;
      continue;
    }

    // Pull toward this session's own gravity anchor so constellations stay naturally separated
    const ax = a.anchorX ?? 0;
    const ay = a.anchorY ?? 0;
    a.vx += (ax - a.x) * gravity;
    a.vy += (ay - a.y) * gravity;

    const cx = Math.floor(a.x / cellSize);
    const cy = Math.floor(a.y / cellSize);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const neighbors = grid.get(`${cx + ox},${cy + oy}`);
        if (!neighbors) continue;
        for (const b of neighbors) {
          if (a.id === b.id) continue;
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 1) {
            // Deterministic tiny jitter if two nodes spawn on exact same pixel
            dx = a.id < b.id ? -1 : 1;
            dy = a.id < b.id ? 0.5 : -0.5;
            distSq = 1.25;
          }
          if (distSq > cellSize * cellSize) continue;
          const dist = Math.sqrt(distSq);
          const force = repulsion / distSq;
          a.vx += (dx / dist) * force;
          a.vy += (dy / dist) * force;
        }
      }
    }
  }

  // 2. Hooke's law link springs
  for (const link of links) {
    const a = byId.get(link.source);
    const b = byId.get(link.target);
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const displacement = dist - link.restLength;
    const k = link.strength ?? 0.075;
    const fx = (dx / dist) * displacement * k;
    const fy = (dy / dist) * displacement * k;

    if (!a.pinned) {
      a.vx += fx;
      a.vy += fy;
    }
    if (!b.pinned) {
      b.vx -= fx;
      b.vy -= fy;
    }
  }

  // 3. Integrate velocity with damping and clamp
  let maxSpeed = 0;
  for (const b of bodies) {
    if (b.pinned) {
      b.vx = 0;
      b.vy = 0;
      continue;
    }
    b.vx *= damping;
    b.vy *= damping;

    const speed = Math.hypot(b.vx, b.vy);
    if (speed > maxVelocity) {
      const scale = maxVelocity / speed;
      b.vx *= scale;
      b.vy *= scale;
    }

    b.x += b.vx;
    b.y += b.vy;
    maxSpeed = Math.max(maxSpeed, Math.hypot(b.vx, b.vy));
  }

  return maxSpeed;
}
