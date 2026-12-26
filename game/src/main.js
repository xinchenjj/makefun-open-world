// Emberfall Vale — game loop, movement, combat, quests, vehicles, day cycle.
// A complete open-world game in plain canvas: no libraries, no network, no assets.
import { WORLD, LANDMARKS, DOCK, generateWorld, collides, inLake, dist, clamp } from './world.js';
import { drawWorld, drawHUD, drawMap, drawTitle, drawHelp, drawWin } from './render.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const view = { w: 1280, h: 720 };
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  view.w = innerWidth; view.h = innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

const world = generateWorld();
const state = {
  screen: 'title', // title | play | map | help | win
  world,
  player: {
    x: 920, y: 2860, dir: 1, faceAngle: -Math.PI / 2, aim: 0,
    hp: 100, maxHp: 100, stamina: 100, mode: 'foot',
    moving: false, walk: 0, slash: 0, slashCd: 0, hurtCd: 0,
    shards: 0, herbs: 0, fireflies: 0,
    flareT: 0, flareCd: 0, dashT: 0, dashCd: 0, dashVx: 0, dashVy: 0,
  },
  cam: { x: 0, y: 0 },
  mouse: input.mouse,
  time: 0, playTime: 0, dayT: 0.34, weather: 'clear', weatherT: 90,
  particles: [], prompt: '', toast: '', toastT: 0, dialogue: null,
  objective: null, quest: { title: 'The Five Beacons', text: '' },
  flags: { parcel: 0, elderMet: false, won: false },
  kills: 0, startButton: null, winButton: null, muted: false,
};

// ---- tiny generated audio (starts on first user gesture) ------------------
let audio = null;
function ensureAudio() {
  if (audio || state.muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch { audio = null; }
}
function tone(freq, dur = 0.16, type = 'sine', gain = 0.05, slide = 0) {
  if (!audio || state.muted) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator(), g = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
const sfx = {
  swing: () => tone(620, 0.12, 'triangle', 0.03, -380),
  hit: () => tone(190, 0.14, 'square', 0.035, -90),
  pickup: () => { tone(880, 0.12, 'sine', 0.045); setTimeout(() => tone(1320, 0.16, 'sine', 0.04), 70); },
  beacon: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'sine', 0.05), i * 110)),
  hurt: () => tone(140, 0.2, 'sawtooth', 0.04, -60),
  talk: () => tone(520, 0.09, 'sine', 0.03, 120),
  splash: () => tone(300, 0.25, 'triangle', 0.03, -180),
};

function toast(text) {
  state.toast = text; state.toastT = 3.2;
  statusEl.textContent = text;
}
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.7 + Math.random() * 0.6, maxLife: 1.2, size: 2 + Math.random() * 3.4, color,
    });
  }
}

// ---- quests ----------------------------------------------------------------
const DIALOGUE = {
  elder: () => state.flags.parcel === 0
    ? { name: 'Elder Maren', text: 'Keeper, the five beacons went dark in the storm. Relight them all — Pinewatch, Bell Isle, the Ruins, Frostcap, and the Windmill. And take this parcel to Miller June, would you?' }
    : state.flags.parcel === 1
      ? { name: 'Elder Maren', text: 'June at the Golden Windmill is waiting on that parcel. The road south-east is safe, and Bramble the horse is faster than your boots.' }
      : { name: 'Elder Maren', text: 'June sent word the parcel arrived. Now the beacons, keeper — the vale is counting on your lantern.' },
  fisher: () => ({ name: 'Fisher Tam', text: 'Bell Isle beacon sits across the water. Take my boat from the dock — press E to board, and E again where the shore is near. Mind the wisp over the island.' }),
  smith: () => ({ name: 'Smith Boro', text: 'Shadow wisps hate a swung lantern staff. Aim with your mouse and click. Ember shards off the road will mend your courage, and herbs mend the rest.' }),
  miller: () => state.flags.parcel === 1
    ? { name: 'Miller June', text: 'Maren’s parcel! You are a star. Take these herbs for the road — and light my windmill beacon while you are here.' }
    : { name: 'Miller June', text: 'Golden wheat, a turning wheel, and soon a lit beacon. That is the vale I remember.' },
  ranger: () => ({ name: 'Ranger Wren', text: 'Pinewatch beacon is just up the tower path. North-east the road runs to the Ember Ruins and Frostcap — snow, stone, and wisps. Go prepared.' }),
  merchant: () => ({ name: 'Merchant Sol', text: 'Roads, keeper, roads! Every landmark in the vale is joined by one. Press M and the map will draw your route in gold.' }),
};

