// Emberfall Vale — all drawing. Layered procedural art: textured terrain,
// cobbled roads, animated water, y-sorted detailed trees/buildings/characters,
// weather, day-night light, painterly HUD, minimap, map. No external assets.
import { WORLD, LANDMARKS, ROADS, LAKE, ISLAND, DOCK, clamp } from './world.js';

const TAU = Math.PI * 2;

// Deterministic position hash: detail is stable frame-to-frame (never shimmers).
function hash(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

function softPatch(ctx, x, y, rx, ry, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 10, x, y, rx);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; ellipse(ctx, x, y, rx, rx);
  ctx.restore();
}

// ---- terrain ---------------------------------------------------------------

function drawTerrain(ctx, cam, view, time) {
  // Meadow base with a gentle vertical tonal shift.
  const base = ctx.createLinearGradient(0, cam.y, 0, cam.y + view.h);
  base.addColorStop(0, '#5d9443'); base.addColorStop(0.55, '#4f8438'); base.addColorStop(1, '#41722e');
  ctx.fillStyle = base;
  ctx.fillRect(cam.x, cam.y, view.w, view.h);

  // Biome washes with feathered edges instead of hard ellipses.
  softPatch(ctx, 900, 900, 1500, 1100, '#416f3a', 0.9);
  softPatch(ctx, 4200, 350, 1500, 900, '#dfe9ef', 0.95);
  softPatch(ctx, 3900, 3200, 1900, 1100, '#c9a94e', 0.9);
  softPatch(ctx, 4200, 1100, 1300, 1100, '#9a8f7a', 0.8);
  softPatch(ctx, 800, 3200, 1600, 900, '#8ab868', 0.7);
  softPatch(ctx, 2500, 700, 1700, 800, '#679452', 0.75);
  softPatch(ctx, 1500, 2100, 1200, 900, '#82b062', 0.55);
  softPatch(ctx, 3300, 1900, 1100, 800, '#77a45a', 0.5);

  // Mown-meadow light bands drifting across the grass.
  ctx.save();
  ctx.beginPath(); ctx.rect(cam.x, cam.y, view.w, view.h); ctx.clip();
  ctx.translate(cam.x + view.w / 2, cam.y + view.h / 2); ctx.rotate(-0.42);
  for (let i = -8; i < 9; i++) {
    if (i % 2) continue;
    ctx.fillStyle = 'rgba(255,246,200,0.045)';
    ctx.fillRect(-view.w, i * 150, view.w * 2, 150);
  }
  ctx.restore();

  // Relief: broad hill shading (lit crest + shaded hollow) so plains read as
  // rolling ground, not a flat sheet. Seeded on a coarse grid, viewport only.
  const hill = 460;
  for (let gx = Math.floor(cam.x / hill) * hill - hill; gx < cam.x + view.w + hill; gx += hill) {
    for (let gy = Math.floor(cam.y / hill) * hill - hill; gy < cam.y + view.h + hill; gy += hill) {
      const h1 = hash(gx * 0.7, gy * 1.3);
      if (h1 < 0.3) continue;
      const cx = gx + h1 * hill, cy = gy + hash(gy, gx) * hill;
      softPatch(ctx, cx - 60, cy - 46, 300, 150, '#e8f2b0', 0.16);
      softPatch(ctx, cx + 90, cy + 70, 320, 160, '#2c5426', 0.20);
    }
  }
  // Flower drifts: dense colour washes in seeded patches, denser at the core.
  const driftCols = ['#e88ca0', '#f4d35e', '#ffffff', '#b48ce0'];
  for (let i = 0; i < 130; i++) {
    const cx = hash(i, 131) * WORLD.w, cy = hash(131, i) * WORLD.h;
    if (cx < cam.x - 190 || cx > cam.x + view.w + 190 || cy < cam.y - 130 || cy > cam.y + view.h + 130) continue;
    const col = driftCols[i % 4];
    for (let j = 0; j < 26; j++) {
      const a = hash(i * 31 + j, 7) * TAU, rr = Math.sqrt(hash(7, i * 31 + j));
      const x = cx + Math.cos(a) * rr * 165, y = cy + Math.sin(a) * rr * 82;
      ctx.globalAlpha = 0.35 + 0.6 * (1 - rr);
      ctx.fillStyle = col;
      ellipse(ctx, x, y, 3.1, 2.7);
      ctx.fillStyle = '#f7b731';
      ellipse(ctx, x, y, 1.2, 1.1);
    }
  }
  ctx.globalAlpha = 1;

  // Ground texture: seeded speckles, darker tufts and pale dry patches.
  const cell = 54;
  const x0 = Math.floor(cam.x / cell) * cell, y0 = Math.floor(cam.y / cell) * cell;
  for (let gx = x0; gx < cam.x + view.w + cell; gx += cell) {
    for (let gy = y0; gy < cam.y + view.h + cell; gy += cell) {
      const h1 = hash(gx, gy), h2 = hash(gy, gx * 1.7);
      const x = gx + h1 * cell, y = gy + h2 * cell;
      if (h1 < 0.34) {
        ctx.fillStyle = 'rgba(34,70,30,0.16)';
        ellipse(ctx, x, y, 11 + h2 * 15, 4.5 + h2 * 5);
      } else if (h1 < 0.55) {
        ctx.fillStyle = 'rgba(205,220,130,0.11)';
        ellipse(ctx, x, y, 12 + h2 * 16, 5 + h2 * 6);
      }
      if (h2 > 0.55) {
        ctx.strokeStyle = h1 > 0.5 ? 'rgba(58,105,48,0.5)' : 'rgba(130,170,88,0.5)';
        ctx.lineWidth = 1.7; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let b = -1; b <= 1; b++) {
          ctx.moveTo(x + b * 4, y);
          ctx.quadraticCurveTo(x + b * 6, y - 7, x + b * 9 + Math.sin(time * 1.6 + x * 0.05) * 1.6, y - 12 - h1 * 6);
        }
        ctx.stroke();
      }
    }
  }

  // Golden wheat rows with grain heads in the south-east fields.
  ctx.strokeStyle = 'rgba(146,110,32,0.32)'; ctx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const y = 2760 + i * 34;
    ctx.beginPath(); ctx.moveTo(3050, y); ctx.quadraticCurveTo(4000, y - 60, 5050, y + 30); ctx.stroke();
  }
  if (cam.x + view.w > 3000 && cam.y + view.h > 2700) {
    ctx.fillStyle = 'rgba(240,205,110,0.75)';
    for (let i = 0; i < 240; i++) {
      const x = 3080 + hash(i, 7) * 1950, y = 2740 + hash(7, i) * 900;
      if (x < cam.x - 10 || x > cam.x + view.w + 10 || y < cam.y - 10 || y > cam.y + view.h + 10) continue;
      ellipse(ctx, x, y + Math.sin(time * 1.8 + x * 0.02) * 2, 2.6, 4.6);
    }
  }
  // Snow sparkle, seeded by position.
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 110; i++) {
    const x = 3450 + ((i * 613) % 1650), y = 60 + ((i * 389) % 760);
    if (x > cam.x - 20 && x < cam.x + view.w + 20 && y > cam.y - 20 && y < cam.y + view.h + 20)
      ctx.fillRect(x, y, 3, 3);
  }
  // Rocky scree shading in the north-east.
  if (cam.x + view.w > 3500 && cam.y < 1700) {
    for (let i = 0; i < 90; i++) {
      const x = 3550 + hash(i, 21) * 1550, y = 250 + hash(21, i) * 1350;
      if (x < cam.x - 30 || x > cam.x + view.w + 30 || y < cam.y - 30 || y > cam.y + view.h + 30) continue;
      ctx.fillStyle = i % 2 ? 'rgba(110,100,84,0.35)' : 'rgba(180,168,146,0.35)';
      ellipse(ctx, x, y, 12 + hash(i, 3) * 22, 6 + hash(3, i) * 9);
    }
  }

  drawLake(ctx, cam, view, time);

  // Village + market plazas: worn cobblestone aprons.
  for (const [px, py, prx, pry] of [[920, 2930, 330, 250], [2050, 3170, 270, 190], [3420, 3180, 290, 200]]) {
    if (px + prx < cam.x || px - prx > cam.x + view.w || py + pry < cam.y || py - pry > cam.y + view.h) continue;
    softPatch(ctx, px, py, prx, pry, '#c8b088', 0.75);
    for (let i = 0; i < 130; i++) {
      const a = hash(i, px) * TAU, rr = Math.sqrt(hash(px, i));
      const x = px + Math.cos(a) * prx * rr * 0.92, y = py + Math.sin(a) * pry * rr * 0.92;
      ctx.fillStyle = i % 3 ? 'rgba(150,130,100,0.4)' : 'rgba(215,195,155,0.5)';
      ellipse(ctx, x, y, 9 + hash(i, 9) * 10, 5 + hash(9, i) * 5);
    }
  }
}

function drawLake(ctx, cam, view, time) {
  if (LAKE.x + LAKE.rx + 80 < cam.x || LAKE.x - LAKE.rx - 80 > cam.x + view.w ||
      LAKE.y + LAKE.ry + 80 < cam.y || LAKE.y - LAKE.ry - 80 > cam.y + view.h) return;
  // Sandy shore with a wet band and animated foam line.
  ctx.fillStyle = '#e0c896'; ellipse(ctx, LAKE.x, LAKE.y, LAKE.rx + 34, LAKE.ry + 28);
  ctx.fillStyle = '#cdb181'; ellipse(ctx, LAKE.x, LAKE.y, LAKE.rx + 14, LAKE.ry + 12);
  const grad = ctx.createRadialGradient(LAKE.x - 140, LAKE.y - 110, 60, LAKE.x, LAKE.y, LAKE.rx);
  grad.addColorStop(0, '#5da9c9'); grad.addColorStop(0.35, '#357fa8');
  grad.addColorStop(0.75, '#25688f'); grad.addColorStop(1, '#1d567b');
  ctx.fillStyle = grad; ellipse(ctx, LAKE.x, LAKE.y, LAKE.rx, LAKE.ry);
  // Depth shading toward the far shore.
  softPatch(ctx, LAKE.x + 120, LAKE.y + 130, LAKE.rx * 0.85, LAKE.ry * 0.8, '#1d4e6e', 0.5);
  softPatch(ctx, LAKE.x - 220, LAKE.y - 170, LAKE.rx * 0.55, LAKE.ry * 0.5, '#a8d8e8', 0.35);
  // Foam edge.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
  ctx.setLineDash([26, 18]); ctx.lineDashOffset = -time * 22;
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx - 4, LAKE.ry - 4, 0, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // Drifting wave arcs + sun glints.
  ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU + Math.sin(time * 0.4 + i) * 0.03;
    const rr = 0.3 + ((i * 37) % 60) / 100;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr, y = LAKE.y + Math.sin(a) * LAKE.ry * rr;
    ctx.beginPath(); ctx.arc(x, y, 15 + (i % 4) * 7, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,240,190,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = LAKE.x - 420 + hash(i, 31) * 640, y = LAKE.y - 280 + hash(31, i) * 480;
    const w = 14 + hash(i, 5) * 30, tw = 0.5 + 0.5 * Math.sin(time * 2.6 + i * 1.9);
    ctx.globalAlpha = 0.25 + tw * 0.55;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Sun-glitter path: a shimmering lane of broken reflections running down
  // the lake, plus wobbling reflection streaks under the island shore.
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    const y = LAKE.y - LAKE.ry * 0.72 + t * LAKE.ry * 1.5;
    const spread = 26 + t * 150;
    const x = LAKE.x - 150 + t * 90 + (hash(i, 61) - 0.5) * spread * 2;
    const w = 16 + hash(61, i) * 44 * (0.4 + t);
    const tw = 0.5 + 0.5 * Math.sin(time * 3.1 + i * 2.3);
    ctx.strokeStyle = `rgba(255,226,160,${0.10 + tw * 0.4})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
  }
  for (let i = 0; i < 30; i++) {
    const x = ISLAND.x - ISLAND.rx + 18 + hash(i, 67) * (ISLAND.rx * 2 - 36);
    const y = ISLAND.y + ISLAND.ry - 6 + hash(67, i) * 46;
    const w = 12 + hash(i, 3) * 30;
    ctx.strokeStyle = `rgba(190,225,205,${0.14 + 0.2 * Math.abs(Math.sin(time * 2.2 + i * 1.7))})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
  }
  // Lily pads with blossoms and shoreline reeds.
  for (let i = 0; i < 16; i++) {
    const a = hash(i, 41) * TAU, rr = 0.55 + hash(41, i) * 0.38;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr, y = LAKE.y + Math.sin(a) * LAKE.ry * rr;
    const ix = (x - ISLAND.x) / (ISLAND.rx + 30), iy = (y - ISLAND.y) / (ISLAND.ry + 30);
    if (ix * ix + iy * iy < 1) continue;
    ctx.fillStyle = '#4d8a52'; ellipse(ctx, x, y, 17, 10);
    ctx.fillStyle = '#5fa364'; ellipse(ctx, x - 3, y - 2, 12, 7);
    if (i % 3 === 0) { ctx.fillStyle = '#f2a7bb'; ellipse(ctx, x + 4, y - 4, 5, 4); }
  }
  ctx.strokeStyle = 'rgba(70,125,70,0.85)'; ctx.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + hash(i, 51) * 0.1;
    const x = LAKE.x + Math.cos(a) * (LAKE.rx + 8), y = LAKE.y + Math.sin(a) * (LAKE.ry + 8);
    const sway = Math.sin(time * 1.7 + i) * 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway, y - 20, x + sway * 1.8, y - 34 - hash(i, 2) * 16); ctx.stroke();
    if (i % 4 === 0) { ctx.fillStyle = '#8a6a48'; ellipse(ctx, x + sway * 1.8, y - 40 - hash(i, 2) * 16, 3.4, 8); }
  }
  // Island: sand rim, grass dome, a couple of pines and shore rocks.
  ctx.fillStyle = 'rgba(24,62,86,0.38)'; ellipse(ctx, ISLAND.x + 10, ISLAND.y + 18, ISLAND.rx + 8, ISLAND.ry + 6);
  ctx.fillStyle = '#e8d4a4'; ellipse(ctx, ISLAND.x, ISLAND.y, ISLAND.rx, ISLAND.ry);
  const ig = ctx.createRadialGradient(ISLAND.x - 40, ISLAND.y - 40, 20, ISLAND.x, ISLAND.y, ISLAND.rx);
  ig.addColorStop(0, '#82b45e'); ig.addColorStop(1, '#558544');
  ctx.fillStyle = ig; ellipse(ctx, ISLAND.x, ISLAND.y - 8, ISLAND.rx - 32, ISLAND.ry - 24);
  // Worn path from the landing to the beacon + shore rocks and wildflowers.
  ctx.strokeStyle = 'rgba(226,205,160,0.9)'; ctx.lineWidth = 24; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ISLAND.x - 150, ISLAND.y + 92);
  ctx.quadraticCurveTo(ISLAND.x - 54, ISLAND.y + 58, ISLAND.x - 8, ISLAND.y + 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,126,88,0.45)'; ctx.lineWidth = 3; ctx.setLineDash([3, 18]);
  ctx.beginPath(); ctx.moveTo(ISLAND.x - 150, ISLAND.y + 92);
  ctx.quadraticCurveTo(ISLAND.x - 54, ISLAND.y + 58, ISLAND.x - 8, ISLAND.y + 8); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 91) * TAU, x = ISLAND.x + Math.cos(a) * (ISLAND.rx - 34), y = ISLAND.y + Math.sin(a) * (ISLAND.ry - 28);
    ctx.fillStyle = i % 3 ? '#8f8a7d' : '#f2a7bb'; ellipse(ctx, x, y, i % 3 ? 13 : 4.5, i % 3 ? 8 : 4.5);
  }
  drawTree(ctx, { x: ISLAND.x - 105, y: ISLAND.y + 34, s: 0.95, pine: true, snow: false, hue: 0.3 }, time);
  drawTree(ctx, { x: ISLAND.x + 118, y: ISLAND.y + 44, s: 0.8, pine: false, snow: false, hue: 0.7 }, time);

  // Dock: posts, planks with grain, rope rail and a lantern post.
  ctx.fillStyle = 'rgba(30,60,80,0.35)'; ctx.fillRect(DOCK.x - 10, DOCK.y - 26, 158, 72);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#5d4630';
    ellipse(ctx, DOCK.x + 8 + i * 44, DOCK.y + 38, 8, 6);
    ctx.fillRect(DOCK.x + 3 + i * 44, DOCK.y + 8, 10, 32);
  }
  const plank = ctx.createLinearGradient(0, DOCK.y - 34, 0, DOCK.y + 34);
  plank.addColorStop(0, '#a37c52'); plank.addColorStop(1, '#7d5c3a');
  ctx.fillStyle = plank; ctx.fillRect(DOCK.x - 14, DOCK.y - 34, 152, 68);
  ctx.strokeStyle = 'rgba(60,40,20,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(DOCK.x + i * 22, DOCK.y - 34); ctx.lineTo(DOCK.x + i * 22, DOCK.y + 34); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,230,190,0.25)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(DOCK.x - 10, DOCK.y - 24 + i * 13); ctx.lineTo(DOCK.x + 134, DOCK.y - 24 + i * 13); ctx.stroke(); }
  ctx.strokeStyle = '#6d5236'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(DOCK.x + 128, DOCK.y - 30); ctx.lineTo(DOCK.x + 128, DOCK.y - 96); ctx.stroke();
  const lg = ctx.createRadialGradient(DOCK.x + 128, DOCK.y - 106, 2, DOCK.x + 128, DOCK.y - 106, 46);
  lg.addColorStop(0, 'rgba(255,205,110,0.8)'); lg.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = lg; ellipse(ctx, DOCK.x + 128, DOCK.y - 106, 46, 46);
  ctx.fillStyle = '#5d4630'; roundRect(ctx, DOCK.x + 119, DOCK.y - 118, 18, 24, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, DOCK.x + 123, DOCK.y - 114, 10, 16, 3); ctx.fill();
}

