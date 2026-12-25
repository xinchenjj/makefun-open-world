// Emberfall Vale — all drawing. Layered procedural art: terrain, roads, water,
// y-sorted trees/buildings/characters, weather, day-night light, HUD, minimap, map.
import { WORLD, LANDMARKS, ROADS, LAKE, ISLAND, DOCK, biomeAt, clamp, dist } from './world.js';

const TAU = Math.PI * 2;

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

const BIOME_COLORS = {
  meadow: '#79a85b', pine: '#5d8a52', field: '#c9a94e', snow: '#e8eef2', rock: '#9a8f7a', water: '#3d7ea6',
};

function drawTerrain(ctx, cam, view, time) {
  // Base meadow with broad tonal patches so the ground never looks flat.
  ctx.fillStyle = BIOME_COLORS.meadow;
  ctx.fillRect(cam.x, cam.y, view.w, view.h);
  const patches = [
    [900, 900, 1500, 1100, BIOME_COLORS.pine], [4200, 350, 1500, 900, BIOME_COLORS.snow],
    [3900, 3200, 1900, 1100, BIOME_COLORS.field], [4200, 1100, 1300, 1100, BIOME_COLORS.rock],
    [800, 3200, 1600, 900, '#86b364'], [2500, 700, 1700, 800, '#6f9e57'],
  ];
  for (const [x, y, rx, ry, c] of patches) { ctx.fillStyle = c; ellipse(ctx, x, y, rx, ry); }

  // Golden wheat rows in the south-east fields.
  ctx.strokeStyle = 'rgba(146,110,32,0.35)'; ctx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const y = 2760 + i * 34;
    ctx.beginPath(); ctx.moveTo(3050, y); ctx.quadraticCurveTo(4000, y - 60, 5050, y + 30); ctx.stroke();
  }
  // Snow sparkle and pine-floor shade, seeded by position so it never shimmers.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 90; i++) {
    const x = 3450 + ((i * 613) % 1650), y = 60 + ((i * 389) % 760);
    if (x > cam.x - 20 && x < cam.x + view.w + 20 && y > cam.y - 20 && y < cam.y + view.h + 20)
      ctx.fillRect(x, y, 3, 3);
  }

  // The lake: deep centre, pale shore, drifting wave arcs, sandy island.
  ctx.fillStyle = '#d9c493'; ellipse(ctx, LAKE.x, LAKE.y, LAKE.rx + 26, LAKE.ry + 22);
  const grad = ctx.createRadialGradient(LAKE.x, LAKE.y, 80, LAKE.x, LAKE.y, LAKE.rx);
  grad.addColorStop(0, '#2f6d94'); grad.addColorStop(0.7, '#3d7ea6'); grad.addColorStop(1, '#5da3c4');
  ctx.fillStyle = grad; ellipse(ctx, LAKE.x, LAKE.y, LAKE.rx, LAKE.ry);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU + Math.sin(time * 0.4 + i) * 0.03;
    const rr = 0.35 + ((i * 37) % 55) / 100;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr, y = LAKE.y + Math.sin(a) * LAKE.ry * rr;
    ctx.beginPath(); ctx.arc(x, y, 16 + (i % 4) * 7, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
  }
  ctx.fillStyle = '#e3d0a0'; ellipse(ctx, ISLAND.x, ISLAND.y, ISLAND.rx, ISLAND.ry);
  ctx.fillStyle = '#7fae5f'; ellipse(ctx, ISLAND.x, ISLAND.y - 8, ISLAND.rx - 34, ISLAND.ry - 26);

  // Dock planks reaching into the water.
  ctx.fillStyle = '#8a6a48';
  ctx.fillRect(DOCK.x - 14, DOCK.y - 34, 150, 68);
  ctx.strokeStyle = 'rgba(60,40,20,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(DOCK.x + i * 22, DOCK.y - 34); ctx.lineTo(DOCK.x + i * 22, DOCK.y + 34); ctx.stroke(); }
}

function drawRoads(ctx) {
  for (const [width, color] of [[66, '#bfa87c'], [50, '#d8bf96']]) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const road of ROADS) {
      ctx.beginPath(); ctx.moveTo(road[0][0], road[0][1]);
      for (let i = 1; i < road.length - 1; i++) {
        const mx = (road[i][0] + road[i + 1][0]) / 2, my = (road[i][1] + road[i + 1][1]) / 2;
        ctx.quadraticCurveTo(road[i][0], road[i][1], mx, my);
      }
      ctx.lineTo(road[road.length - 1][0], road[road.length - 1][1]); ctx.stroke();
    }
  }
  // Wheel ruts.
  ctx.strokeStyle = 'rgba(120,92,55,0.4)'; ctx.lineWidth = 3; ctx.setLineDash([26, 30]);
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(road[0][0], road[0][1]);
    for (let i = 1; i < road.length; i++) ctx.lineTo(road[i][0], road[i][1]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.1 + t.x * 0.01 + t.y * 0.013) * 2.2 * t.s;
  ctx.fillStyle = 'rgba(30,50,25,0.28)';
  ellipse(ctx, t.x + 12 * t.s, t.y + 8 * t.s, 30 * t.s, 11 * t.s);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(t.x - 4 * t.s, t.y - 26 * t.s, 8 * t.s, 30 * t.s);
  if (t.pine) {
    const greens = t.snow ? ['#3f6d5a', '#4c7f68', '#5d9276'] : ['#2f5d3a', '#3a6e46', '#478354'];
    for (let i = 0; i < 3; i++) {
      const w = (44 - i * 11) * t.s, y = t.y - (18 + i * 30) * t.s;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(t.x - w + sway * (i * 0.4), y);
      ctx.lineTo(t.x + sway * (0.5 + i * 0.4), y - 46 * t.s);
      ctx.lineTo(t.x + w + sway * (i * 0.4), y);
      ctx.closePath(); ctx.fill();
    }
    if (t.snow) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ellipse(ctx, t.x + sway, t.y - 118 * t.s, 12 * t.s, 6 * t.s); }
  } else {
    const cols = ['#4a7d3c', '#5c9448', '#71ab57'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      const ox = [0, -20, 20][i] * t.s + sway, oy = [-58, -40, -42][i] * t.s;
      ellipse(ctx, t.x + ox, t.y + oy, (34 - i * 5) * t.s, (30 - i * 4) * t.s);
    }
    ctx.fillStyle = 'rgba(255,230,150,0.55)';
    ellipse(ctx, t.x - 12 * t.s + sway, t.y - 72 * t.s, 13 * t.s, 9 * t.s);
  }
}