function nearestUnlitBeacon() {
  let best = null, bd = Infinity;
  for (const b of world.beacons) {
    if (b.lit) continue;
    const d = dist(state.player.x, state.player.y, b.x, b.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function updateQuest() {
  const lit = world.beacons.filter((b) => b.lit).length;
  const next = nearestUnlitBeacon();
  if (lit >= 5) {
    state.quest = { title: 'The Vale Burns Bright', text: 'All five beacons are lit. Explore freely, gather the remaining ember shards, or rest by the lake.' };
    state.objective = null;
  } else if (!state.flags.elderMet) {
    state.quest = { title: 'The Five Beacons', text: 'Speak with Elder Maren in Lantern Village, then relight the five beacons of Emberfall Vale.' };
    const elder = world.npcs[0];
    state.objective = { x: elder.x, y: elder.y };
  } else {
    state.quest = {
      title: `The Five Beacons (${lit}/5)`,
      text: `Nearest unlit beacon: ${next.name}. Follow the golden trail, or press M for the map.${state.flags.parcel === 1 ? ' Side quest: deliver Maren’s parcel to Miller June.' : ''}`,
    };
    state.objective = { x: next.x, y: next.y };
  }
  for (const n of world.npcs) {
    n.questMark =
      (n.id === 'elder' && (!state.flags.elderMet || state.flags.parcel === 0)) ? '!' :
      (n.id === 'miller' && state.flags.parcel === 1) ? '?' : '';
  }
}

// ---- interaction -------------------------------------------------------------
function interactTarget() {
  const p = state.player;
  if (p.mode === 'horse') return { kind: 'dismount', label: 'E — Dismount Bramble' };
  if (p.mode === 'boat') {
    return nearLand(p.x, p.y) ? { kind: 'disembark', label: 'E — Step ashore' } : { kind: 'sail', label: 'Sail to shore to disembark (E)' };
  }
  for (const b of world.beacons)
    if (!b.lit && dist(p.x, p.y, b.x, b.y) < 105) return { kind: 'beacon', beacon: b, label: `E — Light the ${b.name}` };
  for (const s of world.shrines)
    if (dist(p.x, p.y, s.x, s.y) < 95) return { kind: 'shrine', shrine: s, label: `E — Pray at the ${s.name}` };
  if (dist(p.x, p.y, world.horse.x, world.horse.y) < 105) return { kind: 'mount', label: 'E — Ride Bramble the horse' };
  if (dist(p.x, p.y, world.boat.x, world.boat.y) < 130) return { kind: 'board', label: 'E — Board the Bell Boat' };
  for (const n of world.npcs)
    if (dist(p.x, p.y, n.x, n.y) < 92) return { kind: 'npc', npc: n, label: `E — Talk to ${n.name}` };
  return null;
}

function nearLand(x, y) {
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8)
    if (!inLake(x + Math.cos(a) * 84, y + Math.sin(a) * 84)) return true;
  return !inLake(x, y);
}

function doInteract(target) {
  const p = state.player;
  if (!target) return;
  if (target.kind === 'beacon') {
    target.beacon.lit = true;
    burst(target.beacon.x, target.beacon.y - 120, '#ffb84a', 46, 210);
    burst(target.beacon.x, target.beacon.y - 90, '#ffe6a3', 26, 130);
    sfx.beacon();
    const lit = world.beacons.filter((b) => b.lit).length;
    toast(`🔥 ${target.beacon.name} lit!  (${lit}/5)`);
    if (lit >= 5 && !state.flags.won) {
      state.flags.won = true;
      setTimeout(() => { if (state.screen === 'play') state.screen = 'win'; }, 900);
    }
  } else if (target.kind === 'shrine') {
    p.hp = p.maxHp; p.stamina = 100; p.flareCd = 0; p.dashCd = 0;
    burst(target.shrine.x, target.shrine.y - 70, '#ffe6a3', 38, 170);
    burst(p.x, p.y - 50, '#a8e063', 20, 110);
    toast(`⛩ ${target.shrine.name}: health, stamina and skills restored.`);
    sfx.beacon();
  } else if (target.kind === 'npc') {
    const n = target.npc;
    state.dialogue = DIALOGUE[n.role]();
    sfx.talk();
    if (n.id === 'elder') {
      state.flags.elderMet = true;
      if (state.flags.parcel === 0) state.flags.parcel = 1;
    }
    if (n.id === 'miller' && state.flags.parcel === 1) {
      state.flags.parcel = 2;
      p.herbs += 2; p.hp = clamp(p.hp + 30, 0, p.maxHp);
      burst(p.x, p.y - 50, '#a8e063', 22, 120);
      setTimeout(() => toast('📦 Parcel delivered! +2 herbs, health restored.'), 60);
      sfx.pickup();
    }
  } else if (target.kind === 'mount') {
    p.mode = 'horse'; toast('🐴 Riding Bramble — Shift to gallop, E to dismount.');
  } else if (target.kind === 'dismount') {
    p.mode = 'foot';
    world.horse.x = p.x - p.dir * 56; world.horse.y = p.y + 14; world.horse.dir = p.dir;
  } else if (target.kind === 'board') {
    p.mode = 'boat'; p.x = world.boat.x; p.y = world.boat.y;
    toast('⛵ Sailing the Bell Boat — cross to Bell Isle, E near shore to step off.');
    sfx.splash();
  } else if (target.kind === 'disembark') {
    // Step onto the nearest dry point.
    let placed = false;
    for (let r = 60; r <= 220 && !placed; r += 20)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (!inLake(x, y) && !collides(world, x, y)) { p.x = x; p.y = y; placed = true; break; }
      }
    world.boat.x = clamp(p.x, 0, WORLD.w); world.boat.y = p.y;
    // Keep the boat on water beside the landing.
    if (!inLake(world.boat.x, world.boat.y)) { world.boat.x = DOCK.x + 60; world.boat.y = DOCK.y; }
    p.mode = 'foot';
    sfx.splash();
  }
  updateQuest();
}

// ---- update ------------------------------------------------------------------
function update(dt) {
  const p = state.player;
  state.time += dt;
  state.dayT = (state.dayT + dt / 300) % 1; // a full day in five minutes
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weather = state.weather === 'rain' ? 'clear' : (Math.random() < 0.45 ? 'rain' : 'clear');
    state.weatherT = 70 + Math.random() * 80;
    if (state.weather === 'rain') toast('🌧 Rain sweeps over the vale…');
  }
  if (state.toastT > 0) state.toastT -= dt;
  for (const part of state.particles) {
    part.x += part.vx * dt; part.y += part.vy * dt;
    part.vy += 190 * dt; part.life -= dt;
  }
  state.particles = state.particles.filter((part) => part.life > 0);

  // NPCs amble around home.
  for (const n of world.npcs) {
    n.wait -= dt;
    const d = dist(n.x, n.y, n.tx, n.ty);
    n.moving = d > 6;
    if (n.moving) {
      const sp = 42 * dt;
      n.dir = n.tx >= n.x ? 1 : -1;
      n.x += ((n.tx - n.x) / d) * sp; n.y += ((n.ty - n.y) / d) * sp;
    } else if (n.wait <= 0) {
      n.tx = n.home[0] + (Math.random() - 0.5) * 190;
      n.ty = n.home[1] + (Math.random() - 0.5) * 130;
      n.wait = 2 + Math.random() * 4;
    }
  }

  if (state.screen !== 'play') { updateCamera(dt); return; }
  state.playTime += dt;

  // Movement.
  let mx = (input.down('d', 'arrowright') ? 1 : 0) - (input.down('a', 'arrowleft') ? 1 : 0);
  let my = (input.down('s', 'arrowdown') ? 1 : 0) - (input.down('w', 'arrowup') ? 1 : 0);
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;
  const sprinting = input.down('shift') && p.stamina > 1 && (mx || my);
  const baseSpeed = p.mode === 'horse' ? 430 : p.mode === 'boat' ? 300 : 252;
  const speed = baseSpeed * (sprinting ? 1.55 : 1);
  if (sprinting) p.stamina = clamp(p.stamina - 26 * dt, 0, 100);
  else p.stamina = clamp(p.stamina + 17 * dt, 0, 100);
  p.moving = Boolean(mx || my);
  if (p.moving) {
    p.faceAngle = Math.atan2(my, mx);
    if (mx) p.dir = mx > 0 ? 1 : -1;
    p.walk += dt * (p.mode === 'horse' ? 13 : 11) * (sprinting ? 1.35 : 1);
    const nx = p.x + mx * speed * dt, ny = p.y + my * speed * dt;
    const canStand = (x, y) => p.mode === 'boat'
      ? inLake(x, y) && x > 30 && y > 30 && x < WORLD.w - 30 && y < WORLD.h - 30
      : !inLake(x, y) && !collides(world, x, y, p.mode === 'horse' ? 24 : 16);
    if (canStand(nx, p.y)) p.x = nx;
    if (canStand(p.x, ny)) p.y = ny;
    if (p.mode === 'horse' && Math.random() < dt * 9) burst(p.x - p.dir * 40, p.y + 8, 'rgba(190,165,120,0.8)', 2, 45);
    if (p.mode === 'boat' && Math.random() < dt * 12) burst(p.x - p.dir * 60, p.y + 14, 'rgba(220,240,255,0.85)', 2, 55);
  }

  // Aim + strike.
  const wx = state.cam.x + input.mouse.x, wy = state.cam.y + input.mouse.y;
  p.aim = Math.atan2(wy - (p.y - 40), wx - p.x);
  p.slashCd -= dt; p.hurtCd -= dt;
  if (p.slash > 0) p.slash -= dt;
  const wantStrike = input.takeClick() || input.takePressed(' ');
  if (state.dialogue && (wantStrike || input.takePressed('e'))) {
    state.dialogue = null;
  } else if (wantStrike && p.slashCd <= 0 && p.mode !== 'boat') {
    p.slash = 0.24; p.slashCd = 0.38;
    sfx.swing();
    for (const w of world.wisps) {
      if (!w.alive) continue;
      const d = dist(p.x, p.y - 30, w.x, w.y - 26);
      const ang = Math.atan2((w.y - 26) - (p.y - 30), w.x - p.x);
      let diff = Math.abs(ang - p.aim); if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (d < (w.boss ? 150 : 122) && diff < 1.25) {
        w.hp -= 1; w.hurt = 0.28;
        w.x += Math.cos(ang) * 34; w.y += Math.sin(ang) * 34;
        burst(w.x, w.y - 30, '#b48ce0', 14, 150);
        sfx.hit();
        if (w.hp <= 0) {
          w.alive = false; state.kills++;
          burst(w.x, w.y - 30, '#ffd98a', 40, 220);
          toast(w.boss ? '✨ The Ruin Warden dissolves into sparks!' : '✨ Shadow wisp banished!');
          p.hp = clamp(p.hp + 6, 0, p.maxHp);
        }
      }
    }
  }

  // Skills: F = Lantern Flare (AoE light burst), Q = Ember Dash.
  p.flareCd -= dt; p.dashCd -= dt;
  if (p.flareT > 0) p.flareT -= dt;
  if (input.takePressed('f') && p.flareCd <= 0 && p.mode !== 'boat' && !state.dialogue) {
    p.flareT = 0.55; p.flareCd = 6;
    burst(p.x, p.y - 44, '#ffd98a', 52, 300);
    burst(p.x, p.y - 44, '#ff9d3c', 30, 200);
    sfx.beacon();
    let hitAny = false;
    for (const w of world.wisps) {
      if (!w.alive) continue;
      const d = dist(p.x, p.y - 30, w.x, w.y - 26);
      if (d < 235) {
        hitAny = true;
        w.hp -= 2; w.hurt = 0.5;
        const ang = Math.atan2(w.y - p.y, w.x - p.x);
        w.x += Math.cos(ang) * 95; w.y += Math.sin(ang) * 95;
        burst(w.x, w.y - 30, '#ffe6a3', 20, 190);
        if (w.hp <= 0) {
          w.alive = false; state.kills++;
          burst(w.x, w.y - 30, '#ffd98a', 40, 220);
          toast(w.boss ? '✨ The Ruin Warden dissolves into sparks!' : '✨ Shadow wisp banished by the flare!');
        }
      }
    }
    if (!hitAny) toast('🕯 Lantern flare! Wisps within the light take damage.');
  }
  if (input.takePressed('q') && p.dashCd <= 0 && p.mode === 'foot' && !state.dialogue) {
    const ang = (mx || my) ? Math.atan2(my, mx) : p.aim;
    p.dashVx = Math.cos(ang) * 980; p.dashVy = Math.sin(ang) * 980;
    p.dashT = 0.22; p.dashCd = 2.4;
    sfx.swing();
  }
  if (p.dashT > 0) {
    p.dashT -= dt;
    const nx = p.x + p.dashVx * dt, ny = p.y + p.dashVy * dt;
    if (!inLake(nx, p.y) && !collides(world, nx, p.y, 16)) p.x = nx;
    if (!inLake(p.x, ny) && !collides(world, p.x, ny, 16)) p.y = ny;
    burst(p.x, p.y - 26, '#ffb84a', 3, 60);
  }

  // Wildlife grazes, hops and flees the keeper; birds circle overhead.
  for (const a of world.animals) {
    const d = dist(a.x, a.y, p.x, p.y);
    if (a.kind !== 'bird' && d < 170) {
      a.tx = a.x + (a.x - p.x) * 2.2; a.ty = a.y + (a.y - p.y) * 2.2;
      a.wait = 0;
    }
    a.wait -= dt;
    const td = dist(a.x, a.y, a.tx, a.ty);
    a.moving = td > 8;
    if (a.moving) {
      const sp = (a.kind === 'deer' ? 150 : a.kind === 'bird' ? 120 : 190) * dt;
      a.dir = a.tx >= a.x ? 1 : -1;
      a.x = clamp(a.x + ((a.tx - a.x) / td) * sp, 80, WORLD.w - 80);
      a.y = clamp(a.y + ((a.ty - a.y) / td) * sp, 80, WORLD.h - 80);
      if (a.kind !== 'bird' && inLake(a.x, a.y)) { a.tx = a.home[0]; a.ty = a.home[1]; }
    } else if (a.wait <= 0) {
      a.tx = clamp(a.home[0] + (Math.random() - 0.5) * 520, 80, WORLD.w - 80);
      a.ty = clamp(a.home[1] + (Math.random() - 0.5) * 380, 80, WORLD.h - 80);
      a.wait = 2 + Math.random() * 5;
    }
  }

  // Wisps drift toward the keeper when close, and sting on contact.
  for (const w of state.frozen ? [] : world.wisps) {
    if (!w.alive) continue;
    if (w.hurt > 0) w.hurt -= dt;
    const d = dist(w.x, w.y, p.x, p.y);
    const aggro = w.boss ? 460 : 340;
    if (d < aggro && d > 54) {
      const sp = (w.boss ? 96 : 118) * dt;
      w.x += ((p.x - w.x) / d) * sp; w.y += ((p.y - w.y) / d) * sp;
    } else if (d >= aggro) {
      const hd = dist(w.x, w.y, w.home[0], w.home[1]);
      if (hd > 8) { w.x += ((w.home[0] - w.x) / hd) * 55 * dt; w.y += ((w.home[1] - w.y) / hd) * 55 * dt; }
    }
    if (d < (w.boss ? 76 : 56) && p.hurtCd <= 0 && p.mode !== 'boat') {
      p.hp -= w.boss ? 16 : 9;
      p.hurtCd = 0.9;
      burst(p.x, p.y - 44, '#e05a4a', 16, 150);
      sfx.hurt();
      if (p.hp <= 0) {
        p.hp = p.maxHp; p.mode = 'foot'; p.x = 920; p.y = 2860;
        toast('🕯 You wake in Lantern Village, lantern still burning.');
      } else toast('💜 A shadow wisp stings you!');
    }
  }

  // Pickups.
  for (const s of world.shards) {
    if (!s.taken && dist(p.x, p.y, s.x, s.y) < 58) {
      s.taken = true; p.shards++;
      burst(s.x, s.y - 22, '#ffb84a', 24, 160);
      toast(`◆ Ember shard collected (${p.shards}/${world.shards.length})`);
      sfx.pickup();
    }
  }
  for (const h of world.herbs) {
    if (!h.taken && dist(p.x, p.y, h.x, h.y) < 54) {
      h.taken = true; p.herbs++;
      p.hp = clamp(p.hp + 22, 0, p.maxHp);
      burst(h.x, h.y - 20, '#a8e063', 18, 120);
      toast('🌿 Healing herb gathered. Health restored.');
      sfx.pickup();
    }
  }

  for (const f of world.fireflies) {
    if (!f.taken && dist(p.x, p.y, f.x, f.y) < 62) {
      f.taken = true; p.fireflies++;
      p.flareCd = 0;
      burst(f.x, f.y - 30, '#ffe98a', 26, 140);
      toast(`✨ Firefly gathered (${p.fireflies}/${world.fireflies.length}) — Lantern Flare recharged!`);
      sfx.pickup();
    }
  }

  const target = state.dialogue ? null : interactTarget();
  state.prompt = target ? target.label : '';
  if (target && input.takePressed('e')) doInteract(target);
  if (input.takePressed('m')) state.screen = 'map';
  if (input.takePressed('h')) state.screen = 'help';
  if (input.takePressed('n')) { state.muted = !state.muted; toast(state.muted ? '🔇 Sound off' : '🔊 Sound on'); }

  updateQuest();
  updateCamera(dt);
}