function roadPath(ctx, road) {
  ctx.beginPath(); ctx.moveTo(road[0][0], road[0][1]);
  for (let i = 1; i < road.length - 1; i++) {
    const mx = (road[i][0] + road[i + 1][0]) / 2, my = (road[i][1] + road[i + 1][1]) / 2;
    ctx.quadraticCurveTo(road[i][0], road[i][1], mx, my);
  }
  ctx.lineTo(road[road.length - 1][0], road[road.length - 1][1]);
}

function drawRoads(ctx, cam, view) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Soft shadow, worn edge, pale centre.
  for (const [width, color, dy] of [[66, 'rgba(52,66,34,0.42)', 7], [58, '#a98a5c', 0], [46, '#cbb181', 0], [29, '#dec69c', 0]]) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.save(); ctx.translate(0, dy);
    for (const road of ROADS) { roadPath(ctx, road); ctx.stroke(); }
    ctx.restore();
  }
  // Cobble speckle + wheel ruts along each segment (viewport only).
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.floor(len / 34);
      const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
      for (let s = 0; s <= steps; s++) {
        const t = s / (steps || 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        if (x < cam.x - 60 || x > cam.x + view.w + 60 || y < cam.y - 60 || y > cam.y + view.h + 60) continue;
        const h = hash(x, y);
        ctx.fillStyle = h > 0.5 ? 'rgba(150,126,88,0.45)' : 'rgba(238,222,182,0.5)';
        ellipse(ctx, x + nx * (h - 0.5) * 44, y + ny * (h - 0.5) * 44, 6 + h * 7, 4 + h * 4);
        if (s % 3 === 0) { // edge stones
          ctx.fillStyle = 'rgba(140,132,116,0.8)';
          ellipse(ctx, x + nx * 36, y + ny * 36, 6, 4.4);
          ellipse(ctx, x - nx * 36, y - ny * 36, 6, 4.4);
        }
      }
    }
  }
  ctx.strokeStyle = 'rgba(120,92,55,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([26, 30]);
  for (const road of ROADS) { roadPath(ctx, road); ctx.stroke(); }
  ctx.setLineDash([]);
}

// ---- flora & architecture ----------------------------------------------------

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.1 + t.x * 0.01 + t.y * 0.013) * 2.4 * t.s;
  // Cast shadow: a long tapered wedge raking to the lower-right, so trees
  // stand in sunlight instead of floating as stickers.
  ctx.fillStyle = 'rgba(20,40,18,0.30)';
  ctx.beginPath();
  ctx.moveTo(t.x - 12 * t.s, t.y + 2 * t.s);
  ctx.lineTo(t.x + 96 * t.s, t.y + 40 * t.s);
  ctx.quadraticCurveTo(t.x + 112 * t.s, t.y + 46 * t.s, t.x + 98 * t.s, t.y + 54 * t.s);
  ctx.lineTo(t.x + 14 * t.s, t.y + 10 * t.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(22,42,20,0.40)';
  ellipse(ctx, t.x + 20 * t.s, t.y + 9 * t.s, 40 * t.s, 12 * t.s);
  // Tapered trunk with roots and a branch or two.
  const trunk = ctx.createLinearGradient(t.x - 6 * t.s, 0, t.x + 6 * t.s, 0);
  trunk.addColorStop(0, '#5d4028'); trunk.addColorStop(0.5, '#7d5836'); trunk.addColorStop(1, '#4e3520');
  ctx.fillStyle = trunk;
  ctx.beginPath();
  ctx.moveTo(t.x - 7 * t.s, t.y + 4 * t.s);
  ctx.quadraticCurveTo(t.x - 4 * t.s, t.y - 24 * t.s, t.x - 3 * t.s, t.y - 44 * t.s);
  ctx.lineTo(t.x + 3 * t.s, t.y - 44 * t.s);
  ctx.quadraticCurveTo(t.x + 4 * t.s, t.y - 24 * t.s, t.x + 8 * t.s, t.y + 4 * t.s);
  ctx.quadraticCurveTo(t.x, t.y - 2 * t.s, t.x - 7 * t.s, t.y + 4 * t.s);
  ctx.fill();
  ctx.strokeStyle = '#5d4028'; ctx.lineWidth = 4.5 * t.s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(t.x, t.y - 34 * t.s);
  ctx.quadraticCurveTo(t.x - 16 * t.s, t.y - 48 * t.s, t.x - 24 * t.s, t.y - 58 * t.s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(t.x, t.y - 38 * t.s);
  ctx.quadraticCurveTo(t.x + 15 * t.s, t.y - 52 * t.s, t.x + 23 * t.s, t.y - 62 * t.s); ctx.stroke();

  if (t.pine) {
    const tiers = t.snow
      ? ['#33584a', '#3f6d5a', '#4c7f68', '#5d9276']
      : ['#24492e', '#2f5d3a', '#3a6e46', '#478354'];
    for (let i = 0; i < 4; i++) {
      const w = (48 - i * 10.5) * t.s, y = t.y - (16 + i * 27) * t.s;
      const lean = sway * (0.3 + i * 0.35);
      ctx.fillStyle = tiers[i];
      ctx.beginPath();
      ctx.moveTo(t.x - w + lean, y);
      // Jagged needle edge.
      for (let j = 1; j <= 4; j++) {
        const fx = -w + (2 * w * j) / 5;
        ctx.lineTo(t.x + fx + lean, y - (j % 2 ? 7 : 2) * t.s);
        ctx.lineTo(t.x + fx + w / 5 + lean, y + 3 * t.s);
      }
      ctx.lineTo(t.x + w + lean, y);
      ctx.lineTo(t.x + lean, y - 50 * t.s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,190,0.13)';
      ctx.beginPath();
      ctx.moveTo(t.x + lean, y - 50 * t.s);
      ctx.lineTo(t.x + w * 0.55 + lean, y - 8 * t.s);
      ctx.lineTo(t.x + lean, y - 8 * t.s);
      ctx.closePath(); ctx.fill();
      if (t.snow) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ellipse(ctx, t.x - w * 0.4 + lean, y - 14 * t.s, w * 0.34, 4.5 * t.s);
        ellipse(ctx, t.x + w * 0.35 + lean, y - 20 * t.s, w * 0.28, 4 * t.s);
      }
    }
    if (t.snow) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ellipse(ctx, t.x + sway * 1.4, t.y - 132 * t.s, 11 * t.s, 6 * t.s); }
  } else {
    // Layered canopy: dark under-mass, mid blobs, lit crown, fruit flecks.
    const warm = (t.hue || 0) > 0.82;
    const dark = warm ? '#6d4f22' : '#2d5528';
    const mid = warm ? '#9c702c' : '#3f7034';
    const lit = warm ? '#bf8f3a' : '#528a40';
    const hi = warm ? '#dcb45e' : '#79b45c';
    const blobs = [
      [0, -52, 40, dark], [-26, -40, 29, dark], [26, -42, 30, dark],
      [-16, -62, 30, mid], [18, -64, 31, mid], [0, -74, 32, mid],
      [-8, -84, 24, lit], [14, -80, 20, lit], [-20, -72, 17, lit],
    ];
    for (const [ox, oy, r, c] of blobs) {
      ctx.fillStyle = c;
      ellipse(ctx, t.x + ox * t.s + sway, t.y + oy * t.s, r * t.s, r * 0.86 * t.s);
    }
    ctx.fillStyle = hi;
    ellipse(ctx, t.x - 13 * t.s + sway, t.y - 88 * t.s, 15 * t.s, 10 * t.s);
    ellipse(ctx, t.x + 8 * t.s + sway, t.y - 96 * t.s, 10 * t.s, 7 * t.s);
    ctx.fillStyle = 'rgba(255,236,170,0.5)';
    ellipse(ctx, t.x - 18 * t.s + sway, t.y - 92 * t.s, 7 * t.s, 4.5 * t.s);
    if ((t.hue || 0) > 0.55 && (t.hue || 0) <= 0.82) {
      ctx.fillStyle = '#d9534a';
      for (let i = 0; i < 7; i++) {
        const a = hash(t.x + i, t.y) * TAU, rr = (14 + hash(t.y, t.x + i) * 24) * t.s;
        ellipse(ctx, t.x + Math.cos(a) * rr + sway, t.y - 64 * t.s + Math.sin(a) * rr * 0.7, 3 * t.s, 3 * t.s);
      }
    }
  }
}

function drawBush(ctx, x, y, s, hue) {
  ctx.fillStyle = 'rgba(28,48,24,0.25)'; ellipse(ctx, x + 6 * s, y + 4 * s, 24 * s, 7 * s);
  const cols = hue > 0.7 ? ['#5d7a3a', '#74944a', '#8cab5c'] : ['#3f7038', '#528a44', '#6aa355'];
  for (const [ox, oy, r, c] of [[-14, -8, 16, cols[0]], [14, -9, 17, cols[0]], [0, -16, 19, cols[1]], [-8, -20, 12, cols[2]]]) {
    ctx.fillStyle = c; ellipse(ctx, x + ox * s, y + oy * s, r * s, r * 0.8 * s);
  }
  ctx.fillStyle = '#e88ca0';
  for (let i = 0; i < 5; i++) ellipse(ctx, x + (hash(x + i, y) - 0.5) * 36 * s, y - (8 + hash(y, x + i) * 16) * s, 2.6 * s, 2.6 * s);
}

function drawBuilding(ctx, b, time) {
  const x = b.x - b.w / 2, y = b.y - b.h / 2;
  const seed = hash(b.x, b.y);
  // Cast shadow raking lower-right + worn earth apron.
  ctx.fillStyle = 'rgba(26,36,18,0.30)';
  ctx.beginPath();
  ctx.moveTo(x + 6, y + b.h);
  ctx.lineTo(x + b.w * 0.55, y - b.h * 0.46);
  ctx.lineTo(x + b.w + 118, y + b.h * 0.62);
  ctx.lineTo(x + b.w + 96, y + b.h + 34);
  ctx.lineTo(x + b.w * 0.4, y + b.h + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(32,30,16,0.38)';
  roundRect(ctx, x + 16, y + 20, b.w + 18, b.h + 10, 12); ctx.fill();
  softPatch(ctx, b.x, y + b.h + 8, b.w * 0.75, 30, '#c8b088', 0.5);
  // Stone foundation.
  ctx.fillStyle = '#8d8474'; roundRect(ctx, x - 3, y + b.h - 16, b.w + 6, 20, 5); ctx.fill();
  ctx.fillStyle = 'rgba(90,82,68,0.7)';
  for (let i = 0; i < Math.floor(b.w / 22); i++)
    ellipse(ctx, x + 12 + i * 22 + (seed * 8), y + b.h - 6, 9, 6);
  // Plaster wall with warm gradient and subtle stains.
  const wall = ctx.createLinearGradient(x, y, x + b.w, y + b.h);
  wall.addColorStop(0, '#f4e8d0'); wall.addColorStop(0.6, '#ead9ba'); wall.addColorStop(1, '#dcc49c');
  ctx.fillStyle = wall; roundRect(ctx, x, y, b.w, b.h, 6); ctx.fill();
  ctx.fillStyle = 'rgba(180,150,105,0.18)';
  ellipse(ctx, x + b.w * (0.25 + seed * 0.5), y + b.h * 0.72, 26, 13);
  // Timber framing.
  ctx.strokeStyle = 'rgba(107,74,47,0.85)'; ctx.lineWidth = 5;
  ctx.strokeRect(x + 3, y + 26, b.w - 6, b.h - 30);
  ctx.lineWidth = 4;
  for (const fx of [x + b.w * 0.3, x + b.w * 0.7]) {
    ctx.beginPath(); ctx.moveTo(fx, y + 28); ctx.lineTo(fx, y + b.h - 4); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(x + 4, y + b.h - 4); ctx.lineTo(x + b.w * 0.3, y + 30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + b.w - 4, y + b.h - 4); ctx.lineTo(x + b.w * 0.7, y + 30); ctx.stroke();
  // Chimney with drifting smoke (behind roof ridge).
  const chx = x + b.w * (seed > 0.5 ? 0.78 : 0.2);
  ctx.fillStyle = '#9a8a76'; ctx.fillRect(chx - 9, y - b.h * 0.52, 18, 42);
  ctx.fillStyle = '#7d6f5c'; ctx.fillRect(chx - 12, y - b.h * 0.52 - 6, 24, 8);
  for (let i = 0; i < 4; i++) {
    const ph = (time * 0.14 + i * 0.25 + seed) % 1;
    ctx.fillStyle = `rgba(245,245,248,${0.34 * (1 - ph)})`;
    ellipse(ctx, chx + ph * 34 + Math.sin(time + i * 2) * 4, y - b.h * 0.52 - 16 - ph * 58, 7 + ph * 15, 6 + ph * 11);
  }
  // Roof: two shaded slopes, tile rows, ridge beam, eave shadow.
  const roofTop = y - b.h * 0.46, eaveY = y + 20;
  ctx.fillStyle = 'rgba(60,40,25,0.35)';
  ctx.fillRect(x - 8, eaveY + 4, b.w + 16, 9);
  const roofPath = () => {
    ctx.beginPath();
    ctx.moveTo(x - 14, eaveY); ctx.lineTo(b.x, roofTop); ctx.lineTo(x + b.w + 14, eaveY);
    ctx.lineTo(x + b.w - 4, eaveY + 16); ctx.lineTo(x + 4, eaveY + 16); ctx.closePath();
  };
  ctx.fillStyle = b.roof; roofPath(); ctx.fill();
  ctx.save(); roofPath(); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.moveTo(x - 14, eaveY); ctx.lineTo(b.x, roofTop); ctx.lineTo(b.x, eaveY + 16); ctx.lineTo(x + 4, eaveY + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,235,200,0.24)';
  ctx.beginPath(); ctx.moveTo(b.x, roofTop); ctx.lineTo(x + b.w + 14, eaveY); ctx.lineTo(x + b.w - 4, eaveY + 16); ctx.lineTo(b.x, eaveY + 16); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,15,0.16)'; ctx.lineWidth = 1.7;
  for (let r = 0; r < 6; r++) {
    const ty = roofTop + 12 + r * ((eaveY - roofTop) / 5.2);
    ctx.beginPath(); ctx.moveTo(x - 16, ty); ctx.lineTo(x + b.w + 16, ty); ctx.stroke();
    for (let cx = x - 10 + (r % 2) * 11; cx < x + b.w + 12; cx += 22) {
      ctx.beginPath(); ctx.arc(cx, ty + 5, 10, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(70,45,28,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 14, eaveY); ctx.lineTo(b.x, roofTop); ctx.lineTo(x + b.w + 14, eaveY); ctx.stroke();
  ctx.fillStyle = '#6d4a30'; ellipse(ctx, b.x, roofTop + 2, 9, 5);
  // Round attic window.
  ctx.fillStyle = '#5d4630'; ellipse(ctx, b.x, y + 16, 11, 11);
  ctx.fillStyle = '#ffd98a'; ellipse(ctx, b.x, y + 16, 8, 8);
  ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(b.x - 8, y + 16); ctx.lineTo(b.x + 8, y + 16);
  ctx.moveTo(b.x, y + 8); ctx.lineTo(b.x, y + 24); ctx.stroke();
  // Door: arched planks, iron bands, knob, stone step, lantern beside it.
  const doorY = y + b.h - 48;
  ctx.fillStyle = '#8d8474'; roundRect(ctx, b.x - 20, y + b.h - 6, 40, 10, 4); ctx.fill();
  const doorG = ctx.createLinearGradient(b.x - 13, 0, b.x + 13, 0);
  doorG.addColorStop(0, '#5d4028'); doorG.addColorStop(0.5, '#7d5836'); doorG.addColorStop(1, '#4e3520');
  ctx.fillStyle = doorG; roundRect(ctx, b.x - 13, doorY, 26, 48, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(35,22,12,0.6)'; ctx.lineWidth = 1.8;
  for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(b.x + dx, doorY + 6); ctx.lineTo(b.x + dx, doorY + 46); ctx.stroke(); }
  ctx.fillStyle = '#3a3a42';
  ctx.fillRect(b.x - 13, doorY + 13, 26, 4); ctx.fillRect(b.x - 13, doorY + 33, 26, 4);
  ctx.fillStyle = '#e8c56a'; ellipse(ctx, b.x + 8, doorY + 26, 3, 3);
  const flick = 0.85 + Math.sin(time * 8 + b.x) * 0.15;
  const lg = ctx.createRadialGradient(b.x + 30, doorY + 12, 2, b.x + 30, doorY + 12, 40 * flick);
  lg.addColorStop(0, 'rgba(255,205,110,0.65)'); lg.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = lg; ellipse(ctx, b.x + 30, doorY + 12, 40 * flick, 40 * flick);
  ctx.strokeStyle = '#4e3520'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(b.x + 16, doorY - 4); ctx.lineTo(b.x + 30, doorY - 4); ctx.stroke();
  ctx.fillStyle = '#5d4630'; roundRect(ctx, b.x + 23, doorY - 2, 14, 20, 3); ctx.fill();
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, b.x + 26, doorY + 2, 8, 12, 2); ctx.fill();
  // Windows: frames, cross mullions, warm glass, flower boxes, shutters.
  for (const wx of [x + 16, x + b.w - 40]) {
    ctx.fillStyle = '#6d4a30'; roundRect(ctx, wx - 3, y + 40, 30, 34, 4); ctx.fill();
    const glass = ctx.createLinearGradient(wx, y + 42, wx + 24, y + 72);
    glass.addColorStop(0, '#ffe6a3'); glass.addColorStop(1, '#f0b45e');
    ctx.fillStyle = glass; roundRect(ctx, wx, y + 43, 24, 28, 3); ctx.fill();
    ctx.strokeStyle = '#6d4a30'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(wx + 12, y + 43); ctx.lineTo(wx + 12, y + 71);
    ctx.moveTo(wx, y + 57); ctx.lineTo(wx + 24, y + 57); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.moveTo(wx + 3, y + 68); ctx.lineTo(wx + 13, y + 45); ctx.lineTo(wx + 18, y + 45); ctx.lineTo(wx + 8, y + 68); ctx.closePath(); ctx.fill();
    ctx.fillStyle = b.roof;
    roundRect(ctx, wx - 13, y + 42, 9, 30, 3); ctx.fill();
    roundRect(ctx, wx + 28, y + 42, 9, 30, 3); ctx.fill();
    ctx.fillStyle = '#7d5836'; roundRect(ctx, wx - 2, y + 73, 28, 8, 3); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#e88ca0', '#f4d35e', '#d9534a'][i % 3];
      ellipse(ctx, wx + 3 + i * 5.5, y + 72, 3.2, 3.2);
    }
  }
  // Hanging sign + bushes at the corners.
  ctx.strokeStyle = '#4e3520'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 6, y + 34); ctx.lineTo(x - 16, y + 34); ctx.stroke();
  ctx.fillStyle = '#7d5836'; roundRect(ctx, x - 34, y + 38, 34, 22, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.7)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x - 31, y + 41, 28, 16, 3); ctx.stroke();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(b.label.slice(0, 6), x - 17, y + 53);
  drawBush(ctx, x - 8, y + b.h + 2, 0.9, seed);
  drawBush(ctx, x + b.w + 8, y + b.h + 2, 0.8, 1 - seed);
}

