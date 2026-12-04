// chart.js — the star chart itself: 12 named systems, 18 lanes, 6 hazards.
// One job: the map data. No logic lives here; rules.js prices the lanes
// and game.js moves ships along them.

// Every system: id, name, chart position, kind, drawn shape, colour,
// and the one hidden discovery waiting there.
export const SYSTEMS = [
  { id: 'solara',   name: 'SOLARA PRIME',  x: 170, y: 190, kind: 'G-type star',   shape: 'star',    color: '#ffd166', r: 17, discovery: { kind: 'fuel',  text: 'Solar Array Cache',  amount: 60,  note: '+60 FUEL' } },
  { id: 'kestrel',  name: 'KESTREL REACH', x: 360, y: 130, kind: 'Binary stars',  shape: 'binary',  color: '#7dd3fc', r: 15, discovery: { kind: 'pts',   text: 'Twin-Star Anomaly',  amount: 150, note: '+150 PTS' } },
  { id: 'veyl',     name: 'VEYL NEBULA',   x: 540, y: 150, kind: 'Nebula cloud',  shape: 'cloud',   color: '#c084fc', r: 19, discovery: { kind: 'fuel',  text: 'Derelict Freighter', amount: 40,  note: '+40 FUEL' } },
  { id: 'tarsis',   name: 'TARSIS GATE',   x: 710, y: 140, kind: 'Jump gate',     shape: 'gate',    color: '#f472b6', r: 15, discovery: { kind: 'medal', text: 'Ancient Jump Gate',  amount: 1,   note: '+1 MEDAL' } },
  { id: 'halcyon',  name: 'HALCYON DRIFT', x: 815, y: 270, kind: 'Ice world',     shape: 'planet',  color: '#a5f3fc', r: 14, discovery: { kind: 'pts',   text: 'Ice-Cave Colony',    amount: 200, note: '+200 PTS' } },
  { id: 'emberfall',name: 'EMBERFALL',     x: 745, y: 440, kind: 'Volcanic world',shape: 'planet',  color: '#fb923c', r: 15, discovery: { kind: 'medal', text: 'Magma Forge',        amount: 1,   note: '+1 MEDAL' } },
  { id: 'maw',      name: 'THE MAW',       x: 545, y: 480, kind: 'Black hole',    shape: 'hole',    color: '#e879f9', r: 18, discovery: { kind: 'pts',   text: 'Event-Horizon Data', amount: 300, note: '+300 PTS' } },
  { id: 'cygnus',   name: 'CYGNUS SHELF',  x: 360, y: 490, kind: 'Asteroid belt', shape: 'belt',    color: '#facc15', r: 15, discovery: { kind: 'fuel',  text: 'Ore Vein',           amount: 80,  note: '+80 FUEL' } },
  { id: 'lumen',    name: 'LUMEN COLONY',  x: 190, y: 430, kind: 'Colony world',  shape: 'planet',  color: '#4ade80', r: 14, discovery: { kind: 'pts',   text: 'Lost Colony',        amount: 250, note: '+250 PTS' } },
  { id: 'hollow',   name: 'HOLLOW STAR',   x: 110, y: 300, kind: 'Dead star',     shape: 'star',    color: '#94a3b8', r: 14, discovery: { kind: 'medal', text: 'Black Box Recorder',  amount: 1,   note: '+1 MEDAL' } },
  { id: 'zephyr',   name: 'ZEPHYR EXPANSE',x: 440, y: 310, kind: 'Gas giant',     shape: 'giant',   color: '#38bdf8', r: 20, discovery: { kind: 'fuel',  text: 'Gas Harvest',        amount: 70,  note: '+70 FUEL' } },
  { id: 'terminus', name: 'TERMINUS DEEP', x: 630, y: 610, kind: 'Deep station',  shape: 'station', color: '#fda4af', r: 15, discovery: { kind: 'pts',   text: 'First-Contact Beacon',amount: 400, note: '+400 PTS' } },
];

export const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));

// 18 lanes. `name` marks the 9 named lanes; `hazard` marks the lane's
// hazard kind (null = clear space). Lanes are two-way.
export const LANES = [
  { a: 'solara',   b: 'kestrel',  name: 'Gold Line',      hazard: null },
  { a: 'kestrel',  b: 'veyl',     name: 'Storm Corridor', hazard: 'nebula' },
  { a: 'veyl',     b: 'tarsis',   name: null,             hazard: 'wind' },
  { a: 'tarsis',   b: 'halcyon',  name: 'Gate Road',      hazard: null },
  { a: 'halcyon',  b: 'emberfall',name: null,             hazard: null },
  { a: 'emberfall',b: 'maw',      name: 'Ember Run',      hazard: 'well' },
  { a: 'maw',      b: 'cygnus',   name: "Widow's Thread", hazard: 'well' },
  { a: 'cygnus',   b: 'lumen',    name: null,             hazard: null },
  { a: 'lumen',    b: 'hollow',   name: "Pilgrim's Road", hazard: null },
  { a: 'hollow',   b: 'solara',   name: 'Long Dark',      hazard: 'wind' },
  { a: 'solara',   b: 'zephyr',   name: null,             hazard: null },
  { a: 'zephyr',   b: 'kestrel',  name: 'Halo Arc',       hazard: null },
  { a: 'zephyr',   b: 'veyl',     name: null,             hazard: 'nebula' },
  { a: 'zephyr',   b: 'maw',      name: null,             hazard: 'well' },
  { a: 'zephyr',   b: 'cygnus',   name: 'Beltway',        hazard: null },
  { a: 'zephyr',   b: 'terminus', name: null,             hazard: 'wind' },
  { a: 'terminus', b: 'maw',      name: null,             hazard: null },
  { a: 'terminus', b: 'emberfall',name: null,             hazard: null },
];

// 6 hazard zones drawn on the chart. Each kind carries one visible rule.
export const HAZARDS = [
  { id: 'shroud',  kind: 'nebula', name: 'VEYL SHROUD',  x: 540, y: 150, r: 78, rule: 'FUEL ×2 · SPEED ×0.6' },
  { id: 'dust',    kind: 'nebula', name: 'CYGNUS DUST',  x: 360, y: 490, r: 64, rule: 'FUEL ×2 · SPEED ×0.6' },
  { id: 'maw-well',kind: 'well',   name: 'THE MAW WELL', x: 545, y: 480, r: 58, rule: 'SLINGSHOT ×1.4 · FUEL ×0.8' },
  { id: 'hollow-pull', kind: 'well', name: 'HOLLOW PULL', x: 110, y: 300, r: 52, rule: 'SLINGSHOT ×1.4 · FUEL ×0.8' },
  { id: 'gale',    kind: 'wind',   name: 'SOLAR GALE',   x: 170, y: 190, r: 66, rule: 'FUEL +12 PER JUMP' },
  { id: 'ion',     kind: 'wind',   name: 'ION STORM',    x: 630, y: 610, r: 62, rule: 'FUEL +12 PER JUMP' },
];

// The lane joining two systems, either direction, or null.
export function laneBetween(a, b) {
  return LANES.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)) || null;
}

// Straight-line chart distance in light-years (10 px = 1 ly).
export function lightYears(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.max(1, Math.round(Math.hypot(dx, dy) / 10));
}

// Adjacency list for route finding: system id -> [{to, lane}].
export const ADJACENT = (() => {
  const map = Object.fromEntries(SYSTEMS.map((s) => [s.id, []]));
  for (const lane of LANES) {
    map[lane.a].push({ to: lane.b, lane });
    map[lane.b].push({ to: lane.a, lane });
  }
  return map;
})();