function updateCamera(dt) {
  const p = state.player;
  const tx = clamp(p.x - view.w / 2, 0, Math.max(0, WORLD.w - view.w));
  const ty = clamp(p.y - view.h / 2, 0, Math.max(0, WORLD.h - view.h));
  const k = state.screen === 'title' ? 0.012 : 1 - Math.pow(0.0015, dt);
  state.cam.x += (tx - state.cam.x) * k;
  state.cam.y += (ty - state.cam.y) * k;
}

// ---- screens / flow ------------------------------------------------------------
function startGame() {
  ensureAudio();
  if (audio && audio.state === 'suspended') audio.resume();
  state.screen = 'play';
  toast('🕯 Speak with Elder Maren, then relight the five beacons.');
  updateQuest();
}

function handleScreenInput() {
  const clicked = state.screen === 'play' ? false : input.takeClick(); // play clicks are strikes
  const enter = input.takePressed('enter');
  if (state.screen === 'title') {
    const b = state.startButton;
    if (enter || (clicked && b && input.mouse.x > b.x && input.mouse.x < b.x + b.w && input.mouse.y > b.y && input.mouse.y < b.y + b.h)) startGame();
  } else if (state.screen === 'map' || state.screen === 'help') {
    if (input.takePressed('m') || input.takePressed('h') || input.takePressed('escape') || enter) state.screen = 'play';
  } else if (state.screen === 'win') {
    const b = state.winButton;
    if (enter || (clicked && b && input.mouse.x > b.x && input.mouse.x < b.x + b.w && input.mouse.y > b.y && input.mouse.y < b.y + b.h)) state.screen = 'play';
  } else if (state.screen === 'play' && input.takePressed('escape')) {
    state.screen = 'help';
  }
}