function stoneBricks(ctx, x, y, w, h, tone) {
  ctx.strokeStyle = tone; ctx.lineWidth = 1.6;
  for (let ry = y + 16; ry < y + h; ry += 22) {
    ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x + w, ry); ctx.stroke();
    for (let rx = x + ((ry / 22) % 2) * 16; rx < x + w; rx += 32) {
      ctx.beginPath(); ctx.moveTo(rx, ry - 22); ctx.lineTo(rx, ry); ctx.stroke();
    }
  }
}

function drawLandmark(ctx, l, time) {
  ctx.save(); ctx.translate(l.x, l.y);
  if (l.kind === 'tower') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 22, 12, 74, 22);
    const tg = ctx.createLinearGradient(-36, 0, 36, 0);
    tg.addColorStop(0, '#8d8069'); tg.addColorStop(0.45, '#a89a80'); tg.addColorStop(1, '#77694f');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(-38, 10); ctx.lineTo(-30, -192); ctx.lineTo(30, -192); ctx.lineTo(38, 10); ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-38, 10); ctx.lineTo(-30, -192); ctx.lineTo(30, -192); ctx.lineTo(38, 10); ctx.closePath(); ctx.clip();
    stoneBricks(ctx, -38, -192, 76, 202, 'rgba(80,70,52,0.45)');
    ctx.fillStyle = 'rgba(90,130,70,0.5)';
    ellipse(ctx, -26, -40, 12, 30); ellipse(ctx, 28, -96, 9, 24);
    ctx.restore();
    ctx.fillStyle = '#6d5a43';
    for (let i = 0; i < 5; i++) ctx.fillRect(-40 + i * 18, -216, 13, 26);
    ctx.fillRect(-42, -196, 84, 10);
    const rg = ctx.createLinearGradient(-48, -270, 48, -208);
    rg.addColorStop(0, '#8a3a30'); rg.addColorStop(0.55, '#b5543f'); rg.addColorStop(1, '#7d332a');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(-50, -210); ctx.lineTo(0, -274); ctx.lineTo(50, -210); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,20,0.4)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-50 + i * 12, -210 - i * 2); ctx.lineTo(0, -274 + i * 15); ctx.lineTo(50 - i * 12, -210 - i * 2); ctx.stroke();
    }
    // Banner + lit window + door.
    ctx.fillStyle = '#31556e'; ctx.fillRect(-13, -188, 26, 64);
    ctx.beginPath(); ctx.moveTo(-13, -124); ctx.lineTo(0, -112); ctx.lineTo(13, -124); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✦', 0, -156);
    ctx.fillStyle = '#5d4630'; roundRect(ctx, -10, -104, 20, 30, 9); ctx.fill();
    ctx.fillStyle = '#ffd98a'; roundRect(ctx, -7, -101, 14, 24, 7); ctx.fill();
    ctx.fillStyle = '#4e3520'; roundRect(ctx, -14, -48, 28, 58, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, 8); ctx.stroke();
  } else if (l.kind === 'windmill') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 24, 14, 82, 24);
    const wg = ctx.createLinearGradient(-44, 0, 44, 0);
    wg.addColorStop(0, '#d9c8a4'); wg.addColorStop(0.5, '#f0e2c4'); wg.addColorStop(1, '#c4ad84');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.moveTo(-44, 12); ctx.lineTo(-27, -172); ctx.lineTo(27, -172); ctx.lineTo(44, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,115,80,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const yy = -30 - i * 32, ww = 40 - i * 3.4;
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
    }
    ctx.fillStyle = '#8a3a30';
    ctx.beginPath(); ctx.moveTo(-38, -170); ctx.lineTo(0, -222); ctx.lineTo(38, -170); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,235,200,0.2)';
    ctx.beginPath(); ctx.moveTo(0, -222); ctx.lineTo(38, -170); ctx.lineTo(0, -170); ctx.closePath(); ctx.fill();
    const a = time * 0.45;
    for (let i = 0; i < 4; i++) {
      const ang = a + (i * Math.PI) / 2;
      const ex = Math.cos(ang) * 108, ey = -182 + Math.sin(ang) * 108;
      ctx.strokeStyle = '#6d4a30'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -182); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      const sg = ctx.createLinearGradient(-38, 0, 0, 0);
      sg.addColorStop(0, '#e8dcc0'); sg.addColorStop(1, '#faf2de');
      ctx.fillStyle = sg; ctx.fillRect(-40, -15, 40, 30);
      ctx.strokeStyle = 'rgba(140,115,80,0.6)'; ctx.lineWidth = 1.8;
      ctx.strokeRect(-40, -15, 40, 30);
      ctx.beginPath(); ctx.moveTo(-40, -5); ctx.lineTo(0, -5); ctx.moveTo(-40, 5); ctx.lineTo(0, 5); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#4e3520'; ellipse(ctx, 0, -182, 12, 12);
    ctx.fillStyle = '#e8c56a'; ellipse(ctx, 0, -182, 5, 5);
    ctx.fillStyle = '#5d4630'; roundRect(ctx, -10, -116, 20, 28, 9); ctx.fill();
    ctx.fillStyle = '#ffd98a'; roundRect(ctx, -7, -113, 14, 22, 7); ctx.fill();
    ctx.fillStyle = '#4e3520'; roundRect(ctx, -13, -46, 26, 58, 12); ctx.fill();
    // Grain sacks + cart wheel at the base.
    ctx.fillStyle = '#c9b083'; ellipse(ctx, 52, 2, 17, 12); ellipse(ctx, 68, 6, 14, 10);
    ctx.strokeStyle = '#6d4a30'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-56, -8, 19, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.beginPath(); ctx.moveTo(-56 - Math.cos(ang) * 18, -8 - Math.sin(ang) * 18);
      ctx.lineTo(-56 + Math.cos(ang) * 18, -8 + Math.sin(ang) * 18); ctx.stroke();
    }
  } else if (l.kind === 'ruins') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 14, 16, 168, 38);
    // Cracked flagstone floor.
    ctx.fillStyle = 'rgba(150,138,114,0.55)'; ellipse(ctx, 0, 8, 168, 42);
    for (let i = 0; i < 26; i++) {
      const x = (hash(i, 61) - 0.5) * 300, y = (hash(61, i) - 0.5) * 62 + 8;
      ctx.fillStyle = i % 2 ? 'rgba(120,108,86,0.5)' : 'rgba(185,172,146,0.5)';
      ellipse(ctx, x, y, 20, 8);
    }
    const cols = [[-128, 118], [-72, 178], [72, 152], [128, 94], [-18, 58], [26, 84]];
    for (const [cx, h] of cols) {
      const cg = ctx.createLinearGradient(cx - 18, 0, cx + 18, 0);
      cg.addColorStop(0, '#77694f'); cg.addColorStop(0.45, '#aa9c80'); cg.addColorStop(1, '#5f513d');
      ctx.fillStyle = cg; ctx.fillRect(cx - 21, -h, 42, h + 14);
      ctx.save(); ctx.beginPath(); ctx.rect(cx - 21, -h, 42, h + 14); ctx.clip();
      ctx.strokeStyle = 'rgba(80,70,52,0.5)'; ctx.lineWidth = 2;
      for (const fx of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(cx + fx, -h); ctx.lineTo(cx + fx, 14); ctx.stroke(); }
      for (let ry = -h + 26; ry < 10; ry += 30) { ctx.beginPath(); ctx.moveTo(cx - 21, ry); ctx.lineTo(cx + 21, ry); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(60,50,38,0.65)';
      ctx.beginPath(); ctx.moveTo(cx - 12, -h + 20); ctx.lineTo(cx + 2, -h + 58); ctx.lineTo(cx - 6, -h + 96); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#978a72'; ctx.fillRect(cx - 28, -h - 13, 56, 15);
      ctx.fillRect(cx - 26, 2, 52, 12);
      ctx.fillStyle = 'rgba(100,140,75,0.65)';
      ellipse(ctx, cx - 10, -h - 14, 15, 6); ellipse(ctx, cx + 14, -h * 0.55, 8, 16);
    }
    // Broken architrave with carved diamonds.
    ctx.fillStyle = 'rgba(40,34,22,0.35)'; ctx.fillRect(-146, -192, 304, 24);
    ctx.fillStyle = '#9a8a6e'; ctx.fillRect(-152, -204, 304, 24);
    ctx.fillStyle = 'rgba(255,240,210,0.25)'; ctx.fillRect(-152, -204, 304, 6);
    ctx.fillStyle = 'rgba(90,78,58,0.8)';
    for (let i = 0; i < 9; i++) {
      const dx = -128 + i * 32;
      ctx.beginPath(); ctx.moveTo(dx, -200); ctx.lineTo(dx + 8, -192); ctx.lineTo(dx, -184); ctx.lineTo(dx - 8, -192); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(80,120,60,0.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const vx = -138 + i * 44;
      ctx.beginPath(); ctx.moveTo(vx, -202);
      ctx.quadraticCurveTo(vx + 12, -146, vx - 4, -98 - (i % 3) * 24); ctx.stroke();
      ctx.fillStyle = '#6aa355';
      ellipse(ctx, vx + 6, -150 - (i % 3) * 18, 8, 5);
      ellipse(ctx, vx - 6, -122 - (i % 2) * 26, 7, 4.6);
    }
    // Fallen drum + ember glow in the cracks.
    ctx.fillStyle = '#9c8e74'; ellipse(ctx, -168, 10, 30, 17);
    ctx.fillStyle = '#b3a58a'; ellipse(ctx, -176, 6, 22, 14);
    const eg = ctx.createRadialGradient(0, -6, 4, 0, -6, 90);
    eg.addColorStop(0, `rgba(255,150,60,${0.3 + Math.sin(time * 2.2) * 0.1})`); eg.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = eg; ellipse(ctx, 0, -6, 90, 34);
  } else if (l.kind === 'shrine') {
    ctx.fillStyle = 'rgba(60,70,90,0.3)'; ellipse(ctx, 14, 14, 110, 28);
    const mg = ctx.createLinearGradient(-130, -190, 150, 20);
    mg.addColorStop(0, '#aebfd0'); mg.addColorStop(0.5, '#cfd9e2'); mg.addColorStop(1, '#93a8bc');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.moveTo(-132, 18); ctx.lineTo(-44, -156); ctx.lineTo(28, -74); ctx.lineTo(84, -198); ctx.lineTo(152, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,115,140,0.4)';
    ctx.beginPath(); ctx.moveTo(84, -198); ctx.lineTo(152, 18); ctx.lineTo(84, 18); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-44, -156); ctx.lineTo(28, -74); ctx.lineTo(-6, 18); ctx.lineTo(-60, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(54, -140); ctx.lineTo(84, -198); ctx.lineTo(114, -138); ctx.lineTo(94, -124); ctx.lineTo(74, -142); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-68, -116); ctx.lineTo(-44, -156); ctx.lineTo(-20, -114); ctx.lineTo(-36, -104); ctx.lineTo(-50, -120); ctx.closePath(); ctx.fill();
    // Torii-style shrine gate with hanging lanterns.
    ctx.fillStyle = '#6d3a48'; ctx.fillRect(-34, -60, 11, 76); ctx.fillRect(23, -60, 11, 76);
    ctx.fillStyle = '#8a3a30'; ctx.fillRect(-52, -78, 104, 13);
    ctx.beginPath(); ctx.moveTo(-64, -78); ctx.quadraticCurveTo(0, -112, 64, -78); ctx.lineTo(50, -66); ctx.quadraticCurveTo(0, -92, -50, -66); ctx.closePath(); ctx.fill();
    ctx.fillRect(-40, -52, 80, 8);
    for (const lx of [-40, 40]) {
      const sway = Math.sin(time * 1.9 + lx) * 3;
      ctx.strokeStyle = '#4e3520'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(lx, -66); ctx.lineTo(lx + sway, -50); ctx.stroke();
      const lg = ctx.createRadialGradient(lx + sway, -40, 2, lx + sway, -40, 30);
      lg.addColorStop(0, 'rgba(255,190,110,0.7)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = lg; ellipse(ctx, lx + sway, -40, 30, 30);
      ctx.fillStyle = '#c46a4a'; ellipse(ctx, lx + sway, -40, 10, 12);
      ctx.fillStyle = '#ffd98a'; ellipse(ctx, lx + sway, -40, 6, 8);
    }
    ctx.fillStyle = '#e8eef2'; ellipse(ctx, -70, 14, 44, 12); ellipse(ctx, 78, 16, 50, 13);
  } else if (l.kind === 'lake') {
    // The sunken bell: verdigris bronze dome with ribs and a ripple ring.
    const bg = ctx.createRadialGradient(132, 88, 8, 150, 122, 58);
    bg.addColorStop(0, '#c9a855'); bg.addColorStop(0.55, '#8a6a35'); bg.addColorStop(1, '#5d7a62');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(150, 122, 46, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(70,50,20,0.55)'; ctx.lineWidth = 3;
    for (const off of [-30, -15, 0, 15, 30]) {
      ctx.beginPath(); ctx.arc(150 + off * 0.4, 122, 46 - Math.abs(off) * 0.55, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    ctx.fillStyle = '#6d5527'; ctx.fillRect(100, 118, 100, 13);
    ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.fillRect(100, 118, 100, 4);
    ctx.fillStyle = '#5d7a62'; ellipse(ctx, 150, 74, 10, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(150, 136, 74 + Math.sin(time * 1.6) * 7, 17, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(150, 136, 96 + Math.sin(time * 1.6 + 1) * 8, 23, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawBeacon(ctx, b, time) {
  const flicker = 0.85 + Math.sin(time * 9 + b.x) * 0.15;
  ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, b.x + 12, b.y + 10, 48, 15);
  // Stepped stone base + tapered pillar with brick courses and a rune band.
  ctx.fillStyle = '#77694f'; roundRect(ctx, b.x - 36, b.y - 8, 72, 16, 5); ctx.fill();
  ctx.fillStyle = '#8d8069'; roundRect(ctx, b.x - 30, b.y - 20, 60, 14, 5); ctx.fill();
  const pg = ctx.createLinearGradient(b.x - 26, 0, b.x + 26, 0);
  pg.addColorStop(0, '#77694f'); pg.addColorStop(0.45, '#a89a80'); pg.addColorStop(1, '#6d5f4a');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.moveTo(b.x - 26, b.y - 16); ctx.lineTo(b.x - 14, b.y - 96); ctx.lineTo(b.x + 14, b.y - 96); ctx.lineTo(b.x + 26, b.y - 16); ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.moveTo(b.x - 26, b.y - 16); ctx.lineTo(b.x - 14, b.y - 96); ctx.lineTo(b.x + 14, b.y - 96); ctx.lineTo(b.x + 26, b.y - 16); ctx.closePath(); ctx.clip();
  stoneBricks(ctx, b.x - 26, b.y - 96, 52, 84, 'rgba(80,70,52,0.5)');
  ctx.restore();
  ctx.fillStyle = b.lit ? '#c98a3a' : '#5a4f3d';
  ctx.fillRect(b.x - 19, b.y - 62, 38, 12);
  ctx.fillStyle = b.lit ? '#ffe6a3' : 'rgba(255,230,180,0.35)';
  ctx.font = '700 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦ ✦ ✦', b.x, b.y - 52);
  // Iron brazier bowl on claw feet.
  ctx.fillStyle = '#3a3a42';
  ctx.beginPath(); ctx.moveTo(b.x - 26, b.y - 108); ctx.quadraticCurveTo(b.x, b.y - 82, b.x + 26, b.y - 108);
  ctx.lineTo(b.x + 20, b.y - 112); ctx.quadraticCurveTo(b.x, b.y - 92, b.x - 20, b.y - 112); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2c2c34'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const fx of [-16, 0, 16]) { ctx.beginPath(); ctx.moveTo(b.x + fx, b.y - 96); ctx.lineTo(b.x + fx * 1.25, b.y - 84); ctx.stroke(); }
  if (b.lit) {
    const glow = ctx.createRadialGradient(b.x, b.y - 130, 4, b.x, b.y - 130, 170 * flicker);
    glow.addColorStop(0, 'rgba(255,190,80,0.55)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow; ellipse(ctx, b.x, b.y - 130, 170 * flicker, 170 * flicker);
    // Logs + layered flame tongues.
    ctx.strokeStyle = '#4e3520'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(b.x - 14, b.y - 106); ctx.lineTo(b.x + 12, b.y - 112); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x + 14, b.y - 106); ctx.lineTo(b.x - 10, b.y - 113); ctx.stroke();
    for (const [w, h, c, ph] of [[19, 66, '#e06a2e', 0], [14, 56, '#ff9d3c', 2.1], [8, 42, '#ffe6a3', 4.2]]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(b.x - w, b.y - 106);
      ctx.quadraticCurveTo(b.x - w - 4, b.y - 106 - h * 0.55, b.x + Math.sin(time * 7 + ph + b.y) * 6, b.y - 106 - h * flicker);
      ctx.quadraticCurveTo(b.x + w + 4, b.y - 106 - h * 0.5, b.x + w, b.y - 106);
      ctx.quadraticCurveTo(b.x, b.y - 98, b.x - w, b.y - 106);
      ctx.fill();
    }
    // Rising embers.
    for (let i = 0; i < 10; i++) {
      const ph = (time * 0.35 + i * 0.13 + hash(b.x, i)) % 1;
      ctx.fillStyle = `rgba(255,${170 + Math.floor(ph * 60)},80,${0.9 * (1 - ph)})`;
      ellipse(ctx, b.x + Math.sin(time * 3 + i * 2.4) * (8 + ph * 22), b.y - 120 - ph * 110, 2.6 - ph * 1.2, 2.6 - ph * 1.2);
    }
    const beam = ctx.createLinearGradient(b.x, b.y - 170, b.x, b.y - 560);
    beam.addColorStop(0, 'rgba(255,200,100,0.22)'); beam.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(b.x - 12, b.y - 160); ctx.lineTo(b.x + 12, b.y - 160);
    ctx.lineTo(b.x + 30, b.y - 560); ctx.lineTo(b.x - 30, b.y - 560); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#2e2a24'; ellipse(ctx, b.x, b.y - 110, 17, 6);
    ctx.strokeStyle = 'rgba(200,200,210,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 116);
    ctx.quadraticCurveTo(b.x + Math.sin(time * 1.8 + b.x) * 10, b.y - 150, b.x + Math.sin(time * 1.3) * 16, b.y - 186);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,210,120,0.95)';
    ctx.font = '700 28px Georgia, serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(60,40,15,0.7)'; ctx.lineWidth = 4;
    const yy = b.y - 150 + Math.sin(time * 2.4) * 4;
    ctx.strokeText('!', b.x, yy); ctx.fillText('!', b.x, yy);
  }
}

function drawCharacter(ctx, x, y, opts) {
  const { color, dir = 1, walk = 0, lantern = false, hat = '#5a4632', scale = 1, hero = false } = opts;
  ctx.save(); ctx.translate(x, y);
  // Squash-and-stretch with the stride: body compresses on footfall,
  // stretches at the top of the bob — reads as alive even in a still frame.
  const squash = walk ? Math.sin(walk * 2) * 0.045 : 0;
  ctx.scale(dir * scale * (1 - squash * 0.6), scale * (1 + squash));
  ctx.fillStyle = 'rgba(28,42,24,0.34)';
  ellipse(ctx, 3, 5, 22 - Math.abs(Math.sin(walk)) * 3, 7.5);
  const bob = Math.abs(Math.sin(walk)) * 3.2;
  const legSwing = Math.sin(walk) * 10;
  // Legs with boots.
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -17 - bob); ctx.lineTo(legSwing - 2, -3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, -17 - bob); ctx.lineTo(-legSwing + 3, -3); ctx.stroke();
  ctx.fillStyle = '#3a2a1c';
  ellipse(ctx, legSwing + 1, -2, 6.5, 3.6);
  ellipse(ctx, -legSwing + 6, -2, 6.5, 3.6);
  // Cloak with shaded fold, hem trim and a satchel.
  const cg = ctx.createLinearGradient(-16, -54, 16, -10);
  cg.addColorStop(0, color); cg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-14, -13 - bob);
  ctx.quadraticCurveTo(-18, -44 - bob, -6, -52 - bob);
  ctx.quadraticCurveTo(0, -56 - bob, 7, -52 - bob);
  ctx.quadraticCurveTo(18, -44 - bob, 14, -13 - bob);
  ctx.quadraticCurveTo(7, -8 - bob, 0, -11 - bob);
  ctx.quadraticCurveTo(-7, -8 - bob, -14, -13 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = hero ? 'rgba(18,38,50,0.75)' : 'rgba(35,30,20,0.38)'; ctx.lineWidth = hero ? 2.6 : 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,160,0.55)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-13, -15 - bob); ctx.quadraticCurveTo(0, -9 - bob, 13, -15 - bob); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-5, -50 - bob); ctx.quadraticCurveTo(-8, -30 - bob, -6, -14 - bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -50 - bob); ctx.quadraticCurveTo(9, -30 - bob, 7, -14 - bob); ctx.stroke();
  // Belt + pouch + scarf.
  ctx.fillStyle = '#4e3520'; ctx.fillRect(-12, -30 - bob, 24, 6);
  ctx.fillStyle = '#e8c56a'; roundRect(ctx, -4, -30 - bob, 8, 6, 2); ctx.fill();
  ctx.fillStyle = '#8a6a48'; roundRect(ctx, -19, -27 - bob, 11, 13, 3); ctx.fill();
  ctx.fillStyle = '#6d5236'; roundRect(ctx, -19, -27 - bob, 11, 5, 2); ctx.fill();
  ctx.fillStyle = hero ? '#e0642e' : '#c46a4a';
  ctx.beginPath();
  ctx.moveTo(-9, -52 - bob); ctx.quadraticCurveTo(0, -46 - bob, 10, -52 - bob);
  ctx.lineTo(8, -44 - bob); ctx.quadraticCurveTo(0, -40 - bob, -7, -44 - bob); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6, -46 - bob); ctx.quadraticCurveTo(14, -36 - bob + Math.sin(walk * 1.4) * 2, 11, -28 - bob);
  ctx.lineTo(5, -30 - bob); ctx.quadraticCurveTo(7, -38 - bob, 2, -44 - bob); ctx.closePath(); ctx.fill();
  // Free arm swinging opposite the stride.
  ctx.strokeStyle = color; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-9, -46 - bob);
  ctx.lineTo(-14 + Math.sin(walk) * 6, -28 - bob); ctx.stroke();
  ctx.fillStyle = '#f0c49a'; ellipse(ctx, -14 + Math.sin(walk) * 6, -26 - bob, 4, 4);
  // Head: face, cheeks, hair fringe, eyes; hat with band.
  ctx.fillStyle = '#f2c79c'; ellipse(ctx, 0, -60 - bob, 11, 12);
  ctx.fillStyle = 'rgba(232,140,120,0.55)';
  ellipse(ctx, -6, -55 - bob, 3.4, 2.4); ellipse(ctx, 7, -55 - bob, 3.4, 2.4);
  ctx.fillStyle = '#5d4028';
  ctx.beginPath(); ctx.arc(0, -63 - bob, 11, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(5, -68 - bob, 0, -65 - bob);
  ctx.quadraticCurveTo(-5, -68 - bob, -11, -63 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33302a';
  ellipse(ctx, 4.5, -59 - bob, 1.9, 2.6);
  ctx.strokeStyle = 'rgba(120,70,50,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(4, -54.5 - bob, 3.4, 0.25, Math.PI * 0.75); ctx.stroke();
  ctx.fillStyle = hat;
  ellipse(ctx, 0, -69 - bob, 17, 5.4);
  ctx.beginPath(); ctx.moveTo(-10, -69 - bob); ctx.quadraticCurveTo(-4, -88 - bob, 3, -87 - bob);
  ctx.quadraticCurveTo(11, -86 - bob, 11, -69 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,160,0.75)'; ctx.fillRect(-10, -72.5 - bob, 21, 3.4);
  if (lantern) {
    // Staff arm + glowing lantern swinging against the stride, shedding embers.
    const swing = Math.sin(walk * 1.0 + 0.9) * (walk ? 5.5 : 1.6);
    ctx.save(); ctx.translate(22, -34 - bob); ctx.rotate(swing * 0.016); ctx.translate(-22, 34 + bob);
    ctx.strokeStyle = color; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(9, -46 - bob); ctx.lineTo(22, -34 - bob); ctx.stroke();
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(22, -34 - bob); ctx.lineTo(30 + swing, -26 - bob); ctx.stroke();
    ctx.translate(swing, Math.abs(swing) * 0.35);
    const flick = 0.92 + Math.sin(walk * 2.1) * 0.08;
    const glow = ctx.createRadialGradient(32, -16 - bob, 2, 32, -16 - bob, (hero ? 78 : 62) * flick);
    glow.addColorStop(0, 'rgba(255,210,120,0.8)'); glow.addColorStop(0.5, 'rgba(255,180,80,0.28)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow; ellipse(ctx, 32, -16 - bob, (hero ? 78 : 62) * flick, (hero ? 78 : 62) * flick);
    ctx.fillStyle = '#4e3a26'; roundRect(ctx, 23, -29 - bob, 18, 25, 4); ctx.fill();
    const glass = ctx.createRadialGradient(32, -16 - bob, 1, 32, -16 - bob, 11);
    glass.addColorStop(0, '#fff3c9'); glass.addColorStop(1, '#ffb84a');
    ctx.fillStyle = glass; roundRect(ctx, 27, -25 - bob, 10, 17, 3); ctx.fill();
    ctx.strokeStyle = '#4e3a26'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(32, -25 - bob); ctx.lineTo(32, -8 - bob); ctx.stroke();
    ctx.fillStyle = '#6d5236';
    ctx.beginPath(); ctx.moveTo(21, -29 - bob); ctx.lineTo(32, -37 - bob); ctx.lineTo(43, -29 - bob); ctx.closePath(); ctx.fill();
    // Ember motes rising off the lantern glass.
    for (let i = 0; i < 5; i++) {
      const ph = ((walk * 0.35 + i * 0.23) % 1 + 1) % 1;
      ctx.fillStyle = `rgba(255,${170 + i * 14},80,${0.65 * (1 - ph)})`;
      ellipse(ctx, 32 + Math.sin(ph * 9 + i * 2.1) * 7, -30 - bob - ph * 34, 2 - ph, 2 - ph);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawHorse(ctx, h, walk, time) {
  ctx.save(); ctx.translate(h.x, h.y); ctx.scale(h.dir * 1.09, 1.09);
  ctx.fillStyle = 'rgba(28,42,24,0.32)'; ellipse(ctx, 4, 10, 58, 14);
  const moving = Math.abs(Math.sin(walk)) > 0.02 && walk !== 0;
  // Far legs (darker), then body, then near legs.
  const leg = (lx, ph, tone) => {
    const swing = moving ? Math.sin(walk + ph) * 14 : 0;
    const lift = moving ? Math.max(0, Math.cos(walk + ph)) * 7 : 0;
    ctx.strokeStyle = tone; ctx.lineWidth = 8.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx, -30);
    ctx.quadraticCurveTo(lx + swing * 0.4, -14, lx + swing, 4 - lift); ctx.stroke();
    ctx.fillStyle = '#2e2118'; ellipse(ctx, lx + swing + 2, 6 - lift, 6, 3.6);
  };
  leg(-26, Math.PI, '#5d4230'); leg(30, 0, '#5d4230');
  const body = ctx.createLinearGradient(0, -72, 0, -16);
  body.addColorStop(0, '#966e45'); body.addColorStop(0.55, '#7d5638'); body.addColorStop(1, '#63422a');
  ctx.fillStyle = body; ellipse(ctx, 0, -44, 54, 26);
  ctx.fillStyle = 'rgba(255,230,190,0.22)'; ellipse(ctx, -8, -58, 38, 13);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ellipse(ctx, 2, -28, 42, 11);
  // Haunch and shoulder shading.
  ctx.strokeStyle = 'rgba(70,45,26,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-34, -44, 19, -0.9, 1.1); ctx.stroke();
  ctx.beginPath(); ctx.arc(36, -44, 17, 2.1, 4.1); ctx.stroke();
  leg(-36, 0, '#7d5638'); leg(40, Math.PI, '#7d5638');
  // Neck, head with blaze, ears, mane strands, tail.
  ctx.save(); ctx.translate(46, -58); ctx.rotate(-0.52);
  const neck = ctx.createLinearGradient(-13, 0, 13, 0);
  neck.addColorStop(0, '#7d5638'); neck.addColorStop(1, '#966e45');
  ctx.fillStyle = neck; roundRect(ctx, -13, -38, 27, 58, 12); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#7d5638';
  ctx.beginPath(); ctx.moveTo(50, -96); ctx.lineTo(92, -78); ctx.lineTo(90, -62); ctx.lineTo(52, -68); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2e4cc';
  ctx.beginPath(); ctx.moveTo(74, -84); ctx.lineTo(92, -78); ctx.lineTo(90, -66); ctx.lineTo(76, -70); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d4230'; ellipse(ctx, 86, -70, 4.4, 3.4);
  ctx.fillStyle = '#241a12'; ellipse(ctx, 64, -82, 3.4, 4);
  ctx.fillStyle = '#fff'; ellipse(ctx, 65, -83.5, 1.2, 1.4);
  ctx.fillStyle = '#63422a';
  ctx.beginPath(); ctx.moveTo(50, -94); ctx.lineTo(44, -110); ctx.lineTo(58, -100); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(60, -96); ctx.lineTo(58, -112); ctx.lineTo(70, -99); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d2a1a';
  for (let i = 0; i < 5; i++) {
    const mx = 56 - i * 7, my = -100 + i * 10;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx - 16, my + 8 + Math.sin(time * 3 + i) * 2, mx - 12, my + 26);
    ctx.quadraticCurveTo(mx - 2, my + 16, mx + 4, my + 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#3d2a1a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-52, -58);
  ctx.quadraticCurveTo(-76, -34 + Math.sin(time * 3.2) * 6, -66, 0); ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-52, -58);
  ctx.quadraticCurveTo(-66, -30 + Math.cos(time * 2.7) * 5, -56, 4); ctx.stroke();
  // Bridle, reins, saddle with blanket and stirrup.
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(58, -92); ctx.lineTo(84, -66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(84, -66); ctx.quadraticCurveTo(40, -52, 6, -66); ctx.stroke();
  ctx.fillStyle = '#a44a3f'; roundRect(ctx, -24, -74, 48, 27, 7); ctx.fill();
  ctx.fillStyle = '#c46a4a'; roundRect(ctx, -24, -74, 48, 9, 6); ctx.fill();
  ctx.strokeStyle = '#e8c56a'; ctx.lineWidth = 2.4;
  ctx.strokeRect(-20, -70, 40, 19);
  ctx.fillStyle = '#5d4028'; roundRect(ctx, -16, -80, 34, 15, 7); ctx.fill();
  ctx.fillStyle = '#7d5836'; roundRect(ctx, -16, -80, 34, 6, 5); ctx.fill();
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(2, -66); ctx.lineTo(2, -40); ctx.stroke();
  ctx.strokeRect(-4, -42, 13, 10);
  ctx.restore();
}

function drawBoat(ctx, boat, time) {
  ctx.save(); ctx.translate(boat.x, boat.y + Math.sin(time * 1.8) * 2.5); ctx.scale(boat.dir * 1.3, 1.3);
  // Wake + hull reflection.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(-8, 18, 82, 16, 0, 0.15, Math.PI - 0.15); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(-16, 24, 104, 20, 0, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = 'rgba(30,70,95,0.35)'; ellipse(ctx, 0, 20, 72, 13);
  // Broken mirror reflection: hull + sail smeared downward in wobbling bands.
  for (let i = 0; i < 9; i++) {
    const ry = 30 + i * 7, wob = Math.sin(time * 2.6 + i * 1.8) * (3 + i * 1.6);
    const shrink = 1 - i * 0.075;
    ctx.fillStyle = `rgba(120,84,50,${0.20 - i * 0.02})`;
    ellipse(ctx, wob, ry, 66 * shrink, 4.6);
    if (i < 6) {
      ctx.fillStyle = `rgba(240,226,196,${0.16 - i * 0.022})`;
      ellipse(ctx, 16 + wob * 1.3, ry + 3, 26 * shrink, 3.8);
    }
    ctx.fillStyle = `rgba(255,205,120,${0.30 - i * 0.032})`;
    ellipse(ctx, 72 + wob * 1.6, ry + 2, 7 * shrink + 2, 3);
  }
  const hull = ctx.createLinearGradient(0, -14, 0, 24);
  hull.addColorStop(0, '#966e45'); hull.addColorStop(1, '#5d4028');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-76, -8); ctx.quadraticCurveTo(-70, 14, -44, 24);
  ctx.lineTo(46, 24); ctx.quadraticCurveTo(72, 12, 78, -10);
  ctx.quadraticCurveTo(40, -2, 0, -2); ctx.quadraticCurveTo(-44, -2, -76, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(45,30,16,0.55)'; ctx.lineWidth = 2;
  for (const yy of [4, 12, 19]) {
    ctx.beginPath(); ctx.moveTo(-68 + yy, yy); ctx.quadraticCurveTo(0, yy + 5, 68 - yy, yy - 2); ctx.stroke();
  }
  ctx.fillStyle = '#a37c52'; roundRect(ctx, -78, -16, 158, 11, 5); ctx.fill();
  ctx.fillStyle = '#c9b083'; ctx.fillRect(-34, -13, 26, 7); ctx.fillRect(14, -13, 26, 7);
  // Mast, seamed sail with ember emblem, pennant, bow lantern.
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -92); ctx.stroke();
  const sail = ctx.createLinearGradient(0, -92, 56, -20);
  sail.addColorStop(0, '#faf2de'); sail.addColorStop(1, '#e2d2ae');
  ctx.fillStyle = sail;
  ctx.beginPath(); ctx.moveTo(4, -90);
  ctx.quadraticCurveTo(58 + Math.sin(time * 2.2) * 3, -60, 4, -20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,125,85,0.55)'; ctx.lineWidth = 1.8;
  for (const t of [0.3, 0.55, 0.8]) {
    ctx.beginPath(); ctx.moveTo(4, -90 + 70 * t);
    ctx.quadraticCurveTo(4 + 40 * Math.sin(t * Math.PI), -90 + 70 * t + 4, 4 + 44 * Math.sin(t * Math.PI) * 0.4, -90 + 70 * t + 10);
    ctx.stroke();
  }
  ctx.fillStyle = '#c46a2e'; ctx.font = '700 26px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦', 24, -48);
  ctx.fillStyle = '#c46a4a';
  ctx.beginPath(); ctx.moveTo(0, -92);
  ctx.quadraticCurveTo(16, -90 + Math.sin(time * 6) * 3, 30, -84 + Math.sin(time * 6 + 1) * 3);
  ctx.quadraticCurveTo(15, -80, 0, -78); ctx.closePath(); ctx.fill();
  const lg = ctx.createRadialGradient(72, -26, 2, 72, -26, 36);
  lg.addColorStop(0, 'rgba(255,210,120,0.85)'); lg.addColorStop(1, 'rgba(255,210,120,0)');
  ctx.fillStyle = lg; ellipse(ctx, 72, -26, 36, 36);
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(66, -12); ctx.lineTo(72, -34); ctx.stroke();
  ctx.fillStyle = '#4e3a26'; roundRect(ctx, 65, -34, 14, 18, 3); ctx.fill();
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, 68, -31, 8, 12, 2); ctx.fill();
  // Coiled rope + barrel.
  ctx.strokeStyle = '#c9b083'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-52, -8, 9, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(-52, -8, 5, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#7d5836'; roundRect(ctx, -70, -26, 18, 20, 5); ctx.fill();
  ctx.fillStyle = '#3a3a42'; ctx.fillRect(-70, -20, 18, 3); ctx.fillRect(-70, -11, 18, 3);
  ctx.restore();
}

function drawWisp(ctx, w, time) {
  if (!w.alive) return;
  const s = w.boss ? 1.68 : 1;
  const bob = Math.sin(time * 2.6 + w.phase) * 7;
  ctx.save(); ctx.translate(w.x, w.y + bob); ctx.scale(s, s);
  const glow = ctx.createRadialGradient(0, -26, 4, 0, -26, 66);
  glow.addColorStop(0, w.hurt > 0 ? 'rgba(255,120,90,0.7)' : 'rgba(140,105,235,0.55)');
  glow.addColorStop(1, 'rgba(120,90,220,0)');
  ctx.fillStyle = glow; ellipse(ctx, 0, -26, 66, 66);
  const body = ctx.createLinearGradient(0, -56, 0, 12);
  body.addColorStop(0, w.hurt > 0 ? '#a85a7a' : '#463a6e');
  body.addColorStop(1, w.hurt > 0 ? '#6d3a52' : '#211a3d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-21, 8);
  ctx.quadraticCurveTo(-28, -36, 0, -55);
  ctx.quadraticCurveTo(28, -36, 21, 8);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(16 - i * 10.5, -7 + Math.sin(time * 7 + i * 1.7 + w.phase) * 5, 10.5 - i * 10.5, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(190,165,255,0.35)';
  ellipse(ctx, -8, -42, 9, 13);
  // Hollow glowing eyes + wailing mouth.
  for (const ex of [-8, 8]) {
    const eg = ctx.createRadialGradient(ex, -35, 1, ex, -35, 9);
    eg.addColorStop(0, 'rgba(255,225,150,0.95)'); eg.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = eg; ellipse(ctx, ex, -35, 9, 10);
    ctx.fillStyle = '#ffe6a3'; ellipse(ctx, ex, -35, 3.6, 5.4);
  }
  ctx.fillStyle = 'rgba(20,14,36,0.85)'; ellipse(ctx, 0, -20, 5, 8);
  // Claw wisps at the sides.
  ctx.strokeStyle = w.hurt > 0 ? '#8a4a6a' : '#453a68'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 18, -26);
    ctx.quadraticCurveTo(side * 34, -20 + Math.sin(time * 4 + side) * 4, side * 38, -8 + Math.cos(time * 5) * 4);
    ctx.stroke();
  }
  ctx.restore();
  if (w.hp < w.maxHp) {
    const bw = w.boss ? 116 : 50;
    ctx.fillStyle = 'rgba(20,16,30,0.7)'; roundRect(ctx, w.x - bw / 2, w.y - 82 * s, bw, 9, 4.5); ctx.fill();
    const hg = ctx.createLinearGradient(w.x - bw / 2, 0, w.x + bw / 2, 0);
    hg.addColorStop(0, '#e05a4a'); hg.addColorStop(1, '#f08a4a');
    ctx.fillStyle = hg; roundRect(ctx, w.x - bw / 2 + 1.5, w.y - 82 * s + 1.5, (bw - 3) * (w.hp / w.maxHp), 6, 3); ctx.fill();
  }
}

// ---- world assembly ----------------------------------------------------------

export function drawWorld(ctx, state, view) {
  const { world, player, cam, time } = state;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTerrain(ctx, cam, view, time);
  drawRoads(ctx, cam, view);

  // Fences + lamp posts along the village green and market (pure decoration).
  drawVillageDressing(ctx, cam, view, time);

  // Ground detail inside the viewport only: grass blades and flower clusters.
  for (const g of world.grass) {
    if (g.x < cam.x - 30 || g.x > cam.x + view.w + 30 || g.y < cam.y - 30 || g.y > cam.y + view.h + 30) continue;
    ctx.strokeStyle = g.c < 0.5 ? 'rgba(58,105,48,0.6)' : 'rgba(130,170,88,0.6)';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    const sway = Math.sin(time * 1.8 + g.x * 0.04) * 1.8;
    ctx.beginPath();
    for (let b = -1; b <= 1; b++) {
      ctx.moveTo(g.x + b * 3.4, g.y);
      ctx.quadraticCurveTo(g.x + b * 5, g.y - 7 * g.s, g.x + b * 8 * g.s + sway, g.y - 12 * g.s);
    }
    ctx.stroke();
  }
  const petal = ['#e88ca0', '#f4d35e', '#ffffff', '#b48ce0', '#f08a5e'];
  for (const f of world.flowers) {
    if (f.x < cam.x - 30 || f.x > cam.x + view.w + 30 || f.y < cam.y - 30 || f.y > cam.y + view.h + 30) continue;
    ctx.strokeStyle = 'rgba(70,125,60,0.8)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(f.x, f.y + 5); ctx.lineTo(f.x, f.y - 2); ctx.stroke();
    ctx.fillStyle = petal[Math.floor(f.c * 5) % 5];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * TAU;
      ellipse(ctx, f.x + Math.cos(a) * 3.6 * f.s, f.y - 4 + Math.sin(a) * 3.6 * f.s, 3 * f.s, 3 * f.s);
    }
    ctx.fillStyle = '#f7b731'; ellipse(ctx, f.x, f.y - 4, 2.2 * f.s, 2.2 * f.s);
  }

  // Collectibles.
  for (const s of world.shards) {
    if (s.taken) continue;
    const bob = Math.sin(time * 2.4 + s.phase) * 6;
    const glow = ctx.createRadialGradient(s.x, s.y - 24 + bob, 2, s.x, s.y - 24 + bob, 46);
    glow.addColorStop(0, 'rgba(255,175,75,0.7)'); glow.addColorStop(1, 'rgba(255,175,75,0)');
    ctx.fillStyle = glow; ellipse(ctx, s.x, s.y - 24 + bob, 46, 46);
    ctx.fillStyle = 'rgba(60,45,25,0.3)'; ellipse(ctx, s.x, s.y + 4, 15, 5);
    ctx.save(); ctx.translate(s.x, s.y - 24 + bob); ctx.rotate(Math.sin(time * 1.8 + s.phase) * 0.25);
    const cg = ctx.createLinearGradient(-11, -19, 11, 19);
    cg.addColorStop(0, '#ffd98a'); cg.addColorStop(0.5, '#ff9d3c'); cg.addColorStop(1, '#d96a2e');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(11, 0); ctx.lineTo(0, 19); ctx.lineTo(-11, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(6, -2); ctx.lineTo(0, 4); ctx.lineTo(-6, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const h of world.herbs) {
    if (h.taken) continue;
    const glow = ctx.createRadialGradient(h.x, h.y - 16, 2, h.x, h.y - 16, 34);
    glow.addColorStop(0, 'rgba(168,224,99,0.4)'); glow.addColorStop(1, 'rgba(168,224,99,0)');
    ctx.fillStyle = glow; ellipse(ctx, h.x, h.y - 16, 34, 34);
    ctx.strokeStyle = '#3f7d4a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(h.x, h.y);
      ctx.quadraticCurveTo(h.x + i * 8, h.y - 15, h.x + i * 12, h.y - 26 + Math.abs(i) * 4); ctx.stroke();
      ctx.fillStyle = '#7fc46a';
      ellipse(ctx, h.x + i * 12, h.y - 27 + Math.abs(i) * 4, 5.4, 4);
    }
    ctx.fillStyle = '#d8f7a8'; ellipse(ctx, h.x, h.y - 30, 5, 5);
  }

  // Fireflies: drifting points of light with halos and trails.
  for (const f of world.fireflies || []) {
    if (f.taken) continue;
    if (f.x < cam.x - 90 || f.x > cam.x + view.w + 90 || f.y < cam.y - 90 || f.y > cam.y + view.h + 90) continue;
    for (let i = 0; i < 7; i++) {
      const ph = time * 0.9 + f.phase + i * 1.13;
      const x = f.x + Math.sin(ph * 1.7) * 34 + Math.cos(ph * 0.6) * 16;
      const y = f.y - 34 + Math.sin(ph * 2.3) * 20;
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(time * 2.6 + i * 1.9 + f.phase));
      const g = ctx.createRadialGradient(x, y, 1, x, y, 21 * pulse);
      g.addColorStop(0, `rgba(255,240,170,${0.85 * pulse})`);
      g.addColorStop(0.4, `rgba(255,214,110,${0.35 * pulse})`);
      g.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = g; ellipse(ctx, x, y, 21 * pulse, 21 * pulse);
      ctx.fillStyle = '#fff6c9'; ellipse(ctx, x, y, 2.4, 2.4);
    }
  }

  // Y-sorted solid layer.
  const layer = [];
  for (const t of world.trees) if (t.x > cam.x - 140 && t.x < cam.x + view.w + 140 && t.y > cam.y - 200 && t.y < cam.y + view.h + 90) layer.push({ y: t.y, fn: () => drawTree(ctx, t, time) });
  for (const r of world.rocks) if (r.x > cam.x - 100 && r.x < cam.x + view.w + 100 && r.y > cam.y - 100 && r.y < cam.y + view.h + 100) layer.push({
    y: r.y, fn: () => {
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot);
      ctx.fillStyle = 'rgba(40,40,35,0.28)'; ellipse(ctx, 9, 10, 34 * r.s, 11 * r.s);
      const rg = ctx.createLinearGradient(-28 * r.s, -26 * r.s, 28 * r.s, 10 * r.s);
      if (r.snow) { rg.addColorStop(0, '#e6edf2'); rg.addColorStop(1, '#aebfca'); }
      else { rg.addColorStop(0, '#a89e8a'); rg.addColorStop(0.55, '#8f8a7d'); rg.addColorStop(1, '#6d675a'); }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-30 * r.s, 7 * r.s); ctx.lineTo(-16 * r.s, -21 * r.s); ctx.lineTo(9 * r.s, -28 * r.s);
      ctx.lineTo(30 * r.s, -5 * r.s); ctx.lineTo(19 * r.s, 10 * r.s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.moveTo(-16 * r.s, -21 * r.s); ctx.lineTo(9 * r.s, -28 * r.s); ctx.lineTo(3 * r.s, -7 * r.s); ctx.lineTo(-8 * r.s, -5 * r.s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,64,54,0.55)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-4 * r.s, -24 * r.s); ctx.lineTo(2 * r.s, -8 * r.s); ctx.lineTo(-3 * r.s, 6 * r.s); ctx.stroke();
      if (!r.snow) { ctx.fillStyle = 'rgba(100,140,75,0.6)'; ellipse(ctx, -14 * r.s, -12 * r.s, 10 * r.s, 6 * r.s); }
      ctx.restore();
    },
  });
  for (const b of world.buildings) layer.push({ y: b.y + b.h / 2, fn: () => drawBuilding(ctx, b, time) });
  for (const l of LANDMARKS) if (l.kind !== 'village' && l.kind !== 'market') layer.push({ y: l.y + 14, fn: () => drawLandmark(ctx, l, time) });
  for (const b of world.beacons) layer.push({ y: b.y + 8, fn: () => drawBeacon(ctx, b, time) });
  if (player.mode !== 'horse') layer.push({ y: world.horse.y, fn: () => drawHorse(ctx, world.horse, 0, time) });
  if (player.mode !== 'boat') layer.push({ y: world.boat.y, fn: () => drawBoat(ctx, world.boat, time) });
  for (const n of world.npcs) layer.push({
    y: n.y, fn: () => {
      drawCharacter(ctx, n.x, n.y, { color: n.color, dir: n.dir, walk: n.moving ? time * 9 + n.phase : 0, hat: '#6d5a43', scale: 1.02 });
      ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(n.name).width;
      ctx.fillStyle = 'rgba(24,30,40,0.55)';
      roundRect(ctx, n.x - tw / 2 - 8, n.y - 106, tw + 16, 20, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,235,0.97)';
      ctx.fillText(n.name, n.x, n.y - 92);
      if (n.questMark) {
        ctx.fillStyle = '#ffd94a'; ctx.font = '700 32px Georgia, serif';
        ctx.strokeStyle = 'rgba(90,60,10,0.75)'; ctx.lineWidth = 4;
        const qy = n.y - 122 + Math.sin(time * 3) * 4;
        ctx.strokeText(n.questMark, n.x, qy); ctx.fillText(n.questMark, n.x, qy);
      }
    },
  });
  for (const s of world.shrines || []) layer.push({
    y: s.y, fn: () => {
      ctx.fillStyle = 'rgba(30,40,24,0.35)'; ellipse(ctx, s.x + 10, s.y + 8, 46, 14);
      const glow = ctx.createRadialGradient(s.x, s.y - 52, 4, s.x, s.y - 52, 92);
      glow.addColorStop(0, 'rgba(255,224,150,0.55)'); glow.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = glow; ellipse(ctx, s.x, s.y - 52, 92, 92);
      ctx.fillStyle = '#8d8474'; roundRect(ctx, s.x - 34, s.y - 14, 68, 18, 5); ctx.fill();
      ctx.fillStyle = '#a89e8a'; roundRect(ctx, s.x - 26, s.y - 30, 52, 18, 5); ctx.fill();
      for (const px of [-20, 20]) {
        ctx.fillStyle = '#9a8f7a'; roundRect(ctx, s.x + px - 6, s.y - 92, 12, 64, 4); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fillRect(s.x + px - 6, s.y - 92, 4, 64);
      }
      ctx.fillStyle = '#6d5a43';
      ctx.beginPath(); ctx.moveTo(s.x - 42, s.y - 88); ctx.lineTo(s.x, s.y - 122); ctx.lineTo(s.x + 42, s.y - 88);
      ctx.lineTo(s.x + 34, s.y - 78); ctx.lineTo(s.x - 34, s.y - 78); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c46a4a';
      ctx.beginPath(); ctx.moveTo(s.x - 42, s.y - 88); ctx.lineTo(s.x, s.y - 122); ctx.lineTo(s.x + 42, s.y - 88);
      ctx.lineTo(s.x + 30, s.y - 88); ctx.lineTo(s.x, s.y - 112); ctx.lineTo(s.x - 30, s.y - 88); ctx.closePath(); ctx.fill();
      const fl = 1 + Math.sin(time * 6 + s.x) * 0.14;
      const fg2 = ctx.createRadialGradient(s.x, s.y - 52, 2, s.x, s.y - 52, 30 * fl);
      fg2.addColorStop(0, '#fff3c9'); fg2.addColorStop(0.5, '#ffb84a'); fg2.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = fg2; ellipse(ctx, s.x, s.y - 52, 30 * fl, 36 * fl);
      ctx.fillStyle = '#5d4630'; roundRect(ctx, s.x - 13, s.y - 44, 26, 14, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 44 + Math.sin(time * 2.4) * 4, 14, 0, 0, TAU); ctx.stroke();
    },
  });
  for (const a of world.animals || []) layer.push({
    y: a.y, fn: () => {
      const hop = a.moving ? Math.abs(Math.sin(time * (a.kind === 'rabbit' ? 13 : 8) + a.phase)) : 0;
      ctx.save(); ctx.translate(a.x, a.y - (a.kind === 'bird' ? 90 + Math.sin(time * 2 + a.phase) * 14 : hop * (a.kind === 'rabbit' ? 13 : 5)));
      ctx.scale(a.dir, 1);
      if (a.kind === 'bird') {
        const flap = Math.sin(time * 11 + a.phase) * 13;
        ctx.fillStyle = 'rgba(30,40,50,0.18)'; ellipse(ctx, 0, 96, 20, 6);
        ctx.strokeStyle = '#3d4a5a'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-3, 0); ctx.quadraticCurveTo(-20, -8 - flap, -32, -2 - flap); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(3, 0); ctx.quadraticCurveTo(18, -9 - flap, 30, -3 - flap); ctx.stroke();
        ctx.fillStyle = '#5a6d82'; ellipse(ctx, 0, 0, 13, 7.5);
        ctx.fillStyle = '#e8eef4'; ellipse(ctx, 3, 2.5, 8, 4.4);
        ctx.fillStyle = '#3d4a5a'; ellipse(ctx, 12, -3, 6, 5.4);
        ctx.fillStyle = '#f0a03c';
        ctx.beginPath(); ctx.moveTo(17, -4); ctx.lineTo(25, -2); ctx.lineTo(17, 0); ctx.closePath(); ctx.fill();
      } else if (a.kind === 'deer') {
        ctx.fillStyle = 'rgba(28,42,24,0.3)'; ellipse(ctx, 2, 6, 40, 10);
        ctx.strokeStyle = '#7d5a3c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        for (const [lx, ph] of [[-22, 0], [-14, 3.1], [20, 3.1], [28, 0]]) {
          const sw = a.moving ? Math.sin(time * 8 + a.phase + ph) * 11 : 0;
          ctx.beginPath(); ctx.moveTo(lx, -24); ctx.lineTo(lx + sw, 4); ctx.stroke();
        }
        const bg = ctx.createLinearGradient(0, -56, 0, -18);
        bg.addColorStop(0, '#b58554'); bg.addColorStop(1, '#8a623c');
        ctx.fillStyle = bg; ellipse(ctx, 0, -38, 40, 20);
        ctx.fillStyle = 'rgba(255,246,230,0.75)';
        for (let i = 0; i < 6; i++) ellipse(ctx, -24 + hash(i, a.phase) * 44, -46 + hash(a.phase, i) * 16, 3.6, 2.8);
        ctx.strokeStyle = '#9a6f45'; ctx.lineWidth = 13;
        ctx.beginPath(); ctx.moveTo(32, -46); ctx.lineTo(48, -68); ctx.stroke();
        ctx.fillStyle = '#a87a4e'; ellipse(ctx, 54, -70, 13, 8.5);
        ctx.fillStyle = '#3a2a1c'; ellipse(ctx, 65, -68, 3.4, 3);
        ctx.fillStyle = '#241a12'; ellipse(ctx, 52, -73, 2.6, 3.2);
        ctx.strokeStyle = '#6d5236'; ctx.lineWidth = 3.4;
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(46 + s * 4, -78);
          ctx.quadraticCurveTo(40 + s * 8, -96, 32 + s * 12, -102);
          ctx.moveTo(42 + s * 6, -90); ctx.lineTo(34 + s * 10, -94);
          ctx.moveTo(38 + s * 9, -97); ctx.lineTo(32 + s * 14, -98);
          ctx.stroke();
        }
        ctx.fillStyle = '#f2e8d8'; ellipse(ctx, -40, -44, 7, 9);
      } else {
        ctx.fillStyle = 'rgba(28,42,24,0.28)'; ellipse(ctx, 0, 5, 19, 6);
        const bg = ctx.createLinearGradient(0, -26, 0, 0);
        bg.addColorStop(0, '#c9b8a4'); bg.addColorStop(1, '#9a8874');
        ctx.fillStyle = bg; ellipse(ctx, 0, -13, 19, 13);
        ctx.fillStyle = '#f4eee4'; ellipse(ctx, -17, -17, 6.5, 6.5);
        ctx.fillStyle = '#b8a48c'; ellipse(ctx, 15, -20, 10, 9);
        for (const ex of [11, 18]) {
          ctx.save(); ctx.translate(ex, -27); ctx.rotate(-0.25 + hop * 0.3);
          ctx.fillStyle = '#b8a48c'; ellipse(ctx, 0, -11, 4.2, 13);
          ctx.fillStyle = '#e8b8c4'; ellipse(ctx, 0, -11, 2.1, 9);
          ctx.restore();
        }
        ctx.fillStyle = '#241a12'; ellipse(ctx, 19, -21, 2.2, 2.8);
        ctx.fillStyle = '#e88ca0'; ellipse(ctx, 24, -18, 2.2, 1.8);
      }
      ctx.restore();
    },
  });
  for (const w of world.wisps) layer.push({ y: w.y, fn: () => drawWisp(ctx, w, time) });
  layer.push({
    y: player.y, fn: () => {
      if (player.mode === 'horse') {
        drawHorse(ctx, { x: player.x, y: player.y, dir: player.dir }, player.walk, time);
        drawCharacter(ctx, player.x - player.dir * 2, player.y - 48, { color: '#1f4d66', dir: player.dir, walk: 0, lantern: true, scale: 1.14, hero: true });
      } else if (player.mode === 'boat') {
        drawBoat(ctx, { x: player.x, y: player.y, dir: player.dir }, time);
        drawCharacter(ctx, player.x - player.dir * 22, player.y - 16, { color: '#1f4d66', dir: player.dir, walk: 0, lantern: true, scale: 0.94, hero: true });
      } else {
        // Warm ground ring keeps the keeper readable against grass and roads.
        ctx.strokeStyle = 'rgba(255,205,105,0.75)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(player.x, player.y + 5, 30, 11, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(player.x, player.y + 5, 37, 14, 0, 0, TAU); ctx.stroke();
        drawCharacter(ctx, player.x, player.y, { color: '#1f4d66', dir: player.dir, walk: player.moving ? player.walk : 0, lantern: true, scale: 1.18, hero: true });
      }
      if (player.slash > 0) {
        ctx.save(); ctx.translate(player.x, player.y - 42); ctx.rotate(player.aim);
        ctx.strokeStyle = `rgba(255,240,200,${clamp(player.slash * 3.2, 0, 0.85)})`; ctx.lineWidth = 10; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 76, -0.95, 0.95); ctx.stroke();
        ctx.strokeStyle = `rgba(255,170,70,${clamp(player.slash * 2.6, 0, 0.7)})`; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(0, 0, 90, -0.75, 0.75); ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${clamp(player.slash * 3.6, 0, 0.9)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 66, -0.8, 0.8); ctx.stroke();
        ctx.restore();
      }
    },
  });
  layer.sort((a, b) => a.y - b.y);
  for (const item of layer) item.fn();

  // Dynamic light: the keeper's lantern (and flare) casts real-time shadows
  // from nearby trees and buildings — shadow wedges project away from the
  // light source, lengthening and fading with distance, like a 2D ray trace.
  {
    const lx = player.x + player.dir * 34, ly = player.y - 30;
    const flareBoost = player.flareT > 0 ? player.flareT / 0.55 : 0;
    const lightR = 340 + flareBoost * 320;
    const castShadow = (ox, oy, ow, oh) => {
      const dx = ox - lx, dy = oy - ly;
      const d = Math.hypot(dx, dy);
      if (d < 26 || d > lightR) return;
      const ux = dx / d, uy = dy / d;
      const len = clamp((lightR - d) * 0.85, 30, 300) * (oh / 90);
      const px2 = -uy * ow * 0.5, py2 = ux * ow * 0.28;
      const fade = clamp(1 - d / lightR, 0, 1) * (0.16 + flareBoost * 0.3);
      const g = ctx.createLinearGradient(ox, oy, ox + ux * len, oy + uy * len);
      g.addColorStop(0, `rgba(16,24,34,${fade})`);
      g.addColorStop(1, 'rgba(16,24,34,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox + px2, oy + py2);
      ctx.lineTo(ox + ux * len + px2 * 1.7, oy + uy * len + py2 * 1.7);
      ctx.lineTo(ox + ux * len - px2 * 1.7, oy + uy * len - py2 * 1.7);
      ctx.lineTo(ox - px2, oy - py2);
      ctx.closePath(); ctx.fill();
    };
    for (const t of world.trees)
      if (t.x > cam.x - 160 && t.x < cam.x + view.w + 160 && t.y > cam.y - 160 && t.y < cam.y + view.h + 160)
        castShadow(t.x, t.y - 30 * t.s, 52 * t.s, 110 * t.s);
    for (const b of world.buildings) castShadow(b.x, b.y - 10, b.w * 0.9, b.h * 1.5);
    for (const n of world.npcs) castShadow(n.x, n.y - 26, 30, 84);
    // Additive light pool around the lantern, blooming during a flare.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pool = ctx.createRadialGradient(lx, ly, 8, lx, ly, lightR);
    pool.addColorStop(0, `rgba(255,205,110,${0.13 + flareBoost * 0.22})`);
    pool.addColorStop(0.45, `rgba(255,180,90,${0.05 + flareBoost * 0.1})`);
    pool.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = pool; ellipse(ctx, lx, ly, lightR, lightR * 0.82);
    // Lit beacons throw their own pools and a rising light column.
    for (const b of world.beacons) {
      if (!b.lit) continue;
      if (b.x < cam.x - 420 || b.x > cam.x + view.w + 420 || b.y < cam.y - 520 || b.y > cam.y + view.h + 420) continue;
      const bg2 = ctx.createRadialGradient(b.x, b.y - 90, 10, b.x, b.y - 90, 380);
      bg2.addColorStop(0, 'rgba(255,190,100,0.30)');
      bg2.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = bg2; ellipse(ctx, b.x, b.y - 90, 380, 330);
      const col = ctx.createLinearGradient(b.x, b.y - 130, b.x, b.y - 560);
      col.addColorStop(0, 'rgba(255,214,140,0.34)');
      col.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(b.x - 17, b.y - 130); ctx.lineTo(b.x + 17, b.y - 130);
      ctx.lineTo(b.x + 46, b.y - 560); ctx.lineTo(b.x - 46, b.y - 560);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Flare shockwave rings.
    if (player.flareT > 0) {
      const t = 1 - player.flareT / 0.55;
      for (let i = 0; i < 3; i++) {
        const rr = (t * 250 - i * 42);
        if (rr <= 0) continue;
        ctx.strokeStyle = `rgba(255,${215 - i * 30},130,${(1 - t) * (0.8 - i * 0.22)})`;
        ctx.lineWidth = 7 - i * 1.8;
        ctx.beginPath(); ctx.ellipse(player.x, player.y - 30, rr, rr * 0.72, 0, 0, TAU); ctx.stroke();
      }
    }
  }

  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ellipse(ctx, p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Objective route: glowing dotted golden trail with a pulsing marker.
  if (state.objective && state.screen === 'play') {
    ctx.strokeStyle = 'rgba(255,190,70,0.35)'; ctx.lineWidth = 9; ctx.setLineDash([2, 22]); ctx.lineCap = 'round';
    ctx.lineDashOffset = -time * 70;
    ctx.beginPath(); ctx.moveTo(player.x, player.y - 8); ctx.lineTo(state.objective.x, state.objective.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,130,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(player.x, player.y - 8); ctx.lineTo(state.objective.x, state.objective.y); ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 1 + Math.sin(time * 4) * 0.18;
    ctx.strokeStyle = 'rgba(255,215,110,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(state.objective.x, state.objective.y, 30 * pulse, 13 * pulse, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();

  drawAtmosphere(ctx, state, view);
}

// Lamp posts, fences, crates and bunting that dress the settlements.
function drawVillageDressing(ctx, cam, view, time) {
  const lamps = [[700, 2920], [1140, 2920], [920, 3140], [1880, 3180], [2220, 3180], [3260, 3180], [3580, 3180], [1960, 2520]];
  for (const [lx, ly] of lamps) {
    if (lx < cam.x - 80 || lx > cam.x + view.w + 80 || ly < cam.y - 160 || ly > cam.y + view.h + 80) continue;
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, lx + 6, ly + 4, 20, 7);
    ctx.strokeStyle = '#4e3a26'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 74); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(lx, ly - 74); ctx.quadraticCurveTo(lx + 14, ly - 82, lx + 20, ly - 72); ctx.stroke();
    const flick = 0.88 + Math.sin(time * 7 + lx) * 0.12;
    const g = ctx.createRadialGradient(lx + 20, ly - 60, 2, lx + 20, ly - 60, 54 * flick);
    g.addColorStop(0, 'rgba(255,210,120,0.75)'); g.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = g; ellipse(ctx, lx + 20, ly - 60, 54 * flick, 54 * flick);
    ctx.fillStyle = '#4e3a26'; roundRect(ctx, lx + 12, ly - 72, 16, 22, 3); ctx.fill();
    ctx.fillStyle = '#ffd98a'; roundRect(ctx, lx + 15.5, ly - 68, 9, 14, 2); ctx.fill();
  }
  // Picket fences around cottage gardens.
  const fences = [[640, 3160, 760, 3160], [1060, 3200, 1200, 3200], [3180, 3420, 3340, 3420], [1900, 2960, 2020, 2960]];
  ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const [ax, ay, bx, by] of fences) {
    if (bx < cam.x - 60 || ax > cam.x + view.w + 60 || ay < cam.y - 60 || ay > cam.y + view.h + 60) continue;
    ctx.beginPath(); ctx.moveTo(ax, ay - 14); ctx.lineTo(bx, by - 14);
    ctx.moveTo(ax, ay - 26); ctx.lineTo(bx, by - 26); ctx.stroke();
    ctx.fillStyle = '#9a7a52';
    for (let fx = ax; fx <= bx; fx += 22) {
      ctx.beginPath();
      ctx.moveTo(fx - 4, ay); ctx.lineTo(fx - 4, ay - 32); ctx.lineTo(fx, ay - 39); ctx.lineTo(fx + 4, ay - 32); ctx.lineTo(fx + 4, ay);
      ctx.closePath(); ctx.fill();
    }
  }
  // Market crates, barrels and a striped awning stall canopy.
  const crates = [[1860, 3220], [1892, 3232], [2246, 3226], [2046, 3020]];
  for (const [cx, cy] of crates) {
    if (cx < cam.x - 60 || cx > cam.x + view.w + 60 || cy < cam.y - 60 || cy > cam.y + view.h + 60) continue;
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, cx + 4, cy + 16, 24, 7);
    ctx.fillStyle = '#a37c52'; roundRect(ctx, cx - 17, cy - 16, 34, 32, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,38,0.8)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(cx - 17, cy - 16, 34, 32);
    ctx.beginPath(); ctx.moveTo(cx - 17, cy - 16); ctx.lineTo(cx + 17, cy + 16);
    ctx.moveTo(cx + 17, cy - 16); ctx.lineTo(cx - 17, cy + 16); ctx.stroke();
    ctx.fillStyle = '#d9534a';
    for (let i = 0; i < 4; i++) ellipse(ctx, cx - 10 + i * 7, cy - 19, 4.4, 4.4);
  }
  // Bunting strung across the village green.
  if (920 > cam.x - 400 && 920 < cam.x + view.w + 400 && 2760 > cam.y - 200 && 2760 < cam.y + view.h + 200) {
    const cols = ['#c46a4a', '#e8c56a', '#5d8a52', '#4a7a8c', '#b48ce0'];
    for (const [ax, ay, bx, by] of [[700, 2740, 1140, 2740], [760, 2620, 1080, 2620]]) {
      ctx.strokeStyle = 'rgba(80,60,40,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2, ay + 56, bx, by); ctx.stroke();
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const x = ax + (bx - ax) * t, y = ay + Math.sin(t * Math.PI) * 40;
        const flap = Math.sin(time * 3 + i * 1.3) * 2.4;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + flap, y + 20); ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawAtmosphere(ctx, state, view) {
  const { time, dayT, weather } = state;
  // Warm sunlight wash from the upper-left + drifting cloud shadows.
  const sun = ctx.createRadialGradient(view.w * 0.18, -view.h * 0.25, 60, view.w * 0.18, -view.h * 0.25, view.w * 1.05);
  sun.addColorStop(0, 'rgba(255,236,190,0.27)'); sun.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, view.w, view.h);
  // Volumetric god rays slanting from the upper-left, slowly breathing.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const rx = view.w * (0.02 + i * 0.17) + Math.sin(time * 0.14 + i * 1.9) * 26;
    const rw = 60 + (i % 3) * 46;
    const rg = ctx.createLinearGradient(rx, 0, rx + view.h * 0.55, view.h);
    const a = 0.028 + 0.02 * (0.5 + 0.5 * Math.sin(time * 0.35 + i * 2.4));
    rg.addColorStop(0, `rgba(255,232,175,${a})`);
    rg.addColorStop(1, 'rgba(255,232,175,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(rx, -30); ctx.lineTo(rx + rw, -30);
    ctx.lineTo(rx + rw + view.h * 0.55, view.h + 30);
    ctx.lineTo(rx + view.h * 0.55, view.h + 30);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 613 + time * (16 + i * 5)) % (view.w + 700)) - 350;
    const cy = ((i * 389) % Math.max(1, view.h)) + Math.sin(time * 0.11 + i * 2) * 30;
    softPatch(ctx, cx, cy, 330, 120, 'rgba(40,60,45,1)', 0.10);
  }
  // Floating pollen / ember motes in daylight.
  for (let i = 0; i < 34; i++) {
    const x = ((i * 397 + time * (12 + (i % 5) * 4)) % (view.w + 60)) - 30;
    const y = ((i * 281) % Math.max(1, view.h)) + Math.sin(time * 0.9 + i * 1.7) * 18;
    ctx.fillStyle = `rgba(255,240,200,${0.16 + 0.2 * Math.abs(Math.sin(time * 1.4 + i))})`;
    ellipse(ctx, x, y, 2.1, 2.1);
  }

  const night = clamp(1 - Math.sin(dayT * Math.PI) * 1.6, 0, 0.62);
  if (night > 0.02) {
    ctx.fillStyle = `rgba(18,24,58,${night})`;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.fillStyle = `rgba(255,255,255,${night * 1.2})`;
    for (let i = 0; i < 110; i++) {
      const x = (i * 977) % view.w, y = (i * 613) % Math.max(1, Math.floor(view.h * 0.7));
      ctx.fillRect(x, y, i % 5 === 0 ? 2.6 : 1.6, i % 5 === 0 ? 2.6 : 1.6);
    }
    for (let i = 0; i < 26; i++) {
      const x = ((i * 431 + time * (14 + (i % 5) * 4)) % (view.w + 80)) - 40;
      const y = view.h * 0.45 + ((i * 271) % Math.max(1, Math.floor(view.h * 0.5))) + Math.sin(time * 1.7 + i * 2.1) * 16;
      ctx.fillStyle = `rgba(255,230,140,${0.35 + 0.4 * Math.abs(Math.sin(time * 2 + i))})`;
      ellipse(ctx, x, y, 2.6, 2.6);
    }
  }
  const dusk = clamp(1 - Math.abs(dayT - 0.5) * 3.4, 0, 1) * clamp(Math.abs(dayT - 0.5) * 4 - 0.6, 0, 0.22);
  if (dusk > 0.01) { ctx.fillStyle = `rgba(255,140,70,${dusk})`; ctx.fillRect(0, 0, view.w, view.h); }

  if (weather === 'rain') {
    ctx.fillStyle = 'rgba(50,70,100,0.16)'; ctx.fillRect(0, 0, view.w, view.h);
    ctx.strokeStyle = 'rgba(190,220,255,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 170; i++) {
      const x = (i * 733 + time * 520) % (view.w + 120) - 60;
      const y = (i * 389 + time * 980) % (view.h + 60) - 30;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,240,255,0.35)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i++) {
      const x = (i * 521 + time * 90) % view.w, y = (i * 337) % Math.max(1, view.h);
      const rr = 4 + ((time * 26 + i * 7) % 13);
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.38, 0, 0, TAU); ctx.stroke();
    }
  }
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,16,22,0.44)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
  // Foreground depth layer: soft out-of-focus canopy masses framing the
  // corners (parallax with the camera), so the world sits behind a near
  // plane instead of ending at the screen edge.
  const px = (state.cam.x * 0.22) % 180, py = (state.cam.y * 0.22) % 140;
  const fg = (cx, cy, r, tone) => {
    for (let i = 0; i < 9; i++) {
      const a = hash(cx + i * 13, cy) * TAU, rr = hash(cy, cx + i * 7) * r;
      const x = cx + Math.cos(a) * rr * 1.25, y = cy + Math.sin(a) * rr * 0.72;
      const rad = r * (0.42 + hash(i, cx) * 0.4);
      const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
      g.addColorStop(0, tone); g.addColorStop(1, 'rgba(16,34,20,0)');
      ctx.fillStyle = g; ellipse(ctx, x, y, rad, rad * 0.78);
    }
  };
  fg(-70 - px * 0.4, view.h + 56 - py * 0.3, 190, 'rgba(18,40,22,0.62)');
  fg(view.w + 76 - px * 0.4, view.h + 64 - py * 0.3, 205, 'rgba(16,38,24,0.58)');
  fg(view.w + 96 - px * 0.3, -74 - py * 0.25, 165, 'rgba(20,42,24,0.5)');
  fg(-96 - px * 0.3, -84 - py * 0.25, 150, 'rgba(22,44,24,0.46)');
  // A few near leaves drifting past, larger and softer than pollen.
  for (let i = 0; i < 7; i++) {
    const x = ((i * 571 + time * (26 + i * 6)) % (view.w + 160)) - 80;
    const y = ((i * 347) % Math.max(1, view.h)) + Math.sin(time * 0.8 + i * 2.3) * 34;
    ctx.save(); ctx.translate(x, y); ctx.rotate(time * 0.7 + i * 1.9);
    ctx.fillStyle = 'rgba(70,120,58,0.4)';
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 5.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // Gentle teal-shadow / warm-highlight grade for depth without washing out.
  const grade = ctx.createLinearGradient(0, 0, view.w, view.h);
  grade.addColorStop(0, 'rgba(255,190,105,0.10)');
  grade.addColorStop(0.55, 'rgba(0,0,0,0)');
  grade.addColorStop(1, 'rgba(10,54,72,0.16)');
  ctx.fillStyle = grade; ctx.fillRect(0, 0, view.w, view.h);
  // Punchy contrast pass: deepen shadows (multiply) and bloom highlights
  // (screen) so colours pop instead of sitting in a pastel mid-range.
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const sh = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.3, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.75);
  sh.addColorStop(0, 'rgba(255,255,255,1)');
  sh.addColorStop(1, 'rgba(168,182,198,1)');
  ctx.fillStyle = sh; ctx.fillRect(0, 0, view.w, view.h);
  ctx.globalCompositeOperation = 'screen';
  const hi = ctx.createRadialGradient(view.w * 0.42, view.h * 0.4, 60, view.w * 0.42, view.h * 0.4, view.w * 0.72);
  hi.addColorStop(0, 'rgba(30,26,18,1)');
  hi.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = hi; ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}

