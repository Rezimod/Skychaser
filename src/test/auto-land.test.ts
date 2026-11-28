// Landing by flying in: the zone's rules (auto-land.ts), the dive the ship
// flies when they say land (flight-approach.ts `dive`), and the flight model
// putting the two together — slow in lands, fast in is told to slow down and
// a fast hit is still a wreck, nothing lands in a jump or in photo mode, and
// a new start (the climb back from a surface) never lands again at once.

import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createFlightSession, createPlayerShip, type FlightBody, type FlightSession, type FlightWorld, type PlayerShipHandle,
} from '@/lib/solar-system/player-ship';
import {
  disarm, isArmed, LAND_COOLDOWN_S, LAND_LAST_RADII, LAND_ZONE_RADII, landCue, landSpeedLimit, makeLandArm, stepLandArm, type LandCheck,
} from '@/lib/solar-system/auto-land';
import {
  approachPose, DIVE_CUT_AT, DIVE_END_RADII, DIVE_MAX_SECONDS, DIVE_MIN_SECONDS, diveBurn, diveHeat, divePose, diveSeconds,
} from '@/lib/solar-system/flight-approach';
import { LANDING_SITES } from '@/lib/solar-system/world-profiles';
import type { AlienHandle } from '@/lib/solar-system/aliens';

const DT = 1 / 60;
const EARTH_R = 0.028;
/** The kestrel's cruise drive on boost (player-ship REGIMES), scene units/s. */
const CRUISE_BOOST = 1.3 * 0.006;

const check = (over: Partial<LandCheck>): LandCheck => ({
  site: 'earth', altRadii: 0.3, speed: CRUISE_BOOST * 0.5, limit: landSpeedLimit('earth', CRUISE_BOOST), closing: true, armed: true, blocked: false, ...over,
});

describe('the landing zone', () => {
  it('lands a slow ship inside the zone and nowhere else', () => {
    expect(landCue(check({}))).toBe('land');
    expect(landCue(check({ altRadii: LAND_ZONE_RADII - 0.001 }))).toBe('land');
    expect(landCue(check({ altRadii: LAND_ZONE_RADII + 0.001 }))).toBe('');
    expect(landCue(check({ altRadii: 2 }))).toBe('');
  });

  it('anything the cruise gear can do lands; faster is told to slow down, but only coming in', () => {
    for (const site of Object.keys(LANDING_SITES)) {
      const limit = landSpeedLimit(site, CRUISE_BOOST);
      expect(limit).toBeGreaterThanOrEqual(CRUISE_BOOST);
      // The fast gear's cruising speed (12 U) never lands.
      expect(limit).toBeLessThan(12 * 0.006);
      expect(landCue(check({ site, speed: CRUISE_BOOST, limit }))).toBe('land');
      expect(landCue(check({ site, speed: limit * 1.01, limit }))).toBe('slow');
      expect(landCue(check({ site, speed: limit * 3, limit, closing: false }))).toBe('');
    }
    // The giants allow a little more than the rocky worlds.
    expect(landSpeedLimit('jupiter', 1)).toBeGreaterThan(landSpeedLimit('earth', 1));
  });

  it('only worlds with ground to stand on: not the Sun, not Pluto, not a moon of Mars', () => {
    for (const site of ['sun', 'pluto', 'phobos', 'centauriA', 'gargantua']) expect(landCue(check({ site }))).toBe('');
    for (const site of ['moon', 'mars', 'earth', 'venus', 'mercury', 'proximaB', 'jupiter', 'saturn', 'uranus', 'neptune']) {
      expect(landCue(check({ site }))).toBe('land');
    }
  });

  it('nothing while something else has the ship', () => {
    expect(landCue(check({ blocked: true }))).toBe('');
    expect(landCue(check({ blocked: true, speed: 1 }))).toBe('');
  });

  it('waits out the cooldown after a new start, unless the ground is right there', () => {
    const arm = makeLandArm();
    expect(isArmed(arm)).toBe(false);
    expect(landCue(check({ armed: isArmed(arm) }))).toBe('');
    // Coming in slowly is never a wreck: just over the ground it lands anyway.
    expect(landCue(check({ armed: false, altRadii: LAND_LAST_RADII * 0.5 }))).toBe('land');
    for (let t = 0; t < LAND_COOLDOWN_S - 0.1; t += 0.1) stepLandArm(arm, 0.1);
    expect(isArmed(arm)).toBe(false);
    stepLandArm(arm, 0.2);
    expect(isArmed(arm)).toBe(true);
    disarm(arm);
    expect(isArmed(arm)).toBe(false);
  });
});

