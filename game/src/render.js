// render.js — every pixel of STAR CHART COMMAND.
// One job: draw the game state on the canvas. It reads game state and
// never mutates it. Layout is fixed at 1280×720 so screenshots are
// deterministic; the page scales the canvas to the window.

import { SYSTEMS, LANES, HAZARDS, SYSTEM_BY_ID, ADJACENT, lightYears } from './chart.js';
import { SHIPS, standings, shipScore } from './fleet.js';
import { legPrice, hazardRule } from './rules.js';
import { mulberry32 } from './rng.js';

export const W = 1280;
export const H = 720;
export const CHART = { x: 16, y: 72, w: 856, h: 584 };
export const PANEL = { x: 884, y: 72, w: 380, h: 584 };
export const BUTTONS = [
  { id: 'scan',    label: 'SCAN',    key: 'S',     x: 896,  y: 596, w: 86, h: 40 },
  { id: 'tables',  label: 'TABLES',  key: 'T',     x: 990,  y: 596, w: 86, h: 40 },
  { id: 'pause',   label: 'PAUSE',   key: 'Space', x: 1084, y: 596, w: 86, h: 40 },
  { id: 'restart', label: 'RESTART', key: 'R',     x: 1178, y: 596, w: 74, h: 40 },
];

const INK = '#eef2ff';
const DIM = '#9fb0d8';
const GOLD = '#ffd166';
const PANEL_BG = 'rgba(8, 14, 40, 0.88)';
const PANEL_LINE = '#3b4a7a';

// 220 fixed stars, seeded so every load paints the same sky.
const STARS = (() => {
  const rng = mulberry32(20261204);
  const out = [];
  for (let i = 0; i < 220; i++) {
    out.push({ x: rng() * W, y: rng() * H, r: 0.5 + rng() * 1.6, a: 0.35 + rng() * 0.65 });
  }
  return out;
})();

function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function outlinedText(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(5, 8, 24, 0.9)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PANEL_BG;
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(x, y, w, 3);
    text(ctx, title, x + 12, y + 16, 'bold 14px system-ui, sans-serif', GOLD);
  }
}

// --- the chart ------------------------------------------------------------

export function drawStarfield(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1330');
  g.addColorStop(1, '#141d4e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const s of STARS) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawHazards(ctx, now) {
  for (const hz of HAZARDS) {
    const fill = hz.kind === 'nebula' ? 'rgba(192, 132, 252, 0.16)'
      : hz.kind === 'well' ? 'rgba(232, 121, 249, 0.14)' : 'rgba(251, 191, 36, 0.10)';
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = hz.kind === 'nebula' ? '#c084fc' : hz.kind === 'well' ? '#e879f9' : '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Name only, inside the zone near its top edge: the full rule lives in
    // the bottom bar, and a label under the zone collided with the system's
    // own name plate (every zone is centred on a system).
    outlinedText(ctx, hz.name, hz.x, hz.y - hz.r + 16, 'bold 10px system-ui, sans-serif', '#ffffff', 'center');
  }
}

export function drawLanes(ctx, game) {
  for (const lane of LANES) {
    const a = SYSTEM_BY_ID[lane.a];
    const b = SYSTEM_BY_ID[lane.b];
    const isPlanned = game.flagship.route.length > 0 && isLaneOnRoute(game, lane);
    ctx.strokeStyle = lane.hazard === 'nebula' ? 'rgba(192, 132, 252, 0.55)'
      : lane.hazard === 'well' ? 'rgba(232, 121, 249, 0.55)'
      : lane.hazard === 'wind' ? 'rgba(251, 191, 36, 0.5)' : 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = isPlanned ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (lane.name) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const tw = ctx.measureText(lane.name).width + 10;
      ctx.fillStyle = 'rgba(5, 8, 24, 0.85)';
      ctx.fillRect(mx - tw / 2, my - 9, tw, 16);
      text(ctx, lane.name, mx, my + 1, 'bold 11px system-ui, sans-serif', '#dbe4ff', 'center');
    }
  }
}

function isLaneOnRoute(game, lane) {
  const ship = game.flagship;
  const stops = [ship.system, ...ship.route];
  for (let i = 0; i + 1 < stops.length; i++) {
    if ((stops[i] === lane.a && stops[i + 1] === lane.b) || (stops[i] === lane.b && stops[i + 1] === lane.a)) return true;
  }
  return false;
}

