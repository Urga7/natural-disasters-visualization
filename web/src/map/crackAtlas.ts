export const ATLAS = { variants: 4, levels: 4, cellSize: 128 } as const;

/** Upper intensity bound of each atlas level: stronger events get longer, more branched cracks. */
export const LEVEL_THRESHOLDS = [0.2, 0.45, 0.7] as const;

interface CrackLevel {
  branches: [min: number, max: number];
  reach: number;
  width: number;
  subBranchDepth: number;
}

/**
 * Widths are relative to the cell, and stronger levels are drawn larger on screen, so a narrower relative width still
 * gives a thicker crack: roughly 0.5 px for M4.5 up to 4 px for M9.
 */
const LEVELS: readonly CrackLevel[] = [
  { branches: [2, 3], reach: 0.6, width: 9, subBranchDepth: 0 },
  { branches: [3, 4], reach: 0.75, width: 8, subBranchDepth: 1 },
  { branches: [4, 5], reach: 0.9, width: 7, subBranchDepth: 1 },
  { branches: [5, 6], reach: 1, width: 6, subBranchDepth: 2 },
];

const SEGMENTS_PER_BRANCH = 9;
const ZIGZAG = 1;
const SUB_BRANCH_CHANCE = 0.35;
const TAPER = 0.75;

interface Point {
  x: number;
  y: number;
}

interface Branch {
  from: Point;
  angle: number;
  length: number;
  width: number;
  startDistance: number;
  depth: number;
}

/**
 * Each cell holds one crack. Alpha is the crack itself; red is the distance along the crack from the
 * epicentre (0–1), which lets the shader grow the crack outwards over time.
 */
export function createCrackAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS.variants * ATLAS.cellSize;
  canvas.height = ATLAS.levels * ATLAS.cellSize;
  const context = canvas.getContext('2d')!;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  const random = seededRandom(20_041_226);
  LEVELS.forEach((level, row) => {
    for (let column = 0; column < ATLAS.variants; column++) {
      const center = { x: (column + 0.5) * ATLAS.cellSize, y: (row + 0.5) * ATLAS.cellSize };
      drawCrack(context, center, level, random);
    }
  });
  return canvas;
}

function drawCrack(context: CanvasRenderingContext2D, center: Point, level: CrackLevel, random: () => number): void {
  const radius = ATLAS.cellSize * 0.46;
  const [fewest, most] = level.branches;
  const branchCount = fewest + Math.floor(random() * (most - fewest + 1));
  const offset = random() * 2 * Math.PI;

  context.fillStyle = distanceColor(0);
  context.beginPath();
  context.arc(center.x, center.y, level.width * 0.6, 0, 2 * Math.PI);
  context.fill();

  for (let i = 0; i < branchCount; i++) {
    drawBranch(context, random, radius, {
      from: center,
      angle: offset + (i / branchCount) * 2 * Math.PI + (random() - 0.5) * 0.8,
      length: radius * level.reach * (0.65 + 0.35 * random()),
      width: level.width,
      startDistance: 0,
      depth: level.subBranchDepth,
    });
  }
}

function drawBranch(context: CanvasRenderingContext2D, random: () => number, radius: number, branch: Branch): void {
  const step = branch.length / SEGMENTS_PER_BRANCH;
  let { angle } = branch;
  let point = branch.from;

  for (let i = 1; i <= SEGMENTS_PER_BRANCH; i++) {
    angle += (random() - 0.5) * ZIGZAG;
    const next = { x: point.x + Math.cos(angle) * step, y: point.y + Math.sin(angle) * step };
    const travelled = branch.startDistance + i * step;
    const width = Math.max(branch.width * (1 - (TAPER * i) / SEGMENTS_PER_BRANCH), 1);

    context.strokeStyle = distanceColor(travelled / radius);
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(next.x, next.y);
    context.stroke();

    if (branch.depth > 0 && random() < SUB_BRANCH_CHANCE) {
      const side = random() < 0.5 ? -1 : 1;
      drawBranch(context, random, radius, {
        from: next,
        angle: angle + side * (0.5 + random() * 0.6),
        length: (branch.length - i * step) * 0.7,
        width: width * 0.7,
        startDistance: travelled,
        depth: branch.depth - 1,
      });
    }
    point = next;
  }
}

function distanceColor(distance: number): string {
  return `rgb(${Math.round(Math.min(distance, 1) * 255)}, 0, 0)`;
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
