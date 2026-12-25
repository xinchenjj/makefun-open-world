// Emberfall Vale — world data and deterministic generation.
// Original setting: a lantern-keeper relights five beacons across one continuous vale.
// Everything is procedural (no image, font, or audio files) so the game runs fully offline.

export const WORLD = { w: 5200, h: 3800 };

// Landmarks double as named places on the map and as quest destinations.
export const LANDMARKS = [
  { id: 'village', name: 'Lantern Village', x: 920, y: 2920, kind: 'village' },
  { id: 'pinewatch', name: 'Pinewatch Tower', x: 1120, y: 880, kind: 'tower' },
  { id: 'lake', name: 'Sunken Bell Lake', x: 2620, y: 2280, kind: 'lake' },
  { id: 'ruins', name: 'Ember Ruins', x: 3980, y: 1080, kind: 'ruins' },
  { id: 'frostcap', name: 'Frostcap Shrine', x: 4620, y: 520, kind: 'shrine' },
  { id: 'windmill', name: 'Golden Windmill', x: 3420, y: 3160, kind: 'windmill' },
  { id: 'market', name: 'Riverside Market', x: 2050, y: 3180, kind: 'market' },
];

// The five beacons are the main quest; each sits at a landmark worth the trip.
export const BEACONS = [
  { id: 'b-pine', name: 'Pinewatch Beacon', x: 1120, y: 800 },
  { id: 'b-lake', name: 'Bell Isle Beacon', x: 2620, y: 2220 },
  { id: 'b-ruins', name: 'Ember Beacon', x: 3980, y: 990 },
  { id: 'b-frost', name: 'Frostcap Beacon', x: 4620, y: 450 },
  { id: 'b-mill', name: 'Windmill Beacon', x: 3420, y: 3060 },
];

// Roads are the visible route network the map draws and the player can follow.
export const ROADS = [
  [[920, 2920], [1500, 2620], [2050, 3180], [2780, 3220], [3420, 3160]],
  [[920, 2920], [980, 2100], [1120, 1280], [1120, 880]],
  [[1120, 880], [1900, 760], [2920, 820], [3980, 1080], [4420, 760], [4620, 520]],
  [[2050, 3180], [2240, 2720], [2050, 2280]],
  [[3420, 3160], [3680, 2380], [3980, 1500], [3980, 1080]],
  [[920, 2920], [560, 3220], [420, 3520]],
];

export const LAKE = { x: 2620, y: 2320, rx: 640, ry: 430 };
export const ISLAND = { x: 2620, y: 2260, rx: 190, ry: 130 };
export const DOCK = { x: 1960, y: 2380 };

// Small deterministic PRNG so every visit (and every screenshot) sees the same vale.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function inLake(x, y) {
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  if (dx * dx + dy * dy >= 1) return false;
  const ix = (x - ISLAND.x) / ISLAND.rx, iy = (y - ISLAND.y) / ISLAND.ry;
  return ix * ix + iy * iy >= 1; // the island is dry land
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export function nearRoad(x, y, margin) {
  for (const road of ROADS)
    for (let i = 0; i < road.length - 1; i++)
      if (distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]) < margin) return true;
  return false;
}

// Biome by position: frosty north-east, pine forest west/north, golden fields south-east.
export function biomeAt(x, y) {
  if (inLake(x, y)) return 'water';
  if (y < 760 && x > 3300) return 'snow';
  if (x < 1750 && y < 1900) return 'pine';
  if (x > 2900 && y > 2650) return 'field';
  if (x > 3500 && y < 1600) return 'rock';
  return 'meadow';
}

const BUILDINGS = [
  // Lantern Village
  { x: 760, y: 2820, w: 150, h: 110, roof: '#a44a3f', label: 'Inn' },
  { x: 1080, y: 2840, w: 130, h: 100, roof: '#7a5a36', label: 'Bakery' },
  { x: 820, y: 3060, w: 140, h: 100, roof: '#5d7a52', label: 'Smithy' },
  { x: 1100, y: 3070, w: 120, h: 95, roof: '#8a6a9e', label: 'Stable' },
  { x: 920, y: 2680, w: 110, h: 90, roof: '#b5793a', label: 'Hall' },
  // Riverside Market stalls
  { x: 1930, y: 3080, w: 95, h: 70, roof: '#c46a4a', label: 'Stall' },
  { x: 2170, y: 3090, w: 95, h: 70, roof: '#4a7a8c', label: 'Stall' },
  { x: 2050, y: 3300, w: 110, h: 80, roof: '#7a8c4a', label: 'Store' },
  // Golden Windmill farm
  { x: 3260, y: 3300, w: 130, h: 95, roof: '#a44a3f', label: 'Barn' },
  { x: 3600, y: 3310, w: 115, h: 90, roof: '#7a5a36', label: 'Cottage' },
];

