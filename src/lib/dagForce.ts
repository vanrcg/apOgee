export interface ForceBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  anchorX?: number;
  anchorY?: number;
  pinned?: boolean;
  active?: boolean;
}

export interface ForceLink {
  source: string;
  target: string;
  restLength: number;
  strength?: number;
}

export interface ForceSettings {
  gravity: number;
  repulsion: number;
  linkScale: number;
}

export interface ForceStepConfig extends Partial<ForceSettings> {
  damping?: number;
  maxVelocity?: number;
  cellSize?: number;
  ambientTick?: number;
}

const FORCES_STORAGE_KEY = 'apogee-forces';

export const DEFAULT_FORCE_SETTINGS: ForceSettings = {
  gravity: 0.004,
  repulsion: 1800,
  linkScale: 1.0,
};

export function loadForceSettings(): ForceSettings {
  try {
    const raw = localStorage.getItem(FORCES_STORAGE_KEY);
    if (!raw) return DEFAULT_FORCE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ForceSettings>;
    return {
      gravity:
        typeof parsed.gravity === 'number'
          ? parsed.gravity
          : DEFAULT_FORCE_SETTINGS.gravity,
      repulsion:
        typeof parsed.repulsion === 'number'
          ? parsed.repulsion
          : DEFAULT_FORCE_SETTINGS.repulsion,
      linkScale:
        typeof parsed.linkScale === 'number'
          ? parsed.linkScale
          : DEFAULT_FORCE_SETTINGS.linkScale,
    };
  } catch {
    return DEFAULT_FORCE_SETTINGS;
  }
}

export function saveForceSettings(settings: ForceSettings): void {
  try {
    localStorage.setItem(FORCES_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function resetForceSettings(): ForceSettings {
  try {
    localStorage.removeItem(FORCES_STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_FORCE_SETTINGS;
}

/**
 * Single tick of an Obsidian-style continuous force-directed simulation:
 * - Per-session gravity anchors keep separate constellations naturally apart
 * - O(N) spatial-hash grid repulsion keeps nodes cleanly separated at 60fps
 * - Hooke's law link springs bind connected nodes at scaled rest lengths
 * - Subtle ambient micro-drift on active (`running`) nodes
 * - Velocity damping settles to rest (returns maxSpeed for auto-sleep)
 */
export function stepForceSimulation(
  bodies: ForceBody[],
  links: ForceLink[],
  config: ForceStepConfig = {}
): number {
  const gravity = config.gravity ?? DEFAULT_FORCE_SETTINGS.gravity;
  const repulsion = config.repulsion ?? DEFAULT_FORCE_SETTINGS.repulsion;
  const linkScale = config.linkScale ?? DEFAULT_FORCE_SETTINGS.linkScale;
  const damping = config.damping ?? 0.84;
  const maxVelocity = config.maxVelocity ?? 26;
  const cellSize = config.cellSize ?? 150;
  const ambientTick = config.ambientTick ?? 0;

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

  for (let idx = 0; idx < bodies.length; idx++) {
    const a = bodies[idx];
    if (a.pinned) {
      a.vx = 0;
      a.vy = 0;
      continue;
    }

    const ax = a.anchorX ?? 0;
    const ay = a.anchorY ?? 0;
    a.vx += (ax - a.x) * gravity;
    a.vy += (ay - a.y) * gravity;

    // Gentle organic micro-drift on active running nodes
    if (a.active && ambientTick > 0) {
      a.vx += Math.sin(ambientTick * 0.04 + idx * 1.7) * 0.06;
      a.vy += Math.cos(ambientTick * 0.035 + idx * 2.1) * 0.06;
    }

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

  for (const link of links) {
    const a = byId.get(link.source);
    const b = byId.get(link.target);
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const targetLen = link.restLength * linkScale;
    const displacement = dist - targetLen;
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