describe('the dive', () => {
  it('is short — a second or so from the zone, never more than a couple — and ends with the world filling the glass', () => {
    expect(diveSeconds(1 + LAND_ZONE_RADII)).toBeCloseTo(DIVE_MIN_SECONDS, 5);
    expect(diveSeconds(3)).toBeLessThanOrEqual(DIVE_MAX_SECONDS);
    expect(diveSeconds(40)).toBe(DIVE_MAX_SECONDS);
    expect(DIVE_MAX_SECONDS).toBeLessThanOrEqual(2.5);
    const end = divePose(diveSeconds(1.4), 1.4);
    expect(end.done).toBe(true);
    expect(end.phase).toBe('done');
    expect(end.radii).toBeCloseTo(DIVE_END_RADII, 6);
    // The same pose comes out of the shared entry point.
    expect(approachPose(0.5, 1.4, 'dive')).toEqual(divePose(0.5, 1.4));
  });

  it('pushes in hardest at the start and eases to a stop, never backing out', () => {
    const total = diveSeconds(1.4);
    let last = divePose(0, 1.4);
    expect(last.phase).toBe('dive');
    let firstStep = -1;
    let lastStep = 0;
    for (let t = 0.05; t <= total + 1e-9; t += 0.05) {
      const now = divePose(t, 1.4);
      const step = last.radii - now.radii;
      expect(step).toBeGreaterThanOrEqual(-1e-12);
      if (firstStep < 0) firstStep = step;
      lastStep = step;
      last = now;
    }
    expect(firstStep).toBeGreaterThan(lastStep * 5);
    // The cut comes before the end, so the last of the dive plays under the fade.
    expect(DIVE_CUT_AT).toBeGreaterThan(0.4);
    expect(DIVE_CUT_AT).toBeLessThan(1);
  });

  it('glows in air, burns over vacuum', () => {
    expect(diveHeat(0, false)).toBe(0);
    expect(diveHeat(0.9, false)).toBeGreaterThan(0.5);
    for (let t = 0; t <= 1; t += 0.1) expect(diveHeat(t, true)).toBe(0);
    expect(diveBurn(0.8, true)).toBeGreaterThan(0.5);
  });
});

// ── The flight model ──