// Screenshot staging: ?shot=title|village|lake|ruins|map renders a composed scene.
function stageShot(name) {
  const p = state.player;
  const place = (x, y, dayT) => {
    p.x = x; p.y = y; state.dayT = dayT;
    state.cam.x = clamp(x - view.w / 2, 0, WORLD.w - view.w);
    state.cam.y = clamp(y - view.h / 2, 0, WORLD.h - view.h);
  };
  if (name === 'title') { place(1380, 2620, 0.72); state.screen = 'title'; }
  if (name === 'village') {
    place(990, 2920, 0.36); state.screen = 'play'; state.flags.elderMet = true;
    world.beacons[0].lit = true; p.shards = 3; p.herbs = 1;
    state.dialogue = { name: 'Elder Maren', text: 'Keeper, the five beacons went dark in the storm. Relight them all — and take this parcel to Miller June.' };
  }
  if (name === 'lake') {
    place(2330, 2430, 0.78); state.screen = 'play'; state.flags.elderMet = true;
    p.mode = 'boat'; p.dir = 1; world.beacons[0].lit = true; p.shards = 5;
    state.toast = '⛵ Sailing to Bell Isle at dusk'; state.toastT = 99;
  }
  if (name === 'ruins') {
    place(3720, 1180, 0.62); state.screen = 'play'; state.flags.elderMet = true;
    p.mode = 'horse'; p.dir = 1; p.slash = 0.22; p.aim = -0.4; p.flareT = 0.22;
    world.beacons[0].lit = true; world.beacons[1].lit = true; p.shards = 7;
    state.toast = '🔥 Two beacons lit — the Ember Ruins ahead'; state.toastT = 99;
  }
  if (name === 'map') {
    place(2050, 2900, 0.4); state.screen = 'map'; state.flags.elderMet = true;
    world.beacons[0].lit = true; world.beacons[4].lit = true;
  }
  updateQuest();
  if (name === 'lake') state.objective = { x: 2620, y: 2220 };
  if (name === 'ruins') state.objective = { x: 3980, y: 990 };
}