// ---- HUD ---------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,22,0.42)';
  roundRect(ctx, x + 3, y + 5, w, h, 15); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(34,46,60,0.82)');
  g.addColorStop(0.5, 'rgba(21,30,42,0.82)');
  g.addColorStop(1, 'rgba(14,20,30,0.86)');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 15); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,0.18)'; ctx.lineWidth = 1;
  roundRect(ctx, x + 4.5, y + 4.5, w - 9, h - 9, 12); ctx.stroke();
  ctx.fillStyle = 'rgba(255,217,138,0.85)';
  for (const [cx, cy] of [[x + 11, y + 11], [x + w - 11, y + 11], [x + 11, y + h - 11], [x + w - 11, y + h - 11]]) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3, -3, 6, 6); ctx.restore();
  }
}

export function drawHUD(ctx, state, view) {
  const { player, world, quest } = state;
  panel(ctx, 18, 16, 262, 90);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 17.5px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('🕯 Emberfall Vale', 34, 43);
  ctx.font = '600 12.5px Georgia, serif'; ctx.fillStyle = '#b9c6d4'; ctx.textAlign = 'right';
  ctx.fillText(player.mode === 'horse' ? '🐴 Riding' : player.mode === 'boat' ? '⛵ Sailing' : 'On foot', 264, 43);
  ctx.textAlign = 'left';
  const bar = (y, frac, c0, c1, label) => {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, 34, y, 230, 14, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
    const w = 230 * clamp(frac, 0, 1);
    if (w > 4) {
      const g = ctx.createLinearGradient(34, y, 34, y + 14);
      g.addColorStop(0, c1); g.addColorStop(0.45, c0); g.addColorStop(1, c0);
      ctx.fillStyle = g; roundRect(ctx, 34, y, w, 14, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      roundRect(ctx, 37, y + 2, Math.max(0, w - 6), 4.5, 2.4); ctx.fill();
    }
    ctx.fillStyle = '#fff7e6'; ctx.font = '700 11px Georgia, serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2.6;
    ctx.strokeText(label, 42, y + 11); ctx.fillText(label, 42, y + 11);
  };
  bar(53, player.hp / player.maxHp, '#d94a3c', '#f08a6a', `♥ Health ${Math.ceil(player.hp)}/${player.maxHp}`);
  bar(74, player.stamina / 100, '#5da34e', '#9ed67e', '⚡ Stamina');

  panel(ctx, 18, 118, 322, 142);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 15.5px Georgia, serif';
  ctx.fillText('✦ ' + quest.title, 34, 145);
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(34, 154); ctx.lineTo(324, 154); ctx.stroke();
  ctx.fillStyle = '#f2ead8'; ctx.font = '14.5px Georgia, serif';
  wrapText(ctx, quest.text, 34, 176, 290, 20, 3);
  const lit = world.beacons.filter((b) => b.lit).length;
  ctx.font = '600 13.5px Georgia, serif';
  ctx.fillStyle = '#ffb84a'; ctx.fillText(`🔥 Beacons ${lit}/5`, 34, 230);
  ctx.fillStyle = '#ffd98a'; ctx.fillText(`◆ Shards ${player.shards}`, 150, 230);
  ctx.fillStyle = '#a8e063'; ctx.fillText(`🌿 Herbs ${player.herbs}`, 244, 230);
  ctx.fillStyle = '#ffe98a'; ctx.font = '600 12.5px Georgia, serif';
  ctx.fillText(`✨ Fireflies ${player.fireflies || 0}    Flare F ${player.flareCd > 0 ? Math.ceil(player.flareCd) + 's' : 'ready'}    Dash Q ${player.dashCd > 0 ? Math.ceil(player.dashCd) + 's' : 'ready'}`, 34, 252);

  drawMinimap(ctx, state, view);

  panel(ctx, view.w - 202, 218, 184, 40);
  const hours = Math.floor(state.dayT * 24), mins = Math.floor((state.dayT * 24 - hours) * 60);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 15.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${state.weather === 'rain' ? '🌧' : hours > 6 && hours < 19 ? '☀' : '☾'}  ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}   ·   ${state.weather}`, view.w - 110, 244);
  ctx.textAlign = 'left';

  panel(ctx, 18, view.h - 50, 760, 36);
  ctx.fillStyle = '#dfe7f0'; ctx.font = '600 13.5px Georgia, serif';
  ctx.fillText('WASD move · Shift sprint · Click strike · F flare · Q dash · E interact · M map · H help', 34, view.h - 27);

  if (state.prompt) {
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 48;
    panel(ctx, view.w / 2 - w / 2, view.h - 122, w, 46);
    ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
    ctx.fillText(state.prompt, view.w / 2, view.h - 93);
    ctx.textAlign = 'left';
  }
  if (state.toast && state.toastT > 0) {
    ctx.font = '700 19px Georgia, serif';
    const w = ctx.measureText(state.toast).width + 56;
    ctx.globalAlpha = clamp(state.toastT, 0, 1);
    panel(ctx, view.w / 2 - w / 2, 24, w, 50);
    ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
    ctx.fillText(state.toast, view.w / 2, 56);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
  if (state.dialogue) drawDialogue(ctx, state, view);
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH); lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

function drawDialogue(ctx, state, view) {
  const d = state.dialogue;
  const w = Math.min(760, view.w - 80), x = view.w / 2 - w / 2, y = view.h - 226;
  panel(ctx, x, y, w, 112);
  // Portrait medallion with the speaker's initial.
  const pg = ctx.createRadialGradient(x + 52, y + 52, 6, x + 52, y + 58, 40);
  pg.addColorStop(0, '#5d7a8c'); pg.addColorStop(1, '#2c3e50');
  ctx.fillStyle = pg; ellipse(ctx, x + 54, y + 60, 36, 36);
  ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x + 54, y + 60, 36, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 34px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(d.name.replace(/^(Elder|Fisher|Smith|Miller|Ranger|Merchant)\s+/, '').charAt(0), x + 54, y + 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 19px Georgia, serif';
  ctx.fillText(d.name, x + 110, y + 40);
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x + 110, y + 50); ctx.lineTo(x + w - 28, y + 50); ctx.stroke();
  ctx.fillStyle = '#f6efdd'; ctx.font = '17.5px Georgia, serif';
  wrapText(ctx, d.text, x + 110, y + 78, w - 140, 24, 2);
  ctx.fillStyle = '#aebccb'; ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('E / Click to continue ▸', x + w - 26, y + 98);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state, view) {
  const mw = 202, mh = 148, x = view.w - mw - 18, y = 16;
  panel(ctx, x - 7, y - 7, mw + 14, mh + 14);
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + mh);
  g.addColorStop(0, '#7cab5e'); g.addColorStop(1, '#63904e');
  ctx.fillStyle = g; ctx.fillRect(x, y, mw, mh);
  const sx = (wx) => x + (wx / WORLD.w) * mw, sy = (wy) => y + (wy / WORLD.h) * mh;
  softPatch(ctx, sx(900), sy(900), 52, 36, '#527f47', 0.8);
  ctx.fillStyle = '#e8eef2'; ellipse(ctx, sx(4350), sy(330), 54, 30);
  ctx.fillStyle = '#c9a94e'; ellipse(ctx, sx(4050), sy(3320), 60, 35);
  ctx.fillStyle = 'rgba(154,143,122,0.8)'; ellipse(ctx, sx(4250), sy(1150), 44, 36);
  const lg = ctx.createRadialGradient(sx(LAKE.x), sy(LAKE.y), 3, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw);
  lg.addColorStop(0, '#5da3c4'); lg.addColorStop(1, '#2f6d94');
  ctx.fillStyle = lg; ellipse(ctx, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw, (LAKE.ry / WORLD.h) * mh);
  ctx.fillStyle = '#8fbc6a'; ellipse(ctx, sx(2620), sy(2260), 8, 6);
  ctx.strokeStyle = 'rgba(240,220,180,0.95)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(road[0][0]), sy(road[0][1]));
    for (let i = 1; i < road.length; i++) ctx.lineTo(sx(road[i][0]), sy(road[i][1]));
    ctx.stroke();
  }
  for (const l of LANDMARKS) {
    ctx.fillStyle = '#fff7e6'; ellipse(ctx, sx(l.x), sy(l.y), 2.8, 2.8);
  }
  for (const b of state.world.beacons) {
    if (b.lit) {
      const bg = ctx.createRadialGradient(sx(b.x), sy(b.y), 1, sx(b.x), sy(b.y), 11);
      bg.addColorStop(0, 'rgba(255,200,100,0.95)'); bg.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = bg; ellipse(ctx, sx(b.x), sy(b.y), 11, 11);
    }
    ctx.fillStyle = b.lit ? '#ffb84a' : '#45455a';
    ellipse(ctx, sx(b.x), sy(b.y), b.lit ? 4.6 : 3.8, b.lit ? 4.6 : 3.8);
    ctx.strokeStyle = 'rgba(255,247,230,0.8)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), b.lit ? 4.6 : 3.8, 0, TAU); ctx.stroke();
  }
  if (state.objective) {
    ctx.fillStyle = '#ffe14a';
    const ox = sx(state.objective.x), oy = sy(state.objective.y);
    const bob = Math.sin(state.time * 4) * 2;
    ctx.beginPath(); ctx.moveTo(ox, oy - 8 + bob); ctx.lineTo(ox + 5, oy + bob);
    ctx.lineTo(ox, oy + 8 + bob); ctx.lineTo(ox - 5, oy + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,85,20,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.faceAngle);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#31556e'; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -6.5); ctx.lineTo(-3.4, 0); ctx.lineTo(-7, 6.5); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  // Parchment sheen + compass.
  ctx.fillStyle = 'rgba(255,240,200,0.10)'; ctx.fillRect(x, y, mw, mh * 0.4);
  ctx.restore();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(30,40,30,0.6)'; ctx.lineWidth = 3;
  ctx.strokeText('EMBERFALL VALE', x + 6, y + mh - 9);
  ctx.fillText('EMBERFALL VALE', x + 6, y + mh - 9);
  ctx.textAlign = 'center'; ctx.font = '700 13px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('N', x + mw - 14, y + 18);
  ctx.beginPath(); ctx.moveTo(x + mw - 14, y + 22); ctx.lineTo(x + mw - 19, y + 32); ctx.lineTo(x + mw - 9, y + 32); ctx.closePath(); ctx.fill();
  ctx.textAlign = 'left';
}

export function drawMap(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,16,26,0.74)'; ctx.fillRect(0, 0, view.w, view.h);
  const mh = Math.min(view.h - 150, 760), mw = mh * (WORLD.w / WORLD.h);
  const x = view.w / 2 - mw / 2, y = view.h / 2 - mh / 2;
  panel(ctx, x - 18, y - 58, mw + 36, mh + 96);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦  Map of Emberfall Vale  ✦', view.w / 2, y - 22);
  ctx.save(); roundRect(ctx, x, y, mw, mh, 12); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + mh);
  g.addColorStop(0, '#82b062'); g.addColorStop(1, '#679452');
  ctx.fillStyle = g; ctx.fillRect(x, y, mw, mh);
  const sx = (wx) => x + (wx / WORLD.w) * mw, sy = (wy) => y + (wy / WORLD.h) * mh;
  softPatch(ctx, sx(900), sy(900), mw * 0.17, mh * 0.21, '#527f47', 0.85);
  softPatch(ctx, sx(4400), sy(300), mw * 0.14, mh * 0.15, '#e8eef2', 0.95);
  softPatch(ctx, sx(4100), sy(3350), mw * 0.18, mh * 0.2, '#c9a94e', 0.9);
  softPatch(ctx, sx(4250), sy(1150), mw * 0.13, mh * 0.18, '#9a8f7a', 0.8);
  const lg = ctx.createRadialGradient(sx(LAKE.x), sy(LAKE.y), 8, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw);
  lg.addColorStop(0, '#5da3c4'); lg.addColorStop(1, '#2f6d94');
  ctx.fillStyle = lg; ellipse(ctx, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw, (LAKE.ry / WORLD.h) * mh);
  ctx.fillStyle = '#e3d0a0'; ellipse(ctx, sx(ISLAND.x), sy(ISLAND.y), (ISLAND.rx / WORLD.w) * mw, (ISLAND.ry / WORLD.h) * mh);
  ctx.fillStyle = '#8fbc6a'; ellipse(ctx, sx(ISLAND.x), sy(ISLAND.y) - 3, (ISLAND.rx / WORLD.w) * mw * 0.8, (ISLAND.ry / WORLD.h) * mh * 0.8);
  ctx.strokeStyle = 'rgba(120,95,60,0.55)'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(road[0][0]), sy(road[0][1]));
    for (let i = 1; i < road.length; i++) ctx.lineTo(sx(road[i][0]), sy(road[i][1]));
    ctx.stroke();
  }
  ctx.strokeStyle = '#eed9ae'; ctx.lineWidth = 5;
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(road[0][0]), sy(road[0][1]));
    for (let i = 1; i < road.length; i++) ctx.lineTo(sx(road[i][0]), sy(road[i][1]));
    ctx.stroke();
  }
  if (state.objective) {
    ctx.strokeStyle = 'rgba(255,190,70,0.4)'; ctx.lineWidth = 7; ctx.setLineDash([2, 14]); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.lineTo(sx(state.objective.x), sy(state.objective.y)); ctx.stroke();
    ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 3.5; ctx.setLineDash([8, 9]);
    ctx.beginPath(); ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.lineTo(sx(state.objective.x), sy(state.objective.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    ctx.fillStyle = '#fff7e6'; ellipse(ctx, sx(l.x), sy(l.y), 5.5, 5.5);
    ctx.strokeStyle = 'rgba(60,45,25,0.85)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(sx(l.x), sy(l.y), 5.5, 0, TAU); ctx.stroke();
    ctx.font = '600 15.5px Georgia, serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(30,40,30,0.7)'; ctx.lineWidth = 4;
    ctx.strokeText(l.name, sx(l.x), sy(l.y) - 15);
    ctx.fillStyle = '#fff7e6'; ctx.fillText(l.name, sx(l.x), sy(l.y) - 15);
  }
  for (const b of state.world.beacons) {
    ctx.font = '21px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = b.lit ? '#ffb84a' : '#45455a';
    ctx.fillText(b.lit ? '🔥' : '◇', sx(b.x), sy(b.y) + 8);
  }
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.fillStyle = '#31556e'; ellipse(ctx, px, py, 11, 11);
  ctx.strokeStyle = '#ffe9bd'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(px, py, 11, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff'; ellipse(ctx, px, py, 5.5, 5.5);
  ctx.font = '700 15px Georgia, serif'; ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(30,40,30,0.75)'; ctx.lineWidth = 4;
  ctx.strokeText('You', px, py - 19); ctx.fillText('You', px, py - 19);
  ctx.restore();
  ctx.fillStyle = '#cfd8e3'; ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('🔥 lit beacon   ◇ unlit beacon   - - route to your goal   ·   M / Esc to close', view.w / 2, y + mh + 30);
  ctx.textAlign = 'left';
}

export function drawTitle(ctx, state, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(12,20,40,0.52)');
  grad.addColorStop(0.42, 'rgba(12,20,40,0.18)');
  grad.addColorStop(0.72, 'rgba(12,20,40,0.34)');
  grad.addColorStop(1, 'rgba(10,16,34,0.78)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, view.w, view.h);
  // Rising embers.
  for (let i = 0; i < 42; i++) {
    const ph = (state.time * 0.06 + hash(i, 71)) % 1;
    const x = hash(71, i) * view.w + Math.sin(state.time * 1.3 + i * 2.2) * 26;
    const y = view.h * (1 - ph * 0.92);
    ctx.fillStyle = `rgba(255,${165 + Math.floor(hash(i, 3) * 70)},80,${0.75 * (1 - ph)})`;
    ellipse(ctx, x, y, 2.4 - ph * 1.1, 2.4 - ph * 1.1);
  }
  const halo = ctx.createRadialGradient(view.w / 2, view.h * 0.3, 40, view.w / 2, view.h * 0.3, view.w * 0.46);
  halo.addColorStop(0, 'rgba(10,18,36,0.42)'); halo.addColorStop(1, 'rgba(10,18,36,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, view.w, view.h * 0.66);
  ctx.textAlign = 'center';
  // Ornamental rule with centre diamond.
  const cy = view.h * 0.13;
  ctx.strokeStyle = 'rgba(255,217,138,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(view.w / 2 - 300, cy); ctx.lineTo(view.w / 2 - 26, cy);
  ctx.moveTo(view.w / 2 + 26, cy); ctx.lineTo(view.w / 2 + 300, cy); ctx.stroke();
  ctx.save(); ctx.translate(view.w / 2, cy); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
  ctx.fillStyle = 'rgba(255,217,138,0.97)'; ctx.font = '600 19px Georgia, serif';
  try { ctx.letterSpacing = '6px'; } catch { /* older canvas */ }
  ctx.fillText('✦  A LANTERN-KEEPER’S JOURNEY  ✦', view.w / 2, cy + 40);
  try { ctx.letterSpacing = '1px'; } catch { /* older canvas */ }
  ctx.font = '700 98px Georgia, "Times New Roman", serif';
  // Layered chiselled type: deep drop shadow, dark outline, warm face,
  // then a pale top-light pass clipped to the upper half of the letters.
  ctx.fillStyle = 'rgba(8,12,24,0.55)';
  ctx.fillText('Emberfall Vale', view.w / 2 + 4, cy + 148);
  ctx.strokeStyle = 'rgba(40,26,10,0.85)'; ctx.lineWidth = 11;
  ctx.strokeText('Emberfall Vale', view.w / 2, cy + 140);
  const titleGrad = ctx.createLinearGradient(0, cy + 50, 0, cy + 145);
  titleGrad.addColorStop(0, '#fff6de'); titleGrad.addColorStop(0.55, '#ffd98a'); titleGrad.addColorStop(1, '#f09a3e');
  ctx.fillStyle = titleGrad;
  ctx.fillText('Emberfall Vale', view.w / 2, cy + 140);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, cy + 44, view.w, 46); ctx.clip();
  ctx.fillStyle = 'rgba(255,252,240,0.5)';
  ctx.fillText('Emberfall Vale', view.w / 2, cy + 138);
  ctx.restore();
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  ctx.fillStyle = '#f6efdd'; ctx.font = 'italic 21.5px Georgia, serif';
  ctx.strokeStyle = 'rgba(20,26,40,0.6)'; ctx.lineWidth = 4;
  const sub = 'Relight the five beacons. Cross the vale on foot, on horseback, and by boat.';
  ctx.strokeText(sub, view.w / 2, cy + 186);
  ctx.fillText(sub, view.w / 2, cy + 186);

  const bw = 316, bh = 66, bx = view.w / 2 - bw / 2, by = view.h * 0.68;
  const hover = state.mouse.x > bx && state.mouse.x < bx + bw && state.mouse.y > by && state.mouse.y < by + bh;
  ctx.fillStyle = 'rgba(10,10,16,0.45)';
  roundRect(ctx, bx + 3, by + 6, bw, bh, 17); ctx.fill();
  const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
  bg.addColorStop(0, hover ? '#d97c3a' : '#c46a2e');
  bg.addColorStop(1, hover ? '#a44a2e' : '#8a3a26');
  ctx.fillStyle = bg;
  roundRect(ctx, bx, by, bw, bh, 17); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,189,0.45)'; ctx.lineWidth = 1.2;
  roundRect(ctx, bx + 5, by + 5, bw - 10, bh - 10, 13); ctx.stroke();
  ctx.fillStyle = '#fff7e6'; ctx.font = '700 26px Georgia, serif';
  ctx.fillText('🕯  Begin the Journey', view.w / 2, by + 43);
  state.startButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = 'rgba(246,239,221,0.95)'; ctx.font = '600 16.5px Georgia, serif';
  ctx.strokeStyle = 'rgba(20,26,40,0.55)'; ctx.lineWidth = 3.6;
  const l1 = 'WASD / Arrows — move      Shift — sprint      Mouse — aim      Click / Space — strike';
  const l2 = 'E — talk · light beacons · ride · sail      M — map      H — help      Enter — start';
  ctx.strokeText(l1, view.w / 2, by + 110); ctx.fillText(l1, view.w / 2, by + 110);
  ctx.strokeText(l2, view.w / 2, by + 139); ctx.fillText(l2, view.w / 2, by + 139);
  ctx.textAlign = 'left';
}

export function drawHelp(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,16,26,0.68)'; ctx.fillRect(0, 0, view.w, view.h);
  const w = 660, h = 590, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 31px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦  How to Play  ✦', view.w / 2, y + 54);
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 60, y + 70); ctx.lineTo(x + w - 60, y + 70); ctx.stroke();
  ctx.textAlign = 'left';
  const lines = [
    ['Goal', 'Relight all five beacons across Emberfall Vale.'],
    ['Move', 'WASD or arrow keys. Hold Shift to sprint (uses stamina).'],
    ['Strike', 'Aim with the mouse; click or press Space to swing your lantern staff.'],
    ['Skills', 'F — Lantern Flare blasts nearby wisps. Q — Ember Dash.'],
    ['', 'Gather fireflies to recharge the flare instantly.'],
    ['Wayshrines', 'Pray at a wayshrine to restore health, stamina and skills.'],
    ['Interact', 'E talks to villagers, lights beacons, mounts Bramble the horse,'],
    ['', 'and boards the Bell Boat at the lake dock.'],
    ['Travel', 'Follow the golden roads, ride the horse on land, sail the lake'],
    ['', 'to Bell Isle. The dotted trail and M map show your route.'],
    ['Side quests', 'Deliver Elder Maren’s parcel, gather ember shards and herbs,'],
    ['', 'and drive the shadow wisps from the far beacons.'],
    ['Rest', 'Herbs restore health. If you fall, you wake in Lantern Village.'],
  ];
  lines.forEach(([k, v], i) => {
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 16.5px Georgia, serif';
    ctx.fillText(k, x + 46, y + 108 + i * 35);
    ctx.fillStyle = '#f2ead8'; ctx.font = '16.5px Georgia, serif';
    ctx.fillText(v, x + 184, y + 108 + i * 35);
  });
  ctx.fillStyle = '#aebccb'; ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('H / Esc to close', view.w / 2, y + h - 26);
  ctx.textAlign = 'left';
}

export function drawWin(ctx, state, view) {
  ctx.fillStyle = 'rgba(20,16,40,0.58)'; ctx.fillRect(0, 0, view.w, view.h);
  for (let i = 0; i < 50; i++) {
    const ph = (state.time * 0.09 + hash(i, 83)) % 1;
    ctx.fillStyle = `rgba(255,${170 + Math.floor(hash(i, 5) * 60)},90,${0.85 * (1 - ph)})`;
    ellipse(ctx, hash(83, i) * view.w + Math.sin(state.time * 1.6 + i) * 22, view.h * (1 - ph), 2.8 - ph * 1.4, 2.8 - ph * 1.4);
  }
  const w = 700, h = 372, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.font = '56px Georgia, serif'; ctx.fillText('🔥', view.w / 2, y + 88);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 43px Georgia, serif';
  ctx.fillText('The Vale Burns Bright Again', view.w / 2, y + 148);
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 90, y + 166); ctx.lineTo(x + w - 90, y + 166); ctx.stroke();
  ctx.fillStyle = '#f2ead8'; ctx.font = '18.5px Georgia, serif';
  const mins = Math.floor(state.playTime / 60), secs = Math.floor(state.playTime % 60);
  ctx.fillText(`All five beacons lit in ${mins}:${String(secs).padStart(2, '0')} · ${state.player.shards} ember shards · ${state.kills} wisps banished`, view.w / 2, y + 198);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('Every road home is lit tonight, keeper.', view.w / 2, y + 230);
  const bw = 330, bh = 58, bx = view.w / 2 - bw / 2, by = y + 262;
  const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
  bg.addColorStop(0, '#c46a2e'); bg.addColorStop(1, '#8a3a26');
  ctx.fillStyle = bg; roundRect(ctx, bx, by, bw, bh, 15); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#fff7e6'; ctx.font = '700 21.5px Georgia, serif';
  ctx.fillText('Keep Exploring  (Enter)', view.w / 2, by + 38);
  state.winButton = { x: bx, y: by, w: bw, h: bh };
  ctx.textAlign = 'left';
}
