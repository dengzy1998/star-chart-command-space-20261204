// fleet.js — the 12-ship fleet and the P1–P12 standings.
// One job: ship data and the live standings table. The player's flagship
// is ship 0; the other 11 fly on autopilot so the standings race is alive
// while the player commands.

// 12 named ships. `drive` is a small speed factor (0.95–1.10) so the
// standings spread out; `eff` is a fuel-efficiency factor for the flagship.
export const SHIPS = [
  { name: 'ISS VANGUARD',  cls: 'Command cruiser',  color: '#ffd166', drive: 1.00, eff: 1.00 },
  { name: 'ISS LONGLIGHT', cls: 'Survey frigate',   color: '#7dd3fc', drive: 1.08, eff: 1.00 },
  { name: 'ISS KESTREL',   cls: 'Scout',            color: '#f472b6', drive: 1.10, eff: 1.00 },
  { name: 'ISS MERIDIAN',  cls: 'Carrier',          color: '#a5f3fc', drive: 0.95, eff: 1.00 },
  { name: 'ISS TEMPEST',   cls: 'Escort',           color: '#fb923c', drive: 1.06, eff: 1.00 },
  { name: 'ISS HALCYON',   cls: 'Science vessel',   color: '#c084fc', drive: 1.02, eff: 1.00 },
  { name: 'ISS EMBER',     cls: 'Tanker',           color: '#facc15', drive: 0.97, eff: 1.00 },
  { name: 'ISS WAYFARER',  cls: 'Explorer',         color: '#4ade80', drive: 1.07, eff: 1.00 },
  { name: 'ISS SENTINEL',  cls: 'Guardian',         color: '#94a3b8', drive: 0.98, eff: 1.00 },
  { name: 'ISS LUMEN',     cls: 'Colony ship',      color: '#38bdf8', drive: 0.96, eff: 1.00 },
  { name: 'ISS ZEPHYR',    cls: 'Courier',          color: '#fda4af', drive: 1.09, eff: 1.00 },
  { name: 'ISS TERMINUS',  cls: 'Deep-range ark',   color: '#e879f9', drive: 0.99, eff: 1.00 },
];

// Fresh per-ship runtime state. All 12 ships start docked at SOLARA PRIME,
// each on its own berth offset around the system so the fleet reads as
// 12 ships, not one dot.
export function freshShipStates() {
  return SHIPS.map((ship, i) => {
    const ang = (i / SHIPS.length) * Math.PI * 2 - Math.PI / 2;
    const ox = Math.round(Math.cos(ang) * 26);
    const oy = Math.round(Math.sin(ang) * 26);
    return {
      index: i,
      name: ship.name,
      cls: ship.cls,
      color: ship.color,
      drive: ship.drive,
      eff: ship.eff,
      system: 'solara',
      ox,
      oy,
      x: 170 + ox,
      y: 190 + oy,
      route: [],        // remaining waypoint system ids
      legFrom: null,    // system id the current leg started at
      legTo: null,      // system id the current leg ends at
      legT: 0,          // 0..1 progress along the current leg
      legDur: 0,        // leg duration in seconds
      visited: ['solara'],
      discoveries: 0,
      lyFlown: 0,
      score: 0,
      arrived: false,   // set true the frame a leg completes
    };
  });
}

// Standings score: discoveries count most, then systems charted, then
// light-years flown. One line, visible in the table's header.
export function shipScore(ship) {
  return ship.discoveries * 100 + (ship.visited.length - 1) * 25 + Math.round(ship.lyFlown);
}

// Full P1–P12 standings, best first, ties broken by ship index.
export function standings(ships) {
  return ships
    .map((s) => ({ ...s, score: shipScore(s) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
}
