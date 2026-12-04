// rules.js — the one-line rule and every number behind it.
// One job: price a route. All arithmetic is shown to the player in the
// planner bar, so a number is never left unexplained.
//
// THE RULE (shown in the bottom bar of every frame):
//   "SLINGSHOT ×1.4 — fly a gravity well, arrive 40% faster, burn 20% less fuel."
//   Nebula:  FUEL ×2, SPEED ×0.6.   Solar wind: FUEL +12 per jump.

import { ADJACENT, SYSTEM_BY_ID, lightYears } from './chart.js';

export const BASE_SPEED_KMS = 120; // km/s on a clear lane
export const PX_PER_SECOND = 60;   // chart speed on a clear lane
export const SCAN_COST = 10;       // fuel per scan
export const START_FUEL = 600;
export const MISSION_SECONDS = 240;
export const WIN_DISCOVERIES = 8;  // or chart all 12 systems
export const TOTAL_MEDALS = 24;    // 12 charted systems + 12 discoveries

// Hazard effects, one entry per kind — the same numbers the chart prints.
export const HAZARD_RULES = {
  nebula: { fuelMul: 2,   speedMul: 0.6, fuelAdd: 0,  label: 'NEBULA: FUEL ×2 · SPEED ×0.6' },
  well:   { fuelMul: 0.8, speedMul: 1.4, fuelAdd: 0,  label: 'SLINGSHOT ×1.4 · FUEL ×0.8' },
  wind:   { fuelMul: 1,   speedMul: 1,   fuelAdd: 12, label: 'SOLAR WIND: FUEL +12' },
  clear:  { fuelMul: 1,   speedMul: 1,   fuelAdd: 0,  label: 'CLEAR SPACE' },
};

export function hazardRule(kind) {
  return HAZARD_RULES[kind || 'clear'];
}

// Price one lane leg: light-years, fuel, seconds, speed. Fuel is rounded
// up so the planner's number is always the number actually charged.
export function legPrice(fromId, toId) {
  const from = SYSTEM_BY_ID[fromId];
  const to = SYSTEM_BY_ID[toId];
  const edge = ADJACENT[fromId].find((e) => e.to === toId);
  if (!edge) return null;
  const ly = lightYears(from, to);
  const rule = hazardRule(edge.lane.hazard);
  const fuel = Math.ceil(ly * rule.fuelMul) + rule.fuelAdd;
  const speed = Math.round(BASE_SPEED_KMS * rule.speedMul);
  const seconds = Math.max(1, Math.round((ly * 10) / (PX_PER_SECOND * rule.speedMul)));
  return { from: fromId, to: toId, ly, fuel, seconds, speed, hazard: edge.lane.hazard, laneName: edge.lane.name, rule: rule.label };
}

// Cheapest-fuel route between two systems (Dijkstra over fuel cost).
// Returns { legs: [legPrice...], fuel, seconds } or null when unreachable.
export function planRoute(fromId, toId) {
  if (fromId === toId) return { legs: [], fuel: 0, seconds: 0 };
  const cost = { [fromId]: 0 };
  const prev = {};
  const done = new Set();
  for (;;) {
    let best = null;
    for (const id of Object.keys(cost)) {
      if (!done.has(id) && (best === null || cost[id] < cost[best])) best = id;
    }
    if (best === null) return null;
    if (best === toId) break;
    done.add(best);
    for (const edge of ADJACENT[best]) {
      const leg = legPrice(best, edge.to);
      const next = cost[best] + leg.fuel;
      if (cost[edge.to] === undefined || next < cost[edge.to]) {
        cost[edge.to] = next;
        prev[edge.to] = best;
      }
    }
  }
  const path = [toId];
  while (path[0] !== fromId) path.unshift(prev[path[0]]);
  const legs = [];
  for (let i = 0; i + 1 < path.length; i++) legs.push(legPrice(path[i], path[i + 1]));
  return {
    legs,
    fuel: legs.reduce((s, l) => s + l.fuel, 0),
    seconds: legs.reduce((s, l) => s + l.seconds, 0),
  };
}

// One-line planner text for the bottom bar, with the arithmetic visible.
export function planText(shipName, plan) {
  if (!plan || plan.legs.length === 0) return `${shipName}: HOLDING — pick a destination system.`;
  const hops = plan.legs.map((l) => {
    const a = SYSTEM_BY_ID[l.from].name;
    const b = SYSTEM_BY_ID[l.to].name;
    const haz = l.hazard ? ` [${l.hazard.toUpperCase()}]` : '';
    return `${a} → ${b}${haz}`;
  }).join(' · ');
  const worst = plan.legs.find((l) => l.hazard === 'well');
  const sling = worst ? ` · SLINGSHOT ×1.4 → ${worst.speed} km/s` : '';
  return `${shipName}: ${hops} — ${plan.fuel} FUEL · ETA ${plan.seconds}s${sling}`;
}