if (shot) { stageShot(shot); state.frozen = true; }
else {
  // Title backdrop: a slow pan across the vale behind the title.
  state.player.x = 1500; state.player.y = 2500; state.dayT = 0.72;
  state.cam.x = clamp(1500 - view.w / 2, 0, WORLD.w - view.w);
  state.cam.y = clamp(2500 - view.h / 2, 0, WORLD.h - view.h);
  updateQuest();
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  handleScreenInput();
  if (state.screen === 'title' && !shot) {
    state.time += dt;
    state.player.x = 1500 + Math.sin(state.time * 0.05) * 700;
    state.player.y = 2500 + Math.cos(state.time * 0.037) * 420;
    updateCamera(dt);
  } else {
    update(dt);
  }
  drawWorld(ctx, state, view);
  if (state.screen === 'play' || state.screen === 'win') drawHUD(ctx, state, view);
  if (state.screen === 'title') drawTitle(ctx, state, view);
  if (state.screen === 'map') { drawHUD(ctx, state, view); drawMap(ctx, state, view); }
  if (state.screen === 'help') { drawHUD(ctx, state, view); drawHelp(ctx, state, view); }
  if (state.screen === 'win') drawWin(ctx, state, view);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local play-testing in devtools; not used by the game itself.
window.__emberfall = state;
