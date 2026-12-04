// game.js — the mission simulation: routes, scans, discoveries, log.
// One job: game state and rules. Rendering lives in render.js; this file
// never touches the canvas.

import { SYSTEMS, SYSTEM_BY_ID, ADJACENT, lightYears } from './chart.js';
import { SHIPS, freshShipStates, shipScore } from './fleet.js';
import { legPrice, planRoute, planText, SCAN_COST, START_FUEL, MISSION_SECONDS, WIN_DISCOVERIES, TOTAL_MEDALS } from './rules.js';
import { mulberry32 } from './rng.js';

export const PHASE = { PLAY: 'play', WIN: 'win', LOSE: 'lose' };

export class Game {
  constructor(seed = 20261204) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.reset();
  }

  reset() {
    this.time = 0;                 // mission seconds elapsed
    this.fuel = START_FUEL;        // shared fleet fuel
    this.score = 0;
    this.phase = PHASE.PLAY;
    this.paused = false;
    this.overlay = 'none';         // 'none' | 'tables'
    this.ships = freshShipStates();
    this.selected = 0;             // flagship index
    this.charted = new Set(['solara']);
    this.found = new Set();        // discovery system ids collected
    this.log = [];
    this.banner = null;            // { text, sub, until }
    this.scanPulse = null;         // { x, y, t } expanding scan ring
    this.aiTimer = 0;              // autopilot decision clock
    this.playerPlan = null;        // current flagship plan (for the planner bar)
    this.hint = '';
    this.addLog('MISSION START — 12 ships docked at SOLARA PRIME.', 'info');
    this.addLog('RULE: SLINGSHOT ×1.4 — fly a gravity well, arrive 40% faster.', 'rule');
    this.addLog('Chart all 12 systems or find 8 discoveries before fuel or time runs out.', 'info');
  }

  get flagship() { return this.ships[this.selected]; }
  get medals() { return this.charted.size + this.found.size; }
  get discoveries() { return this.found.size; }
  get totalMedals() { return TOTAL_MEDALS; }

  addLog(text, kind = 'info') {
    this.log.unshift({ t: this.time, text, kind });
    if (this.log.length > 9) this.log.length = 9;
  }

  showBanner(text, sub, seconds = 4) {
    this.banner = { text, sub, until: this.time + seconds };
  }

  // --- commanding -------------------------------------------------------

  selectShip(index) {
    if (index < 0 || index >= SHIPS.length) return false;
    this.selected = index;
    const ship = this.ships[index];
    this.playerPlan = ship.route.length > 0
      ? planRoute(ship.system, ship.route[ship.route.length - 1])
      : null;
    this.hint = `${ship.name} selected — click a system to plot its jump.`;
    return true;
  }

  // Plot the flagship's route to a system. Returns true when a route was set.
  plotRoute(systemId) {
    const ship = this.flagship;
    if (this.phase !== PHASE.PLAY || this.paused) return false;
    if (systemId === ship.system && ship.route.length === 0) {
      this.hint = `${ship.name} is already at ${SYSTEM_BY_ID[systemId].name}.`;
      return false;
    }
    const plan = planRoute(ship.system, systemId);
    if (!plan || plan.legs.length === 0) {
      this.hint = `No lane to ${SYSTEM_BY_ID[systemId].name}.`;
      return false;
    }
    if (plan.fuel > this.fuel) {
      this.hint = `NOT ENOUGH FUEL — route needs ${plan.fuel}, fleet holds ${Math.floor(this.fuel)}. Scan a derelict or harvest gas first.`;
      this.showBanner('NOT ENOUGH FUEL', `Route needs ${plan.fuel} FUEL — fleet holds ${Math.floor(this.fuel)}`, 4);
      return false;
    }
    this.fuel -= plan.fuel;
    ship.route = plan.legs.map((l) => l.to);
    this.playerPlan = plan;
    this.startLeg(ship);
    this.addLog(planText(ship.name, plan), 'route');
    return true;
  }

  // Begin the next leg of a ship's route.
  startLeg(ship) {
    if (ship.route.length === 0) { ship.legTo = null; return; }
    const to = ship.route[0];
    const leg = legPrice(ship.system, to);
    ship.legFrom = ship.system;
    ship.legTo = to;
    ship.legT = 0;
    ship.legDur = leg.seconds;
  }

  // --- scanning & discoveries -------------------------------------------

  // Scan from the flagship's current system. A scan answers: it reveals
  // the hidden discovery at the flagship's system (or the nearest system
  // inside scan range) and pays out its reward at once.
  scan() {
    const ship = this.flagship;
    if (this.phase !== PHASE.PLAY || this.paused) return false;
    if (this.fuel < SCAN_COST) {
      this.hint = `SCAN NEEDS ${SCAN_COST} FUEL — fleet holds ${Math.floor(this.fuel)}.`;
      return false;
    }
    this.fuel -= SCAN_COST;
    const here = SYSTEM_BY_ID[ship.system];
    this.scanPulse = { x: here.x, y: here.y, t: 0 };
    const target = this.found.has(ship.system) ? null : ship.system;
    if (!target) {
      this.addLog(`SCAN ${here.name}: nothing new — discovery already logged.`, 'scan');
      this.hint = `Scan complete — ${here.name} already charted and looted.`;
      return true;
    }
    this.collectDiscovery(ship, target);
    return true;
  }

  collectDiscovery(ship, systemId) {
    const system = SYSTEM_BY_ID[systemId];
    const d = system.discovery;
    this.found.add(systemId);
    ship.discoveries += 1;
    if (d.kind === 'fuel') this.fuel += d.amount;
    if (d.kind === 'pts') this.score += d.amount;
    if (d.kind === 'medal') this.score += 100;
    this.score += 50; // every discovery also banks 50 pts
    const reward = d.kind === 'fuel' ? `+${d.amount} FUEL` : d.kind === 'pts' ? `+${d.amount} PTS` : '+1 MEDAL · +100 PTS';
    this.addLog(`DISCOVERY — ${system.name}: ${d.text} ${reward}`, 'find');
    this.showBanner(`DISCOVERY: ${d.text.toUpperCase()}`, `${system.name} · ${reward} · ${this.found.size}/12 discoveries`, 5);
  }

  // --- simulation ---------------------------------------------------------

  update(dt) {
    if (this.paused || this.phase !== PHASE.PLAY) {
      if (this.scanPulse) this.scanPulse.t += dt;
      return;
    }
    this.time += dt;
    if (this.scanPulse) {
      this.scanPulse.t += dt;
      if (this.scanPulse.t > 1.6) this.scanPulse = null;
    }
    if (this.banner && this.time > this.banner.until) this.banner = null;

    // Move every ship along its current leg. Progress is time-based:
    // legT advances dt / legDur, so a slingshot leg (shorter legDur)
    // visibly arrives sooner — thrust and drift you can see.
    for (const ship of this.ships) {
      if (!ship.legTo) continue;
      const from = SYSTEM_BY_ID[ship.legFrom];
      const to = SYSTEM_BY_ID[ship.legTo];
      ship.legT = Math.min(1, ship.legT + dt / ship.legDur);
      const t = ship.legT;
      // Slight arc so jumps read as thrust-and-drift, not a straight slide.
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2 - 26;
      const ix = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * mx + t * t * to.x;
      const iy = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * my + t * t * to.y;
      ship.x = ix;
      ship.y = iy;
      if (ship.legT >= 1) this.arrive(ship);
    }

    // Autopilot: idle AI ships pick a next uncharted neighbour every while.
    this.aiTimer += dt;
    if (this.aiTimer > 7) {
      this.aiTimer = 0;
      for (let i = 1; i < this.ships.length; i++) {
        const ship = this.ships[i];
        if (ship.legTo || ship.route.length > 0) continue;
        const options = ADJACENT[ship.system]
          .map((e) => e.to)
          .filter((id) => !this.charted.has(id) || this.rng() < 0.25);
        if (options.length === 0) continue;
        const next = options[Math.floor(this.rng() * options.length)];
        ship.route = [next];
        this.startLeg(ship);
      }
    }

    // End conditions.
    if (this.charted.size >= 12 || this.found.size >= WIN_DISCOVERIES) {
      this.phase = PHASE.WIN;
      this.score += Math.floor(this.fuel);
      this.showBanner('MISSION COMPLETE', `${this.charted.size}/12 systems charted · ${this.found.size}/12 discoveries · SCORE ${this.score}`, 999);
      this.addLog(`MISSION COMPLETE — final score ${this.score}.`, 'find');
    } else if (this.fuel <= 0) {
      this.phase = PHASE.LOSE;
      this.showBanner('OUT OF FUEL', `Fleet stranded at ${this.charted.size}/12 systems · SCORE ${this.score}`, 999);
      this.addLog('OUT OF FUEL — the fleet is stranded.', 'info');
    } else if (this.time >= MISSION_SECONDS) {
      this.phase = PHASE.LOSE;
      this.showBanner('TIME UP', `Mission clock hit 04:00 at ${this.charted.size}/12 systems · SCORE ${this.score}`, 999);
      this.addLog('TIME UP — the mission window closed.', 'info');
    }
  }

  // A ship finishes a leg: chart the system, log it, collect AI discoveries.
  arrive(ship) {
    const to = ship.legTo;
    const system = SYSTEM_BY_ID[to];
    ship.system = to;
    ship.route.shift();
    ship.legTo = null;
    ship.legT = 0;
    // Light-years bank on arrival, not at departure: the score only counts
    // distance actually flown.
    ship.lyFlown += lightYears(SYSTEM_BY_ID[ship.legFrom], system);
    // Dock on the ship's own berth so ships sharing a system stay visible.
    ship.x = system.x + ship.ox;
    ship.y = system.y + ship.oy;
    const first = !this.charted.has(to);
    if (first) {
      this.charted.add(to);
      if (!ship.visited.includes(to)) ship.visited.push(to);
      this.score += 25;
      this.addLog(`${ship.name} charted ${system.name} (+25 PTS, +1 MEDAL).`, 'chart');
      // AI ships bank their own discoveries quietly; the flagship's are
      // found by scanning, so the player still has a decision to make.
      if (ship.index !== this.selected && !this.found.has(to) && this.rng() < 0.6) {
        this.collectDiscovery(ship, to);
      }
    }
    if (ship.route.length > 0) this.startLeg(ship);
    else if (ship.index === this.selected) this.playerPlan = null;
  }

  // --- helpers for the renderer and the self-test -------------------------

  flagshipPlanText() {
    if (!this.playerPlan) return `${this.flagship.name}: HOLDING AT ${SYSTEM_BY_ID[this.flagship.system].name} — click a system to plot a jump.`;
    return planText(this.flagship.name, this.playerPlan);
  }

  clockText() {
    const left = Math.max(0, MISSION_SECONDS - this.time);
    const m = Math.floor(left / 60);
    const s = Math.floor(left % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // Counts for the title bar totals line.
  totals() {
    return {
      systems: SYSTEMS.length,
      lanes: 18,
      ships: SHIPS.length,
      namedLanes: 9,
      hazards: 6,
      medals: TOTAL_MEDALS,
    };
  }
}