// One drawn shape per system kind, so every place reads as a place.
export function drawSystemShape(ctx, shape, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  if (shape === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.42;
      ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'binary') {
    ctx.beginPath(); ctx.arc(-r * 0.45, -r * 0.3, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.5, r * 0.35, r * 0.7, 0, Math.PI * 2); ctx.fill();
  } else if (shape === 'cloud') {
    ctx.globalAlpha = 0.85;
    for (const [dx, dy, rr] of [[-0.5, 0.1, 0.7], [0.3, -0.35, 0.8], [0.55, 0.35, 0.6], [0, 0, 0.9]]) {
      ctx.beginPath(); ctx.arc(dx * r, dy * r, rr * r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (shape === 'gate') {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-r * 0.28, -r * 0.28, r * 0.56, r * 0.56);
  } else if (shape === 'planet') {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.25, r * 0.35, -0.4, 0, Math.PI * 2); ctx.stroke();
  } else if (shape === 'hole') {
    ctx.fillStyle = '#05081a';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.35, r * 0.4, -0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (shape === 'belt') {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(ang) * r * 1.1, Math.sin(ang) * r * 1.1, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (shape === 'giant') {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(5, 8, 24, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r, -r * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r, r * 0.25); ctx.lineTo(r, r * 0.25); ctx.stroke();
  } else { // station
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#05081a';
    ctx.fillRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6);
  }
  ctx.restore();
}

export function drawSystems(ctx, game, now) {
  for (const s of SYSTEMS) {
    const charted = game.charted.has(s.id);
    const found = game.found.has(s.id);
    const isDest = game.flagship.route.length > 0 && game.flagship.route[game.flagship.route.length - 1] === s.id;
    if (isDest) {
      const pulse = 1 + 0.12 * Math.sin(now * 4);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (s.r + 12) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawSystemShape(ctx, s.shape, s.x, s.y, s.r, s.color);
    if (found) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(s.x + s.r + 4, s.y - s.r - 2, 7, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, '★', s.x + s.r + 4, s.y - s.r - 1, 'bold 10px system-ui, sans-serif', '#05081a', 'center');
    }
    const label = charted ? s.name : `${s.name} ?`;
    outlinedText(ctx, label, s.x, s.y + s.r + 13, 'bold 13px system-ui, sans-serif', charted ? '#ffffff' : '#9fb0d8', 'center');
    text(ctx, s.kind, s.x, s.y + s.r + 27, '11px system-ui, sans-serif', DIM, 'center');
  }
}

export function drawShips(ctx, game, now) {
  for (const ship of game.ships) {
    const selected = ship.index === game.selected;
    let angle = -Math.PI / 2;
    if (ship.legTo) {
      const from = SYSTEM_BY_ID[ship.legFrom];
      const to = SYSTEM_BY_ID[ship.legTo];
      angle = Math.atan2(to.y - from.y, to.x - from.x);
    }
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(angle + Math.PI / 2);
    // Engine glow while thrusting.
    if (ship.legTo) {
      const flick = 6 + Math.sin(now * 18 + ship.index) * 2;
      ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-3.5, 8);
      ctx.lineTo(0, 8 + flick);
      ctx.lineTo(3.5, 8);
      ctx.closePath();
      ctx.fill();
    }
    // Ship silhouette: a dart the player can recognise at a glance.
    ctx.fillStyle = ship.color;
    ctx.strokeStyle = '#05081a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(6.5, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 16, 0, Math.PI * 2);
      ctx.stroke();
      outlinedText(ctx, ship.name, ship.x, ship.y - 24, 'bold 13px system-ui, sans-serif', '#ffffff', 'center');
    }
  }
}