export function generateWorld(seed = 20261225) {
  const rnd = mulberry32(seed);
  const trees = [], rocks = [], flowers = [], grass = [], shards = [], herbs = [];

  for (let i = 0; i < 900; i++) {
    const x = 80 + rnd() * (WORLD.w - 160), y = 80 + rnd() * (WORLD.h - 160);
    const b = biomeAt(x, y);
    if (b === 'water' || nearRoad(x, y, 95)) continue;
    if (LANDMARKS.some((l) => dist(x, y, l.x, l.y) < 210)) continue;
    const density = b === 'pine' ? 0.92 : b === 'snow' ? 0.45 : b === 'field' ? 0.16 : 0.5;
    if (rnd() < density) trees.push({ x, y, s: 0.75 + rnd() * 0.8, hue: rnd(), pine: b === 'pine' || b === 'snow' || rnd() < 0.35, snow: b === 'snow' });
  }
  for (let i = 0; i < 260; i++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (inLake(x, y) || nearRoad(x, y, 70)) continue;
    rocks.push({ x, y, s: 0.5 + rnd() * 1.3, rot: rnd() * Math.PI, snow: biomeAt(x, y) === 'snow' });
  }
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h;
    if (inLake(x, y)) continue;
    (rnd() < 0.3 ? flowers : grass).push({ x, y, c: rnd(), s: 0.6 + rnd() * 0.9 });
  }
  // Ember shards reward leaving the road; a few sit on the island and the peaks.
  const shardSpots = [
    [520, 3400], [1500, 1500], [700, 700], [2400, 900], [3200, 600], [4300, 1600],
    [4800, 1200], [2620, 2140], [3800, 2800], [1500, 3400], [4600, 3000], [600, 1900],
  ];
  for (const [x, y] of shardSpots) shards.push({ x, y, taken: false, phase: rnd() * 6.28 });
  for (let i = 0; i < 14; i++) {
    const x = 200 + rnd() * (WORLD.w - 400), y = 200 + rnd() * (WORLD.h - 400);
    if (!inLake(x, y)) herbs.push({ x, y, taken: false, phase: rnd() * 6.28 });
  }

  const npcs = [
    { id: 'elder', name: 'Elder Maren', x: 960, y: 2780, home: [960, 2780], color: '#8a6a9e', role: 'elder' },
    { id: 'fisher', name: 'Fisher Tam', x: 1980, y: 2460, home: [1980, 2460], color: '#4a7a8c', role: 'fisher' },
    { id: 'smith', name: 'Smith Boro', x: 880, y: 3000, home: [880, 3000], color: '#a44a3f', role: 'smith' },
    { id: 'miller', name: 'Miller June', x: 3380, y: 3220, home: [3380, 3220], color: '#c9a227', role: 'miller' },
    { id: 'ranger', name: 'Ranger Wren', x: 1180, y: 1020, home: [1180, 1020], color: '#5d7a52', role: 'ranger' },
    { id: 'merchant', name: 'Merchant Sol', x: 2050, y: 3160, home: [2050, 3160], color: '#c46a4a', role: 'merchant' },
  ].map((n) => ({ ...n, tx: n.x, ty: n.y, wait: rnd() * 3, dir: 1, phase: rnd() * 6.28 }));

  // Shadow wisps guard the far beacons; the Warden wakes at the ruins.
  const wisps = [];
  const wispSpots = [
    [3980, 1180], [3880, 980], [4100, 1020], [4520, 620], [4720, 560],
    [2620, 2080], [1050, 760], [1220, 720], [3350, 2980], [3520, 3120],
  ];
  for (const [x, y] of wispSpots)
    wisps.push({ x, y, home: [x, y], hp: 3, maxHp: 3, phase: rnd() * 6.28, hurt: 0, alive: true, boss: false });
  wisps.push({ x: 3980, y: 1240, home: [3980, 1240], hp: 14, maxHp: 14, phase: 0, hurt: 0, alive: true, boss: true });

  return {
    trees, rocks, flowers, grass, shards, herbs, npcs, wisps,
    buildings: BUILDINGS.map((b) => ({ ...b })),
    beacons: BEACONS.map((b) => ({ ...b, lit: false })),
    horse: { x: 1160, y: 3140, dir: 1 },
    boat: { x: DOCK.x + 60, y: DOCK.y, dir: 1 },
  };
}

// Solid things the keeper cannot walk through (water is handled by boat state).
export function collides(world, x, y, r = 16) {
  if (x < 40 || y < 40 || x > WORLD.w - 40 || y > WORLD.h - 40) return true;
  for (const b of world.buildings)
    if (x > b.x - b.w / 2 - r && x < b.x + b.w / 2 + r && y > b.y - b.h / 2 - r && y < b.y + b.h / 2 + r) return true;
  for (const t of world.trees) if (dist(x, y, t.x, t.y) < 14 * t.s + r) return true;
  for (const rock of world.rocks) if (rock.s > 0.9 && dist(x, y, rock.x, rock.y) < 20 * rock.s + r) return true;
  return false;
}