beforeAll(() => {
  const ctx: unknown = new Proxy({}, { get: () => () => ctx, set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
});

const aliens = {
  group: new THREE.Group(), enemies: [], damage: () => false, spawnSparks: () => undefined,
  setHostile: () => undefined, update: () => undefined, dispose: () => undefined,
} as unknown as AlienHandle;

function body(id: string, x: number, radius: number, radiusKm: number, surfaceG: number, atmosphere: number, kind: FlightBody['kind'] = 'planet'): FlightBody {
  return { id, kind, position: new THREE.Vector3(x, 0, 0), radius, radiusKm, surfaceG, atmosphere };
}

function makeWorld(): FlightWorld {
  const earth = body('earth', 1, EARTH_R, 6371, 9.81, 1.1);
  const moon = body('moon', 1.3, EARTH_R * 0.27, 1737, 1.62, 1, 'moon');
  const pluto = body('pluto', 2.2, EARTH_R * 0.19, 1188, 0.62, 1);
  return {
    bodies: [body('sun', 0, 0.152, 696_000, 274, 1.3, 'star'), earth, moon, pluto],
    pois: [],
    home: { position: new THREE.Vector3(1, 0, EARTH_R * 5), lookAt: earth.position.clone(), yaw: 0 },
    jump: { name: 'alphaCentauri', distanceLy: 4.37, position: new THREE.Vector3(-14, -25, 8), lookAt: new THREE.Vector3(-15, -26, 8), yaw: 0 },
    systemName: 'sol',
  };
}

describe('flying in to land', () => {
  let session: FlightSession;
  let ship: PlayerShipHandle;
  let world: FlightWorld;
  let camera: THREE.PerspectiveCamera;
  let clock = 0;
  const step = (n = 1) => { for (let i = 0; i < n; i++) { clock += DT; ship.update(DT, clock, camera, aliens, world); } };
  const find = (id: string) => world.bodies.find((b) => b.id === id)!;
  /** Out over `id`, `radii` from its centre, nose on it. */
  const over = (id: string, radii: number) => {
    const b = find(id);
    ship.spawn({ position: b.position.clone().add(new THREE.Vector3(0, 0, b.radius * radii)), lookAt: b.position.clone(), yaw: 0 });
  };
  const radiiFrom = (id: string) => ship.group.position.distanceTo(find(id).position) / find(id).radius;

  beforeEach(() => {
    session = createFlightSession({ combat: false });
    session.active = true;
    world = makeWorld();
    camera = new THREE.PerspectiveCamera(42, 1, 0.001, 1400);
    ship = createPlayerShip(session);
    ship.spawn(world.home);
    clock = 0;
  });
  afterEach(() => ship.dispose());

  /** Fly at the nose in cruise until the dive starts (or `limit` seconds pass); the seconds it took and the cues seen. */
  const flyIn = (limit: number) => {
    const tel = session.telemetry;
    const cues = new Set<string>();
    let t = 0;
    for (; t < limit && tel.approachPhase === '' && !tel.crashed; t += DT) {
      session.input.thrust = 1;
      step();
      if (tel.landCue) cues.add(tel.landCue);
    }
    session.input.thrust = 0;
    return { t, cues };
  };

  it.each([['earth', 1.75], ['moon', 2.2]] as const)('in slowly over %s: it lands by itself — the dive, a second or so, no key, no wreck', (site, from) => {
    over(site, from);
    const tel = session.telemetry;
    const run = flyIn(12);
    expect(tel.crashed).toBe(false);
    expect(tel.approachPhase).toBe('dive');
    expect(tel.approachId).toBe(site);
    expect(run.cues.has('slow')).toBe(false);
    // It went down where the zone begins, or a little inside it.
    expect(radiiFrom(site)).toBeLessThan(1 + LAND_ZONE_RADII + 0.01);
    expect(radiiFrom(site)).toBeGreaterThan(1.1);
    // The dive itself: to the cut and to the end, in seconds.
    let toCut = -1;
    let t = 0;
    for (; t < 5 && tel.approachPhase === 'dive'; t += DT) {
      step();
      if (toCut < 0 && tel.approachT >= DIVE_CUT_AT) toCut = t;
    }
    expect(tel.approachPhase).toBe('done');
    expect(toCut).toBeGreaterThan(0.4);
    expect(toCut).toBeLessThan(1.3);
    expect(t).toBeLessThan(DIVE_MAX_SECONDS + 0.1);
    expect(radiiFrom(site)).toBeCloseTo(DIVE_END_RADII, 2);
    // … and holds there, nose down, until the deck has cut to the surface: no fall, no wreck.
    const held = ship.group.position.clone();
    step(240);
    expect(tel.crashed).toBe(false);
    expect(tel.approachPhase).toBe('done');
    expect(ship.group.position.distanceTo(held)).toBeLessThan(1e-9);
  });

  it('in fast: told to slow down, and the ground is still a wreck', () => {
    over('earth', 3);
    // Out of the cooldown before the run in.
    step(Math.ceil(LAND_COOLDOWN_S / DT) + 2);
    session.input.modeRequest = 'fast';
    const tel = session.telemetry;
    const run = flyIn(8);
    expect(run.cues.has('slow')).toBe(true);
    expect(run.cues.has('land')).toBe(false);
    expect(tel.approachPhase).toBe('');
    expect(tel.crashed).toBe(true);
  });

  it('slowing down in the zone lands it after all', () => {
    // In the fast gear, settled, then put in the zone at twice the landing speed: slow down, it says.
    over('earth', 6);
    session.input.modeRequest = 'fast';
    step(Math.ceil(4 / DT));
    ship.group.position.copy(find('earth').position).add(new THREE.Vector3(0, 0, EARTH_R * 1.36));
    const tel = session.telemetry;
    const inward = find('earth').position.clone().sub(ship.group.position).normalize();
    const limit = landSpeedLimit('earth', CRUISE_BOOST);
    ship.velocity.copy(inward).multiplyScalar(limit * 2);
    step();
    expect(tel.landCue).toBe('slow');
    expect(tel.approachPhase).toBe('');
    // Off the throttle and down to cruise pace: down it goes, no wreck.
    ship.velocity.copy(inward).multiplyScalar(limit * 0.3);
    session.input.modeRequest = 'cruise';
    for (let t = 0; t < 3 && tel.approachPhase === '' && !tel.crashed; t += DT) step();
    expect(tel.crashed).toBe(false);
    expect(tel.approachPhase).toBe('dive');
  });

  it('the Land key is the same dive from anywhere in range, a couple of seconds at most', () => {
    over('earth', 1 + LANDING_SITES.earth / 6371 - 0.05);
    const tel = session.telemetry;
    session.input.diveRequest = 'earth';
    let t = 0;
    step();
    expect(tel.approachPhase).toBe('dive');
    for (; t < 5 && tel.approachPhase !== 'done'; t += DT) step();
    expect(t).toBeLessThanOrEqual(DIVE_MAX_SECONDS + DT);
    expect(radiiFrom('earth')).toBeCloseTo(DIVE_END_RADII, 2);
    expect(tel.crashed).toBe(false);
  });

  it('a world with no ground is not landed on: Pluto is still a wreck', () => {
    over('pluto', 1.6);
    step(Math.ceil(LAND_COOLDOWN_S / DT) + 2);
    const tel = session.telemetry;
    const run = flyIn(10);
    expect(run.cues.size).toBe(0);
    expect(tel.approachPhase).toBe('');
    expect(tel.crashed).toBe(true);
  });

  it('back up from a surface: the climb out never lands again at once', () => {
    // The deck's relaunch: two and a bit radii out over the world just left.
    ship.group.position.copy(find('earth').position).add(new THREE.Vector3(0, 0, EARTH_R * 1.1));
    session.input.relaunch = true;
    session.input.relaunchAt = 'earth';
    const tel = session.telemetry;
    for (let i = 0; i < 6; i++) step();
    expect(radiiFrom('earth')).toBeGreaterThan(2);
    // Coasting on out for the cooldown and beyond: nothing.
    for (let t = 0; t < LAND_COOLDOWN_S + 2; t += DT) step();
    expect(tel.approachPhase).toBe('');
    expect(tel.landCue).toBe('');
    // A new start inside the zone itself waits out the cooldown before it lands.
    over('earth', 1.3);
    step(Math.floor((LAND_COOLDOWN_S - 0.5) / DT));
    expect(tel.approachPhase).toBe('');
    expect(tel.crashed).toBe(false);
  });

  it('nothing lands in photo mode or in a jump', () => {
    over('earth', 1.3);
    const tel = session.telemetry;
    session.photo = true;
    step(Math.ceil((LAND_COOLDOWN_S + 1) / DT));
    expect(tel.approachPhase).toBe('');
    session.photo = false;
    // The jump drive charging: the zone stays quiet.
    over('earth', 1.3);
    session.input.modeRequest = 'jump';
    step(2);
    expect(tel.jumpPhase).not.toBe('none');
    for (let t = 0; t < 1.5; t += DT) {
      step();
      expect(tel.approachPhase).toBe('');
      expect(tel.landCue).toBe('');
    }
  });
});

describe('the arrival at the base', () => {
  it('the camera settles in from higher and further back over about a second, then holds its own framing', async () => {
    const { makeCameraRig } = await import('@/lib/solar-system/moon-camera');
    const { ARRIVE_SETTLE_DIST, ARRIVE_SETTLE_PITCH, ARRIVE_SETTLE_S } = await import('@/lib/solar-system/auto-land');
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 2000);
    const rig = makeCameraRig(camera, () => 0, () => [], 60);
    const target = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, height: 1.3, distance: 5, speedFrac: 0 };
    const tune = { follow: 2.4, lead: 0.22, leadMax: 0.5, fovKick: 3, horizontal: 10, vertical: 5 };
    rig.pitch = 0.3;
    rig.snap();
    rig.settle(ARRIVE_SETTLE_S, ARRIVE_SETTLE_DIST, ARRIVE_SETTLE_PITCH);
    const dist = () => camera.position.distanceTo(new THREE.Vector3(0, 1.3, 0));
    rig.chase(DT, target, tune);
    const first = dist();
    const firstY = camera.position.y;
    for (let t = 0; t < ARRIVE_SETTLE_S + 0.5; t += DT) { rig.update(DT); rig.chase(DT, target, tune); }
    const settled = dist();
    expect(first).toBeGreaterThan(settled * 1.6);
    expect(firstY).toBeGreaterThan(camera.position.y);
    expect(settled).toBeCloseTo(5, 0);
  });

  it('the surfaces start a quick landing at the base and take off in a few seconds', async () => {
    const { readFileSync } = await import('node:fs');
    const { QUICK_ASCENT_S } = await import('@/lib/solar-system/auto-land');
    expect(QUICK_ASCENT_S).toBeLessThanOrEqual(3);
    for (const f of ['WorldSurface', 'MoonSurface']) {
      const src = readFileSync(`src/components/solar-system/${f}.tsx`, 'utf8');
      expect(src).toMatch(/startAtRef\.current === 'base'\) h\.landAtBase\(\)/);
    }
    for (const f of ['world-surface', 'moon-surface']) {
      const src = readFileSync(`src/lib/solar-system/${f}.ts`, 'utf8');
      expect(src).toMatch(/!getSettings\(\)\.longLanding && climb > QUICK_ASCENT_S\) telemetry\.ascended = true/);
      expect(src).toMatch(/landAtBase\(\) \{/);
    }
  });
});