function drawBuilding(ctx, b, time) {
  const x = b.x - b.w / 2, y = b.y - b.h / 2;
  ctx.fillStyle = 'rgba(40,35,20,0.3)';
  roundRect(ctx, x + 8, y + 12, b.w, b.h, 8); ctx.fill();
  ctx.fillStyle = '#efe3cb'; roundRect(ctx, x, y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // Roof with ridge shading.
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 16); ctx.lineTo(b.x, y - b.h * 0.42); ctx.lineTo(x + b.w + 10, y + 16);
  ctx.lineTo(x + b.w - 6, y + 30); ctx.lineTo(x + 6, y + 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(b.x, y - b.h * 0.42); ctx.lineTo(x + b.w + 10, y + 16); ctx.lineTo(x + b.w - 6, y + 30); ctx.lineTo(b.x, y + 18); ctx.closePath(); ctx.fill();
  // Door and warm windows (they glow harder as night falls via the light pass).
  ctx.fillStyle = '#6b4a2f'; roundRect(ctx, b.x - 11, y + b.h - 42, 22, 42, 9); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  for (const wx of [x + 18, x + b.w - 34]) { roundRect(ctx, wx, y + 38, 16, 18, 3); ctx.fill(); }
  ctx.fillStyle = 'rgba(60,45,25,0.85)';
  ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(b.label, b.x, y + b.h + 18);
}

function drawLandmark(ctx, l, time) {
  ctx.save(); ctx.translate(l.x, l.y);
  if (l.kind === 'tower') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 16, 10, 62, 20);
    ctx.fillStyle = '#9b8f7d'; ctx.fillRect(-34, -190, 68, 200);
    ctx.fillStyle = '#857863'; ctx.fillRect(8, -190, 26, 200);
    ctx.fillStyle = '#6d5a43';
    for (let i = 0; i < 5; i++) ctx.fillRect(-38 + i * 17, -212, 12, 24);
    ctx.fillStyle = '#a44a3f';
    ctx.beginPath(); ctx.moveTo(-46, -208); ctx.lineTo(0, -268); ctx.lineTo(46, -208); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; roundRect(ctx, -9, -150, 18, 26, 8); ctx.fill();
    ctx.fillStyle = '#5a4632'; roundRect(ctx, -13, -46, 26, 56, 12); ctx.fill();
  } else if (l.kind === 'windmill') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 18, 12, 70, 22);
    ctx.fillStyle = '#e8dcc2';
    ctx.beginPath(); ctx.moveTo(-42, 10); ctx.lineTo(-26, -170); ctx.lineTo(26, -170); ctx.lineTo(42, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a44a3f';
    ctx.beginPath(); ctx.moveTo(-36, -168); ctx.lineTo(0, -216); ctx.lineTo(36, -168); ctx.closePath(); ctx.fill();
    const a = time * 0.45;
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const ang = a + (i * Math.PI) / 2;
      ctx.beginPath(); ctx.moveTo(0, -178);
      ctx.lineTo(Math.cos(ang) * 104, -178 + Math.sin(ang) * 104); ctx.stroke();
      ctx.fillStyle = 'rgba(250,244,226,0.92)';
      const ex = Math.cos(ang) * 104, ey = -178 + Math.sin(ang) * 104;
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillRect(-34, -13, 36, 26); ctx.restore();
    }
    ctx.fillStyle = '#5a4632'; ellipse(ctx, 0, -178, 11, 11);
    ctx.fillStyle = '#6b4a2f'; roundRect(ctx, -12, -44, 24, 54, 11); ctx.fill();
  } else if (l.kind === 'ruins') {
    ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, 10, 14, 150, 34);
    ctx.fillStyle = '#a79b86';
    for (const [cx, h] of [[-120, 120], [-70, 175], [70, 150], [122, 96], [-20, 60]]) {
      ctx.fillRect(cx - 17, -h, 34, h + 12);
      ctx.fillStyle = '#8d8069'; ctx.fillRect(cx + 4, -h, 13, h + 12); ctx.fillStyle = '#a79b86';
      ctx.fillRect(cx - 23, -h - 12, 46, 14);
    }
    ctx.fillStyle = '#978a72'; ctx.fillRect(-140, -196, 280, 22);
    ctx.strokeStyle = 'rgba(90,120,60,0.8)'; ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(-130 + i * 48, -196);
      ctx.quadraticCurveTo(-118 + i * 48, -140, -132 + i * 48, -96 - (i % 3) * 22); ctx.stroke();
    }
  } else if (l.kind === 'shrine') {
    ctx.fillStyle = 'rgba(60,70,90,0.3)'; ellipse(ctx, 12, 12, 96, 26);
    ctx.fillStyle = '#cfd9e2';
    ctx.beginPath(); ctx.moveTo(-120, 16); ctx.lineTo(-40, -150); ctx.lineTo(30, -70); ctx.lineTo(80, -190); ctx.lineTo(140, 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(52, -132); ctx.lineTo(80, -190); ctx.lineTo(108, -130); ctx.lineTo(88, -118); ctx.lineTo(70, -134); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a5a'; ctx.fillRect(-30, -58, 10, 70); ctx.fillRect(20, -58, 10, 70);
    ctx.fillStyle = '#a44a3f'; ctx.fillRect(-46, -74, 92, 12);
    ctx.beginPath(); ctx.moveTo(-56, -74); ctx.quadraticCurveTo(0, -104, 56, -74); ctx.lineTo(44, -64); ctx.quadraticCurveTo(0, -88, -44, -64); ctx.closePath(); ctx.fill();
  } else if (l.kind === 'lake') {
    // The sunken bell: a bronze dome breaking the surface by the island.
    ctx.fillStyle = '#8a6a35';
    ctx.beginPath(); ctx.arc(150, 120, 44, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#a8823f'; ctx.fillRect(102, 116, 96, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(150, 132, 70 + Math.sin(time * 1.6) * 6, 16, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawBeacon(ctx, b, time) {
  const flicker = 0.85 + Math.sin(time * 9 + b.x) * 0.15;
  ctx.fillStyle = 'rgba(40,35,20,0.3)'; ellipse(ctx, b.x + 8, b.y + 8, 40, 13);
  ctx.fillStyle = '#8d8069';
  ctx.beginPath(); ctx.moveTo(b.x - 26, b.y + 6); ctx.lineTo(b.x - 13, b.y - 92); ctx.lineTo(b.x + 13, b.y - 92); ctx.lineTo(b.x + 26, b.y + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6d5f4a'; ctx.fillRect(b.x - 22, b.y - 104, 44, 14);
  if (b.lit) {
    const glow = ctx.createRadialGradient(b.x, b.y - 126, 4, b.x, b.y - 126, 150 * flicker);
    glow.addColorStop(0, 'rgba(255,190,80,0.55)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow; ellipse(ctx, b.x, b.y - 126, 150 * flicker, 150 * flicker);
    ctx.fillStyle = '#ff9d3c';
    ctx.beginPath();
    ctx.moveTo(b.x - 15, b.y - 104);
    ctx.quadraticCurveTo(b.x - 20, b.y - 140, b.x + Math.sin(time * 7 + b.y) * 5, b.y - 166 * flicker);
    ctx.quadraticCurveTo(b.x + 20, b.y - 138, b.x + 15, b.y - 104);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath();
    ctx.moveTo(b.x - 7, b.y - 104);
    ctx.quadraticCurveTo(b.x, b.y - 136 * flicker, b.x + 7, b.y - 104);
    ctx.closePath(); ctx.fill();
    // Light column so lit beacons read from far away.
    const beam = ctx.createLinearGradient(b.x, b.y - 160, b.x, b.y - 520);
    beam.addColorStop(0, 'rgba(255,200,100,0.20)'); beam.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = beam; ctx.fillRect(b.x - 13, b.y - 520, 26, 370);
  } else {
    ctx.fillStyle = '#4a4033'; ellipse(ctx, b.x, b.y - 108, 15, 6);
    ctx.fillStyle = 'rgba(255,210,120,0.9)';
    ctx.font = '700 26px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('!', b.x, b.y - 138 + Math.sin(time * 2.4) * 4);
  }
}

function drawCharacter(ctx, x, y, opts) {
  const { color, dir = 1, walk = 0, lantern = false, hat = '#5a4632', scale = 1 } = opts;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * scale, scale);
  ctx.fillStyle = 'rgba(30,40,25,0.32)'; ellipse(ctx, 0, 4, 20, 7);
  const bob = Math.abs(Math.sin(walk)) * 3;
  const legSwing = Math.sin(walk) * 9;
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(legSwing, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(-legSwing, 0); ctx.stroke();
  // Cloak / coat.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-13, -14 - bob); ctx.quadraticCurveTo(-16, -46 - bob, 0, -50 - bob);
  ctx.quadraticCurveTo(16, -46 - bob, 13, -14 - bob);
  ctx.quadraticCurveTo(0, -8 - bob, -13, -14 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-3, -48 - bob, 6, 32);
  // Head and hat.
  ctx.fillStyle = '#f0c49a'; ellipse(ctx, 0, -58 - bob, 10.5, 11.5);
  ctx.fillStyle = hat;
  ellipse(ctx, 0, -66 - bob, 16, 5);
  ctx.beginPath(); ctx.moveTo(-9, -66 - bob); ctx.quadraticCurveTo(0, -84 - bob, 10, -66 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33302a'; ellipse(ctx, 4, -58 - bob, 1.8, 2.4);
  if (lantern) {
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, -40 - bob); ctx.lineTo(24, -30 - bob); ctx.stroke();
    const glow = ctx.createRadialGradient(28, -20 - bob, 2, 28, -20 - bob, 54);
    glow.addColorStop(0, 'rgba(255,205,110,0.75)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ellipse(ctx, 28, -20 - bob, 54, 54);
    ctx.fillStyle = '#6d5a43'; roundRect(ctx, 20, -32 - bob, 16, 22, 4); ctx.fill();
    ctx.fillStyle = '#ffd98a'; roundRect(ctx, 24, -28 - bob, 8, 14, 3); ctx.fill();
  }
  ctx.restore();
}

function drawHorse(ctx, h, walk, time) {
  ctx.save(); ctx.translate(h.x, h.y); ctx.scale(h.dir, 1);
  ctx.fillStyle = 'rgba(30,40,25,0.3)'; ellipse(ctx, 0, 8, 52, 13);
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  const sw = Math.sin(walk) * 13;
  for (const [lx, ph] of [[-30, 0], [-18, Math.PI], [26, Math.PI], [38, 0]]) {
    ctx.beginPath(); ctx.moveTo(lx, -26); ctx.lineTo(lx + Math.sin(walk + ph) * 11, 6); ctx.stroke();
  }
  ctx.fillStyle = '#7d5638'; ellipse(ctx, 0, -42, 52, 25);
  ctx.fillStyle = '#8d6543'; ellipse(ctx, -6, -50, 44, 19);
  // Neck, head, mane, tail.
  ctx.save(); ctx.translate(44, -56); ctx.rotate(-0.5);
  ctx.fillStyle = '#7d5638'; roundRect(ctx, -11, -34, 24, 52, 11); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#7d5638';
  ctx.beginPath(); ctx.moveTo(52, -92); ctx.lineTo(88, -76); ctx.lineTo(86, -62); ctx.lineTo(54, -66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4a3220';
  ctx.beginPath(); ctx.moveTo(38, -96); ctx.quadraticCurveTo(58, -104, 56, -78); ctx.quadraticCurveTo(44, -72, 40, -84); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-50, -56); ctx.quadraticCurveTo(-72, -30 + Math.sin(time * 3) * 5, -64, 2); ctx.stroke();
  ctx.fillStyle = '#2e2118'; ellipse(ctx, 66, -80, 3, 3.6);
  // Saddle blanket.
  ctx.fillStyle = '#a44a3f'; roundRect(ctx, -20, -72, 42, 24, 6); ctx.fill();
  ctx.fillStyle = '#c9a227'; ctx.fillRect(-20, -54, 42, 5);
  ctx.restore();
}

function drawBoat(ctx, boat, time) {
  ctx.save(); ctx.translate(boat.x, boat.y + Math.sin(time * 1.8) * 2.5); ctx.scale(boat.dir * 1.18, 1.18);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 16, 76, 15, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#7a5636';
  ctx.beginPath();
  ctx.moveTo(-72, -6); ctx.lineTo(72, -6); ctx.lineTo(46, 22); ctx.lineTo(-46, 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#966e45'; ctx.fillRect(-72, -14, 144, 10);
  ctx.fillStyle = '#c9b083'; ctx.fillRect(-30, -12, 60, 7);
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -86); ctx.stroke();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath(); ctx.moveTo(3, -84); ctx.quadraticCurveTo(52, -58, 3, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c46a4a';
  ctx.beginPath(); ctx.moveTo(0, -86); ctx.lineTo(26, -80 + Math.sin(time * 6) * 2); ctx.lineTo(0, -72); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawWisp(ctx, w, time) {
  if (!w.alive) return;
  const s = w.boss ? 2.1 : 1;
  const bob = Math.sin(time * 2.6 + w.phase) * 7;
  ctx.save(); ctx.translate(w.x, w.y + bob); ctx.scale(s, s);
  const glow = ctx.createRadialGradient(0, -26, 4, 0, -26, 62);
  glow.addColorStop(0, w.hurt > 0 ? 'rgba(255,120,90,0.65)' : 'rgba(120,90,220,0.5)');
  glow.addColorStop(1, 'rgba(120,90,220,0)');
  ctx.fillStyle = glow; ellipse(ctx, 0, -26, 62, 62);
  ctx.fillStyle = w.hurt > 0 ? '#8a4a6a' : '#3c3358';
  ctx.beginPath();
  ctx.moveTo(-20, 6);
  ctx.quadraticCurveTo(-26, -34, 0, -52);
  ctx.quadraticCurveTo(26, -34, 20, 6);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(15 - i * 10, -6 + Math.sin(time * 7 + i * 1.7 + w.phase) * 5, 10 - i * 10, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ellipse(ctx, -7, -34, 3.4, 5); ellipse(ctx, 7, -34, 3.4, 5);
  ctx.restore();
  if (w.hp < w.maxHp) {
    const bw = w.boss ? 110 : 46;
    ctx.fillStyle = 'rgba(20,16,30,0.65)'; roundRect(ctx, w.x - bw / 2, w.y - 78 * s, bw, 8, 4); ctx.fill();
    ctx.fillStyle = '#e05a4a'; roundRect(ctx, w.x - bw / 2 + 1, w.y - 78 * s + 1, (bw - 2) * (w.hp / w.maxHp), 6, 3); ctx.fill();
  }
}

export function drawWorld(ctx, state, view) {
  const { world, player, cam, time } = state;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTerrain(ctx, cam, view, time);
  drawRoads(ctx);

  // Ground detail inside the viewport only.
  for (const g of world.grass) {
    if (g.x < cam.x - 30 || g.x > cam.x + view.w + 30 || g.y < cam.y - 30 || g.y > cam.y + view.h + 30) continue;
    ctx.strokeStyle = g.c < 0.5 ? 'rgba(70,120,55,0.55)' : 'rgba(120,160,80,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.x - 3 * g.s, g.y - 9 * g.s);
    ctx.moveTo(g.x + 3, g.y); ctx.lineTo(g.x + 6 * g.s, g.y - 8 * g.s); ctx.stroke();
  }
  const petal = ['#e88ca0', '#f4d35e', '#ffffff', '#b48ce0'];
  for (const f of world.flowers) {
    if (f.x < cam.x - 30 || f.x > cam.x + view.w + 30 || f.y < cam.y - 30 || f.y > cam.y + view.h + 30) continue;
    ctx.fillStyle = petal[Math.floor(f.c * 4) % 4];
    ellipse(ctx, f.x, f.y, 3.4 * f.s, 3.4 * f.s);
    ctx.fillStyle = '#f7b731'; ellipse(ctx, f.x, f.y, 1.5 * f.s, 1.5 * f.s);
  }

  // Collectibles.
  for (const s of world.shards) {
    if (s.taken) continue;
    const bob = Math.sin(time * 2.4 + s.phase) * 6;
    const glow = ctx.createRadialGradient(s.x, s.y - 22 + bob, 2, s.x, s.y - 22 + bob, 42);
    glow.addColorStop(0, 'rgba(255,170,70,0.65)'); glow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = glow; ellipse(ctx, s.x, s.y - 22 + bob, 42, 42);
    ctx.fillStyle = '#ff9d3c';
    ctx.save(); ctx.translate(s.x, s.y - 22 + bob); ctx.rotate(Math.sin(time * 1.8 + s.phase) * 0.25);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 17); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(5, 0); ctx.lineTo(0, 10); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const h of world.herbs) {
    if (h.taken) continue;
    ctx.strokeStyle = '#3f7d4a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(h.x, h.y);
      ctx.quadraticCurveTo(h.x + i * 9, h.y - 14, h.x + i * 13, h.y - 24 - Math.abs(i) * -4); ctx.stroke();
    }
    ctx.fillStyle = '#a8e063'; ellipse(ctx, h.x, h.y - 26, 6, 6);
  }

  // Y-sorted solid layer: trees, rocks, buildings, landmarks, beacons, actors.
  const layer = [];
  for (const t of world.trees) if (t.x > cam.x - 120 && t.x < cam.x + view.w + 120 && t.y > cam.y - 180 && t.y < cam.y + view.h + 80) layer.push({ y: t.y, fn: () => drawTree(ctx, t, time) });
  for (const r of world.rocks) if (r.x > cam.x - 90 && r.x < cam.x + view.w + 90 && r.y > cam.y - 90 && r.y < cam.y + view.h + 90) layer.push({
    y: r.y, fn: () => {
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot);
      ctx.fillStyle = 'rgba(40,40,35,0.25)'; ellipse(ctx, 6, 8, 30 * r.s, 10 * r.s);
      ctx.fillStyle = r.snow ? '#c8d2da' : '#8f8a7d';
      ctx.beginPath();
      ctx.moveTo(-28 * r.s, 6 * r.s); ctx.lineTo(-14 * r.s, -20 * r.s); ctx.lineTo(10 * r.s, -26 * r.s);
      ctx.lineTo(28 * r.s, -4 * r.s); ctx.lineTo(18 * r.s, 9 * r.s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.moveTo(-14 * r.s, -20 * r.s); ctx.lineTo(10 * r.s, -26 * r.s); ctx.lineTo(4 * r.s, -6 * r.s); ctx.closePath(); ctx.fill();
      ctx.restore();
    },
  });
  for (const b of world.buildings) layer.push({ y: b.y + b.h / 2, fn: () => drawBuilding(ctx, b, time) });
  for (const l of LANDMARKS) layer.push({ y: l.y + 14, fn: () => drawLandmark(ctx, l, time) });
  for (const b of world.beacons) layer.push({ y: b.y + 8, fn: () => drawBeacon(ctx, b, time) });
  if (player.mode !== 'horse') layer.push({ y: world.horse.y, fn: () => drawHorse(ctx, world.horse, 0, time) });
  if (player.mode !== 'boat') layer.push({ y: world.boat.y, fn: () => drawBoat(ctx, world.boat, time) });
  for (const n of world.npcs) layer.push({
    y: n.y, fn: () => {
      drawCharacter(ctx, n.x, n.y, { color: n.color, dir: n.dir, walk: n.moving ? time * 9 + n.phase : 0, hat: '#6d5a43' });
      ctx.fillStyle = 'rgba(255,250,235,0.95)';
      ctx.font = '600 14px Georgia, serif'; ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(40,35,20,0.55)'; ctx.lineWidth = 3;
      ctx.strokeText(n.name, n.x, n.y - 92); ctx.fillText(n.name, n.x, n.y - 92);
      if (n.questMark) {
        ctx.fillStyle = '#ffd94a'; ctx.font = '700 30px Georgia, serif';
        ctx.fillText(n.questMark, n.x, n.y - 112 + Math.sin(time * 3) * 4);
      }
    },
  });
  for (const w of world.wisps) layer.push({ y: w.y, fn: () => drawWisp(ctx, w, time) });
  layer.push({
    y: player.y, fn: () => {
      if (player.mode === 'horse') {
        drawHorse(ctx, { x: player.x, y: player.y, dir: player.dir }, player.walk, time);
        drawCharacter(ctx, player.x - player.dir * 2, player.y - 40, { color: '#31556e', dir: player.dir, walk: 0, lantern: true });
      } else if (player.mode === 'boat') {
        drawBoat(ctx, { x: player.x, y: player.y, dir: player.dir }, time);
        drawCharacter(ctx, player.x, player.y - 16, { color: '#31556e', dir: player.dir, walk: 0, lantern: true, scale: 0.92 });
      } else {
        drawCharacter(ctx, player.x, player.y, { color: '#31556e', dir: player.dir, walk: player.moving ? player.walk : 0, lantern: true });
      }
      if (player.slash > 0) {
        ctx.save(); ctx.translate(player.x, player.y - 40); ctx.rotate(player.aim);
        ctx.strokeStyle = `rgba(255,240,200,${player.slash * 3.2})`; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 74, -0.9, 0.9); ctx.stroke();
        ctx.strokeStyle = `rgba(255,170,70,${player.slash * 2.4})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, 88, -0.7, 0.7); ctx.stroke();
        ctx.restore();
      }
    },
  });
  layer.sort((a, b) => a.y - b.y);
  for (const item of layer) item.fn();

  // Particles (sparks, leaves, heal motes).
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ellipse(ctx, p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Objective route: a dotted golden trail toward the current goal.
  if (state.objective && state.screen === 'play') {
    ctx.strokeStyle = 'rgba(255,205,90,0.75)'; ctx.lineWidth = 4; ctx.setLineDash([4, 18]); ctx.lineCap = 'round';
    ctx.lineDashOffset = -time * 60;
    ctx.beginPath(); ctx.moveTo(player.x, player.y - 10); ctx.lineTo(state.objective.x, state.objective.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  drawAtmosphere(ctx, state, view);
}

function drawAtmosphere(ctx, state, view) {
  const { time, dayT, weather } = state;
  // Day-night tint: dayT 0..1, noon at 0.5.
  const night = clamp(1 - Math.sin(dayT * Math.PI) * 1.6, 0, 0.62);
  if (night > 0.02) {
    ctx.fillStyle = `rgba(18,24,58,${night})`;
    ctx.fillRect(0, 0, view.w, view.h);
    // Stars fade in with the dark.
    ctx.fillStyle = `rgba(255,255,255,${night * 1.2})`;
    for (let i = 0; i < 110; i++) {
      const x = (i * 977) % view.w, y = (i * 613) % Math.floor(view.h * 0.7);
      ctx.fillRect(x, y, i % 5 === 0 ? 2.6 : 1.6, i % 5 === 0 ? 2.6 : 1.6);
    }
    // Fireflies near the ground.
    for (let i = 0; i < 26; i++) {
      const x = ((i * 431 + time * (14 + (i % 5) * 4)) % (view.w + 80)) - 40;
      const y = view.h * 0.45 + ((i * 271) % Math.floor(view.h * 0.5)) + Math.sin(time * 1.7 + i * 2.1) * 16;
      ctx.fillStyle = `rgba(255,230,140,${0.35 + 0.4 * Math.abs(Math.sin(time * 2 + i))})`;
      ellipse(ctx, x, y, 2.6, 2.6);
    }
  }
  // Warm dawn/dusk wash.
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
  }
  // Vignette.
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,14,24,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
}

// ---- HUD -----------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(22,28,38,0.78)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
}

export function drawHUD(ctx, state, view) {
  const { player, world, quest } = state;
  // Vitals.
  panel(ctx, 18, 16, 252, 86);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('Emberfall Vale', 34, 42);
  ctx.font = '600 12.5px Georgia, serif'; ctx.fillStyle = '#cfd8e3'; ctx.textAlign = 'right';
  ctx.fillText(player.mode === 'horse' ? 'Riding' : player.mode === 'boat' ? 'Sailing' : 'On foot', 254, 42);
  ctx.textAlign = 'left';
  const bar = (y, frac, color, label) => {
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(ctx, 34, y, 220, 13, 6); ctx.fill();
    ctx.fillStyle = color; roundRect(ctx, 34, y, 220 * clamp(frac, 0, 1), 13, 6); ctx.fill();
    ctx.fillStyle = '#fff7e6'; ctx.font = '700 11px Georgia, serif';
    ctx.fillText(label, 40, y + 10.5);
  };
  bar(52, player.hp / player.maxHp, '#e05a4a', `Health ${Math.ceil(player.hp)}/${player.maxHp}`);
  bar(72, player.stamina / 100, '#7fc46a', 'Stamina');

  // Quest tracker.
  panel(ctx, 18, 114, 330, 118);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('✦ ' + quest.title, 34, 140);
  ctx.fillStyle = '#f2ead8'; ctx.font = '15px Georgia, serif';
  wrapText(ctx, quest.text, 34, 164, 300, 20, 3);
  ctx.fillStyle = '#b9c6d4'; ctx.font = '600 13px Georgia, serif';
  const lit = world.beacons.filter((b) => b.lit).length;
  ctx.fillText(`Beacons ${lit}/5   ·   Shards ${player.shards}   ·   Herbs ${player.herbs}`, 34, 220);

  drawMinimap(ctx, state, view);

  // Clock + weather chip.
  panel(ctx, view.w - 196, 196, 178, 40);
  const hours = Math.floor(state.dayT * 24), mins = Math.floor((state.dayT * 24 - hours) * 60);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${state.weather === 'rain' ? '🌧' : hours > 6 && hours < 19 ? '☀' : '☾'}  ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}   ·   ${state.weather}`, view.w - 107, 221);
  ctx.textAlign = 'left';

  // Controls reminder.
  panel(ctx, 18, view.h - 52, 648, 38);
  ctx.fillStyle = '#dfe7f0'; ctx.font = '600 13.5px Georgia, serif';
  ctx.fillText('WASD move · Shift sprint · Mouse aim · Click / Space strike · E interact · M map · H help', 34, view.h - 28);

  if (state.prompt) {
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 44;
    panel(ctx, view.w / 2 - w / 2, view.h - 118, w, 44);
    ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
    ctx.fillText(state.prompt, view.w / 2, view.h - 90);
    ctx.textAlign = 'left';
  }
  if (state.toast && state.toastT > 0) {
    ctx.font = '700 19px Georgia, serif';
    const w = ctx.measureText(state.toast).width + 52;
    ctx.globalAlpha = clamp(state.toastT, 0, 1);
    panel(ctx, view.w / 2 - w / 2, 26, w, 48);
    ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
    ctx.fillText(state.toast, view.w / 2, 57);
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
  const w = Math.min(760, view.w - 80), x = view.w / 2 - w / 2, y = view.h - 238;
  panel(ctx, x, y, w, 118);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 18px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(d.name, x + 26, y + 36);
  ctx.fillStyle = '#f6efdd'; ctx.font = '17px Georgia, serif';
  wrapText(ctx, d.text, x + 26, y + 66, w - 52, 23, 2);
  ctx.fillStyle = '#aebccb'; ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('E / Click to continue', x + w - 24, y + 102);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state, view) {
  const mw = 178, mh = 130, x = view.w - mw - 18, y = 16;
  panel(ctx, x - 6, y - 6, mw + 12, mh + 12);
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  ctx.fillStyle = '#6f9e57'; ctx.fillRect(x, y, mw, mh);
  const sx = (wx) => x + (wx / WORLD.w) * mw, sy = (wy) => y + (wy / WORLD.h) * mh;
  ctx.fillStyle = '#e8eef2'; ellipse(ctx, sx(4300), sy(350), 52, 30);
  ctx.fillStyle = '#c9a94e'; ellipse(ctx, sx(4000), sy(3300), 58, 34);
  ctx.fillStyle = '#3d7ea6'; ellipse(ctx, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw, (LAKE.ry / WORLD.h) * mh);
  ctx.strokeStyle = 'rgba(240,220,180,0.9)'; ctx.lineWidth = 2;
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(road[0][0]), sy(road[0][1]));
    for (let i = 1; i < road.length; i++) ctx.lineTo(sx(road[i][0]), sy(road[i][1]));
    ctx.stroke();
  }
  for (const b of state.world.beacons) {
    ctx.fillStyle = b.lit ? '#ffb84a' : '#5a5a6a';
    ellipse(ctx, sx(b.x), sy(b.y), b.lit ? 5 : 4, b.lit ? 5 : 4);
    if (b.lit) { ctx.strokeStyle = 'rgba(255,184,74,0.7)'; ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), 9, 0, TAU); ctx.stroke(); }
  }
  if (state.objective) {
    ctx.fillStyle = '#ffe14a';
    const ox = sx(state.objective.x), oy = sy(state.objective.y);
    ctx.beginPath(); ctx.moveTo(ox, oy - 9); ctx.lineTo(ox + 6, oy); ctx.lineTo(ox, oy + 9); ctx.lineTo(ox - 6, oy); ctx.closePath(); ctx.fill();
  }
  // Player arrow.
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.faceAngle);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#31556e'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('EMBERFALL VALE', x + 4, y + mh - 8);
}

export function drawMap(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,16,26,0.72)'; ctx.fillRect(0, 0, view.w, view.h);
  const mh = Math.min(view.h - 150, 760), mw = mh * (WORLD.w / WORLD.h);
  const x = view.w / 2 - mw / 2, y = view.h / 2 - mh / 2;
  panel(ctx, x - 18, y - 58, mw + 36, mh + 96);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('Map of Emberfall Vale', view.w / 2, y - 22);
  ctx.save(); roundRect(ctx, x, y, mw, mh, 12); ctx.clip();
  ctx.fillStyle = '#79a85b'; ctx.fillRect(x, y, mw, mh);
  const sx = (wx) => x + (wx / WORLD.w) * mw, sy = (wy) => y + (wy / WORLD.h) * mh;
  ctx.fillStyle = 'rgba(93,138,82,0.75)'; ellipse(ctx, sx(900), sy(900), mw * 0.16, mh * 0.2);
  ctx.fillStyle = 'rgba(232,238,242,0.9)'; ellipse(ctx, sx(4400), sy(300), mw * 0.13, mh * 0.14);
  ctx.fillStyle = 'rgba(201,169,78,0.8)'; ellipse(ctx, sx(4100), sy(3350), mw * 0.17, mh * 0.19);
  ctx.fillStyle = 'rgba(154,143,122,0.75)'; ellipse(ctx, sx(4250), sy(1150), mw * 0.12, mh * 0.17);
  ctx.fillStyle = '#3d7ea6'; ellipse(ctx, sx(LAKE.x), sy(LAKE.y), (LAKE.rx / WORLD.w) * mw, (LAKE.ry / WORLD.h) * mh);
  ctx.fillStyle = '#e3d0a0'; ellipse(ctx, sx(ISLAND.x), sy(ISLAND.y), (ISLAND.rx / WORLD.w) * mw, (ISLAND.ry / WORLD.h) * mh);
  ctx.strokeStyle = '#e8d5ae'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(road[0][0]), sy(road[0][1]));
    for (let i = 1; i < road.length; i++) ctx.lineTo(sx(road[i][0]), sy(road[i][1]));
    ctx.stroke();
  }
  // Route to objective.
  if (state.objective) {
    ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 3.5; ctx.setLineDash([8, 9]);
    ctx.beginPath(); ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.lineTo(sx(state.objective.x), sy(state.objective.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    ctx.fillStyle = '#fff7e6'; ellipse(ctx, sx(l.x), sy(l.y), 5, 5);
    ctx.strokeStyle = 'rgba(60,45,25,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx(l.x), sy(l.y), 5, 0, TAU); ctx.stroke();
    ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(30,40,30,0.65)'; ctx.lineWidth = 3.5;
    ctx.strokeText(l.name, sx(l.x), sy(l.y) - 14);
    ctx.fillStyle = '#fff7e6'; ctx.fillText(l.name, sx(l.x), sy(l.y) - 14);
  }
  for (const b of state.world.beacons) {
    ctx.font = '20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = b.lit ? '#ffb84a' : '#45455a';
    ctx.fillText(b.lit ? '🔥' : '◇', sx(b.x), sy(b.y) + 7);
  }
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.fillStyle = '#31556e'; ellipse(ctx, px, py, 10, 10);
  ctx.fillStyle = '#fff'; ellipse(ctx, px, py, 5.5, 5.5);
  ctx.font = '700 15px Georgia, serif'; ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(30,40,30,0.7)'; ctx.lineWidth = 3.5;
  ctx.strokeText('You', px, py - 18); ctx.fillText('You', px, py - 18);
  ctx.restore();
  ctx.fillStyle = '#cfd8e3'; ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('🔥 lit beacon   ◇ unlit beacon   - - route to your goal   ·   M / Esc to close', view.w / 2, y + mh + 30);
  ctx.textAlign = 'left';
}

export function drawTitle(ctx, state, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(16,22,44,0.30)');
  grad.addColorStop(0.55, 'rgba(16,22,44,0.08)');
  grad.addColorStop(1, 'rgba(16,22,44,0.62)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, view.w, view.h);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,217,138,0.95)'; ctx.font = '600 19px Georgia, serif';
  ctx.fillText('✦  A LANTERN-KEEPER’S JOURNEY  ✦', view.w / 2, view.h * 0.16);
  ctx.font = '700 92px Georgia, "Times New Roman", serif';
  ctx.strokeStyle = 'rgba(40,26,10,0.75)'; ctx.lineWidth = 10;
  ctx.strokeText('Emberfall Vale', view.w / 2, view.h * 0.16 + 96);
  const titleGrad = ctx.createLinearGradient(0, view.h * 0.16, 0, view.h * 0.16 + 100);
  titleGrad.addColorStop(0, '#fff3d6'); titleGrad.addColorStop(1, '#ffb84a');
  ctx.fillStyle = titleGrad;
  ctx.fillText('Emberfall Vale', view.w / 2, view.h * 0.16 + 96);
  ctx.fillStyle = '#f6efdd'; ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('Relight the five beacons. Cross the vale on foot, on horseback, and by boat.', view.w / 2, view.h * 0.16 + 140);

  const bw = 300, bh = 62, bx = view.w / 2 - bw / 2, by = view.h * 0.68;
  const hover = state.mouse.x > bx && state.mouse.x < bx + bw && state.mouse.y > by && state.mouse.y < by + bh;
  ctx.fillStyle = hover ? '#c46a2e' : '#a44a2e';
  roundRect(ctx, bx, by, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#fff7e6'; ctx.font = '700 25px Georgia, serif';
  ctx.fillText('Begin the Journey', view.w / 2, by + 40);
  state.startButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = 'rgba(246,239,221,0.92)'; ctx.font = '600 16px Georgia, serif';
  ctx.fillText('WASD / Arrows — move      Shift — sprint      Mouse — aim      Click / Space — strike', view.w / 2, by + 104);
  ctx.fillText('E — talk · light beacons · ride · sail      M — map      H — help      Enter — start', view.w / 2, by + 132);
  ctx.textAlign = 'left';
}

export function drawHelp(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,16,26,0.66)'; ctx.fillRect(0, 0, view.w, view.h);
  const w = 640, h = 470, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('How to Play', view.w / 2, y + 52);
  ctx.textAlign = 'left'; ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#f2ead8';
  const lines = [
    ['Goal', 'Relight all five beacons across Emberfall Vale.'],
    ['Move', 'WASD or arrow keys. Hold Shift to sprint (uses stamina).'],
    ['Strike', 'Aim with the mouse; click or press Space to swing your lantern staff.'],
    ['Interact', 'E talks to villagers, lights beacons, mounts Bramble the horse,'],
    ['', 'and boards the Bell Boat at the lake dock.'],
    ['Travel', 'Follow the golden roads, ride the horse on land, sail the lake'],
    ['', 'to Bell Isle. The dotted trail and M map show your route.'],
    ['Side quests', 'Deliver Elder Maren’s parcel, gather ember shards and herbs,'],
    ['', 'and drive the shadow wisps from the far beacons.'],
    ['Rest', 'Herbs restore health. If you fall, you wake in Lantern Village.'],
  ];
  lines.forEach(([k, v], i) => {
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 16px Georgia, serif';
    ctx.fillText(k, x + 44, y + 102 + i * 34);
    ctx.fillStyle = '#f2ead8'; ctx.font = '16px Georgia, serif';
    ctx.fillText(v, x + 176, y + 102 + i * 34);
  });
  ctx.fillStyle = '#aebccb'; ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('H / Esc to close', view.w / 2, y + h - 26);
  ctx.textAlign = 'left';
}

export function drawWin(ctx, state, view) {
  ctx.fillStyle = 'rgba(20,16,40,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
  const w = 680, h = 360, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.font = '54px Georgia, serif'; ctx.fillText('🔥', view.w / 2, y + 84);
  ctx.fillStyle = '#ffe9bd'; ctx.font = '700 42px Georgia, serif';
  ctx.fillText('The Vale Burns Bright Again', view.w / 2, y + 142);
  ctx.fillStyle = '#f2ead8'; ctx.font = '18px Georgia, serif';
  const mins = Math.floor(state.playTime / 60), secs = Math.floor(state.playTime % 60);
  ctx.fillText(`All five beacons lit in ${mins}:${String(secs).padStart(2, '0')} · ${state.player.shards} ember shards · ${state.kills} wisps banished`, view.w / 2, y + 186);
  ctx.fillText('Every road home is lit tonight, keeper.', view.w / 2, y + 218);
  const bw = 320, bh = 56, bx = view.w / 2 - bw / 2, by = y + 252;
  ctx.fillStyle = '#a44a2e'; roundRect(ctx, bx, by, bw, bh, 14); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = '#fff7e6'; ctx.font = '700 21px Georgia, serif';
  ctx.fillText('Keep Exploring  (Enter)', view.w / 2, by + 37);
  state.winButton = { x: bx, y: by, w: bw, h: bh };
  ctx.textAlign = 'left';
}