export function drawRoute(ctx, game, now) {
  const ship = game.flagship;
  if (ship.route.length === 0) return;
  const stops = [ship.system, ...ship.route];
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -now * 22;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  for (const id of ship.route) {
    const s = SYSTEM_BY_ID[id];
    ctx.lineTo(s.x, s.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  for (const id of ship.route) {
    const s = SYSTEM_BY_ID[id];
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (game.playerPlan) {
    const dest = SYSTEM_BY_ID[ship.route[ship.route.length - 1]];
    const worst = game.playerPlan.legs.find((l) => l.hazard === 'well');
    const line = worst
      ? `SLINGSHOT ×1.4 → ${worst.speed} km/s · ${game.playerPlan.fuel} FUEL · ETA ${game.playerPlan.seconds}s`
      : `${game.playerPlan.fuel} FUEL · ETA ${game.playerPlan.seconds}s`;
    // Offset right of the destination so the discovery banner (centred on
    // the chart) never covers the arithmetic.
    const lx = Math.min(dest.x + 70, CHART.x + CHART.w - 80);
    outlinedText(ctx, line, lx, dest.y - dest.r - 26, 'bold 14px system-ui, sans-serif', GOLD, 'center');
  }
}

export function drawScanPulse(ctx, game) {
  const p = game.scanPulse;
  if (!p) return;
  const t = p.t / 1.6;
  ctx.strokeStyle = `rgba(125, 211, 252, ${1 - t})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 20 + t * 190, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(125, 211, 252, ${(1 - t) * 0.6})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 20 + t * 120, 0, Math.PI * 2);
  ctx.stroke();
}

// --- HUD, panels, overlays -------------------------------------------------

export function drawHud(ctx, game) {
  ctx.fillStyle = 'rgba(8, 14, 40, 0.92)';
  ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 64, W, 2);
  text(ctx, 'STAR CHART COMMAND', 16, 22, 'bold 24px system-ui, sans-serif', '#ffffff');
  const t = game.totals();
  text(ctx, `${t.systems} SYSTEMS × ${t.lanes} LANES × ${t.ships} SHIPS × ${t.namedLanes} NAMED LANES × ${t.hazards} HAZARDS × ${t.medals} MEDALS`,
    16, 48, 'bold 13px system-ui, sans-serif', GOLD);
  const figures = [
    ['FUEL', `${Math.floor(game.fuel)}`, game.fuel < 80 ? '#ff6b6b' : '#ffffff'],
    ['TIME LEFT', game.clockText(), '#ffffff'],
    ['SCORE', `${game.score}`, '#ffffff'],
    ['DISCOVERIES', `${game.discoveries}/12`, '#ffffff'],
    ['MEDALS', `${game.medals}/24`, GOLD],
  ];
  let x = 640;
  const widths = [100, 130, 110, 140, 0];
  figures.forEach(([label, value, color], i) => {
    text(ctx, label, x, 18, 'bold 11px system-ui, sans-serif', DIM, 'left');
    text(ctx, value, x, 44, 'bold 26px system-ui, sans-serif', color, 'left');
    x += widths[i];
  });
}

export function drawDiscoveryLog(ctx, game) {
  panel(ctx, PANEL.x, PANEL.y, PANEL.w, 300, 'DISCOVERY LOG — WHAT WAS FOUND');
  const kinds = { find: '#ffd166', chart: '#4ade80', route: '#7dd3fc', scan: '#7dd3fc', rule: '#c084fc', info: '#eef2ff' };
  let y = PANEL.y + 44;
  if (game.log.length === 0) {
    text(ctx, 'No finds yet — scan a system to reveal its secret.', PANEL.x + 12, y, '13px system-ui, sans-serif', DIM);
  }
  for (const entry of game.log.slice(0, 7)) {
    const mm = String(Math.floor(entry.t / 60)).padStart(2, '0');
    const ss = String(Math.floor(entry.t % 60)).padStart(2, '0');
    text(ctx, `${mm}:${ss}`, PANEL.x + 12, y, 'bold 12px system-ui, sans-serif', DIM);
    const wrapped = wrapLine(ctx, entry.text, PANEL.w - 66, '13px system-ui, sans-serif');
    text(ctx, wrapped[0], PANEL.x + 58, y, '13px system-ui, sans-serif', kinds[entry.kind] || INK);
    if (wrapped[1]) text(ctx, wrapped[1], PANEL.x + 58, y + 16, '13px system-ui, sans-serif', kinds[entry.kind] || INK);
    y += wrapped[1] ? 38 : 22;
    if (y > PANEL.y + 290) break;
  }
  // Selected ship card.
  const ship = game.flagship;
  const cardY = PANEL.y + 312;
  panel(ctx, PANEL.x, cardY, PANEL.w, 112, `FLAGSHIP — ${ship.name}`);
  text(ctx, `${ship.cls} · at ${SYSTEM_BY_ID[ship.system].name}`, PANEL.x + 12, cardY + 44, '13px system-ui, sans-serif', INK);
  text(ctx, `Finds ${ship.discoveries} · Systems ${ship.visited.length}/12 · ${Math.round(ship.lyFlown)} ly · Score ${shipScore(ship)}`,
    PANEL.x + 12, cardY + 66, '13px system-ui, sans-serif', DIM);
  const hint = game.hint || 'Click a system to jump · keys 1–= pick a ship.';
  text(ctx, fitText(ctx, hint, PANEL.w - 24, '12px system-ui, sans-serif'),
    PANEL.x + 12, cardY + 90, '12px system-ui, sans-serif', GOLD);
  // Buttons.
  for (const b of BUTTONS) {
    const active = (b.id === 'pause' && game.paused) || (b.id === 'tables' && game.overlay === 'tables');
    ctx.fillStyle = active ? GOLD : 'rgba(59, 74, 122, 0.9)';
    ctx.strokeStyle = '#9fb0d8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 6);
    ctx.fill();
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 'bold 13px system-ui, sans-serif', active ? '#05081a' : '#ffffff', 'center');
  }
  // Control hints in the gap between the flagship card and the buttons.
  text(ctx, 'Click a ship to command it · click a system to jump', PANEL.x + 12, 528, '12px system-ui, sans-serif', DIM);
  text(ctx, 'S scan · T tables · Space pause · R restart', PANEL.x + 12, 550, '12px system-ui, sans-serif', DIM);
}

function fitText(ctx, s, maxWidth, font) {
  ctx.font = font;
  if (ctx.measureText(s).width <= maxWidth) return s;
  let cut = s;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

// Wrap to at most two lines; the second line is truncated with an ellipsis
// so log text never spills past the panel edge.
function wrapLine(ctx, s, maxWidth, font) {
  ctx.font = font;
  if (ctx.measureText(s).width <= maxWidth) return [s];
  const words = s.split(' ');
  let first = '';
  let i = 0;
  for (; i < words.length; i++) {
    const trial = first ? `${first} ${words[i]}` : words[i];
    if (ctx.measureText(trial).width <= maxWidth) first = trial;
    else break;
  }
  if (!first) first = words[0];
  const rest = words.slice(i).join(' ');
  return [first, rest ? fitText(ctx, rest, maxWidth, font) : ''];
}

export function drawPlanner(ctx, game) {
  ctx.fillStyle = 'rgba(8, 14, 40, 0.92)';
  ctx.fillRect(0, 664, W, 56);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 664, W, 2);
  text(ctx, 'RULE: SLINGSHOT ×1.4 — fly a gravity well, arrive 40% faster, burn 20% less fuel.  NEBULA: FUEL ×2 · SPEED ×0.6.  SOLAR WIND: FUEL +12.',
    16, 682, 'bold 13px system-ui, sans-serif', GOLD);
  text(ctx, fitText(ctx, game.flagshipPlanText(), W - 32, 'bold 15px system-ui, sans-serif'), 16, 706, 'bold 15px system-ui, sans-serif', '#ffffff');
}

export function drawBanner(ctx, game) {
  if (!game.banner) return;
  const cx = CHART.x + CHART.w / 2;
  const w = 480;
  ctx.fillStyle = 'rgba(5, 8, 24, 0.92)';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, 84, w, 64, 8);
  ctx.fill();
  ctx.stroke();
  text(ctx, game.banner.text, cx, 106, 'bold 22px system-ui, sans-serif', GOLD, 'center');
  text(ctx, game.banner.sub, cx, 132, 'bold 14px system-ui, sans-serif', '#ffffff', 'center');
}

// --- ATLAS census + P1–P12 standings overlay --------------------------------

export function drawTables(ctx, game) {
  ctx.fillStyle = 'rgba(5, 8, 24, 0.9)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'ATLAS — EVERY SYSTEM, EVERY SHIP  (press T to close)', 40, 40, 'bold 22px system-ui, sans-serif', '#ffffff');
  // Census, left.
  panel(ctx, 40, 64, 640, 600, 'ATLAS CENSUS — 12 SYSTEMS');
  text(ctx, 'SYSTEM', 56, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'KIND', 320, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'LANES', 440, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'HAZARD', 500, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'STATUS', 600, 100, 'bold 12px system-ui, sans-serif', DIM);
  let y = 128;
  for (const s of SYSTEMS) {
    drawSystemShape(ctx, s.shape, 66, y, 10, s.color);
    text(ctx, s.name, 84, y, 'bold 14px system-ui, sans-serif', '#ffffff');
    text(ctx, s.kind, 320, y, '13px system-ui, sans-serif', DIM);
    text(ctx, `${ADJACENT[s.id].length}`, 448, y, '13px system-ui, sans-serif', INK, 'center');
    const laneHazards = [...new Set(ADJACENT[s.id].map((e) => e.lane.hazard).filter(Boolean))];
    const code = { nebula: 'NEB', well: 'WEL', wind: 'WND' };
    text(ctx, laneHazards.length ? laneHazards.map((h) => code[h]).join('+') : '—', 500, y, '13px system-ui, sans-serif', INK);
    const status = game.found.has(s.id) ? '★ FOUND' : game.charted.has(s.id) ? 'CHARTED' : '—';
    text(ctx, status, 600, y, 'bold 13px system-ui, sans-serif', game.found.has(s.id) ? GOLD : game.charted.has(s.id) ? '#4ade80' : DIM);
    y += 40;
  }
  text(ctx, 'Shape = place: star, binary, cloud, gate, planet, hole, belt, giant, station.', 56, 600, '12px system-ui, sans-serif', DIM);
  text(ctx, 'Hazard: NEB = nebula FUEL ×2 · WEL = well SLINGSHOT ×1.4 · WND = wind FUEL +12.', 56, 620, '12px system-ui, sans-serif', DIM);
  // Standings, right.
  panel(ctx, 700, 64, 540, 600, 'FLEET STANDINGS — P1–P12');
  text(ctx, 'POS', 716, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'SHIP', 760, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'AT', 950, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'FINDS', 1070, 100, 'bold 12px system-ui, sans-serif', DIM);
  text(ctx, 'SCORE', 1160, 100, 'bold 12px system-ui, sans-serif', DIM);
  const rows = standings(game.ships);
  y = 128;
  rows.forEach((ship, i) => {
    const isFlag = ship.index === game.selected;
    if (isFlag) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.14)';
      ctx.fillRect(708, y - 18, 524, 34);
    }
    text(ctx, `P${i + 1}`, 716, y, 'bold 14px system-ui, sans-serif', i < 3 ? GOLD : INK);
    text(ctx, ship.name + (isFlag ? ' ★' : ''), 760, y, 'bold 14px system-ui, sans-serif', ship.color);
    text(ctx, SYSTEM_BY_ID[ship.system].name, 950, y, '13px system-ui, sans-serif', DIM);
    text(ctx, `${ship.discoveries}`, 1070, y, '13px system-ui, sans-serif', INK, 'center');
    text(ctx, `${ship.score}`, 1160, y, 'bold 14px system-ui, sans-serif', '#ffffff', 'center');
    y += 40;
  });
  text(ctx, 'Score = discoveries ×100 + systems ×25 + light-years flown.', 716, 620, '12px system-ui, sans-serif', DIM);
}

export function drawEndScreen(ctx, game) {
  if (game.phase === 'play') return;
  const win = game.phase === 'win';
  ctx.fillStyle = 'rgba(5, 8, 24, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  text(ctx, win ? 'MISSION COMPLETE' : game.fuel <= 0 ? 'OUT OF FUEL' : 'TIME UP', cx, 300, 'bold 44px system-ui, sans-serif', win ? GOLD : '#ff6b6b', 'center');
  text(ctx, `${game.charted.size}/12 systems charted · ${game.discoveries}/12 discoveries · ${game.medals}/24 medals · SCORE ${game.score}`,
    cx, 350, 'bold 20px system-ui, sans-serif', '#ffffff', 'center');
  text(ctx, 'Press R to fly the mission again.', cx, 392, '16px system-ui, sans-serif', DIM, 'center');
}

// --- one frame ----------------------------------------------------------------

export function drawFrame(ctx, game, now) {
  drawStarfield(ctx);
  drawHazards(ctx, now);
  drawLanes(ctx, game);
  drawSystems(ctx, game, now);
  drawRoute(ctx, game, now);
  drawShips(ctx, game, now);
  drawScanPulse(ctx, game);
  drawHud(ctx, game);
  drawDiscoveryLog(ctx, game);
  drawPlanner(ctx, game);
  drawBanner(ctx, game);
  if (game.overlay === 'tables') drawTables(ctx, game);
  drawEndScreen(ctx, game);
}
