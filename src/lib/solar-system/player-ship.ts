// Player spacecraft for Explore Mode — Stellar's own survey ship and
// interceptor flying the real solar system, with four speed regimes,
// gravity wells, solid planets you can crash into, a shield-then-hull
// damage model, a navigation target, an expedition log, and a hyperdrive
// that jumps to the next star.
//
// Everything here is scene-scale. The ephemeris scene is tiny (Earth radius
// ≈ 0.028, alien saucer ≈ 0.012), so flight numbers live in "flight units"
// of FLIGHT_UNIT scene units and the hull in H, a fraction of that: the ship
// is about a third of an Earth radius long, so every planet towers over it.
//
// Geometry lives in ship-mesh.ts, the chase camera in flight-camera.ts,
// desktop input in flight-input.ts, the two surviving sounds in
// flight-audio.ts, the expedition log in flight-missions.ts and target maths in
// flight-targeting.ts. This file is the flight model and the glue.

import * as THREE from 'three';
import type { AlienHandle } from '@/lib/solar-system/aliens';
import { softSpriteTexture } from '@/lib/solar-system/soft-sprite';
import { makeCrashFx } from '@/lib/solar-system/crash-fx';
import { makeShipFx } from '@/lib/solar-system/ship-fx';
import { makeFlightAudio } from '@/lib/solar-system/flight-audio';
import { makeCameraRig, nextFlightView, prefersReducedMotion, type CameraFrame, type CineShot, type FlightView } from '@/lib/solar-system/flight-camera';
import { slowMo } from '@/game/slow-mo';
import { getSettings } from '@/game/settings';
import { buildCosmonaut, buildCruiser, buildEndurance, buildKestrel, buildXfoil, PLUME_TIME, type ShipKind, type ShipParts } from '@/lib/solar-system/ship-mesh';
import { applySkin, type SkinId } from '@/lib/solar-system/ship-skins';
import { shapeMouse } from '@/lib/solar-system/flight-input';
import { makeMissionTracker, type MissionContext } from '@/lib/solar-system/flight-missions';
import { projectTarget, stepTarget, type TargetCandidate, type TargetKind, type TargetScreen } from '@/lib/solar-system/flight-targeting';
import { createBlackHoleFall, type SwallowPhase } from '@/lib/solar-system/black-hole-fall';
import {
  CANNON_ENERGY_PER_SHOT, CANNON_ENERGY_REGEN, CANNON_INTERVAL, HULL_REGEN_DELAY, HULL_REGEN_PER_SEC, MAX_HULL, MAX_SHIELD,
  MISSILE_MAX, PLAYER_BOLT_DAMAGE, SHIELD_REGEN_DELAY, SHIELD_REGEN_PER_SEC,
  alienZone, type AlienZone, type WeaponKind, type ZoneOrbits,
} from '@/lib/solar-system/combat-balance';
import { makeArmory, type LockState } from '@/lib/solar-system/armory';
import { makeWeaponFx } from '@/lib/solar-system/weapon-fx';
import { currentQuality } from '@/game/quality';
import { approachPose, approachProfileFor, APPROACH_SECONDS, legsFor, descentBurn, diveBurn, diveHeat, entryHeat, isAirlessSite, type ApproachPhase, type ApproachProfile } from '@/lib/solar-system/flight-approach';
import { disarm, isArmed, landCue, landSpeedLimit, makeLandArm, stepLandArm, type LandCue } from '@/lib/solar-system/auto-land';

export type { ShipKind } from '@/lib/solar-system/ship-mesh';
export { zoomFlightCamera, clearFlightInput } from '@/lib/solar-system/flight-input';

export const FLIGHT_UNIT = 0.006;
const U = FLIGHT_UNIT;
/** Hull unit — the ships are 8–9 H long. Sized against the worlds: the
 *  Kestrel spans about a thirteenth of Earth's radius, so a planet fills
 *  the view the way it should from a small craft, and the Moon still towers
 *  over the ship. */
const H = 0.044 * U;
/** Scene units → km, anchored on Earth's rendered radius (0.028 = 6,371 km). */
export const KM_PER_SCENE_UNIT = 6371 / 0.028;
const LIGHT_KM_S = 299_792.458;

export type SpeedMode = 'cruise' | 'fast' | 'ultra' | 'jump';
export type Pilot = 'ship' | 'eva';
/** The pilot's view: the chase rig, the cockpit, and the cinematic views (flight-camera.ts). */
export type ViewMode = FlightView;
export type JumpPhase = 'none' | 'charge' | 'travel';
export type FlightAlert =
  | ''
  | 'proximity'
  | 'entry'
  | 'solar'
  | 'horizon'
  | 'charging'
  | 'jump'
  | 'arrived'
  | 'hostile'
  | 'contact'
  | 'lowshield'
  | 'shielddown'
  | 'hullcritical'
  | 'docked'
  | 'undocked';

interface Regime {
  max: number;
  boost: number;
  accel: number;
  /** Turn-rate multiplier — a ship at a tenth of c cannot pivot like a dogfighter. */
  turn: number;
  camBack: number;
  fov: number;
}
// Cruise is paced against the worlds, not against the void: at its ceiling
// the ship crosses Earth's disc in about fifteen seconds, so a planet has
// time to grow, a pass has time to be flown, and the console reads in
// hundreds rather than thousands. Fast is the concession that makes the
// space between planets crossable; ultra is the one that makes the outer
// system and the deep probes reachable in a sitting — four tenths of c, and
// two thirds of it on boost. Both answer to the gravity wells below, so the
// pace always drops back to something flyable around a world.
const REGIMES: Record<Exclude<SpeedMode, 'jump'>, Regime> = {
  cruise: { max: 0.6 * U, boost: 1.3 * U, accel: 4 * U, turn: 1, camBack: 24 * H, fov: 46 },
  // Drag settles thrust at accel / (60 · 0.08) — a factor of five — and boost
  // doubles it, so each regime carries the push its ceiling actually needs.
  fast: { max: 12 * U, boost: 20 * U, accel: 70 * U, turn: 0.55, camBack: 34 * H, fov: 58 },
  ultra: { max: 90 * U, boost: 150 * U, accel: 480 * U, turn: 0.34, camBack: 42 * H, fov: 66 },
};
/** Fast and ultra are the interplanetary regimes: throttled by gravity
 *  wells, flown with the wings swept, and the two the drive can jump from. */
const isDrive = (m: SpeedMode) => m === 'fast' || m === 'ultra';
/** How quickly the drive re-tunes between regimes (per second). */
const REGIME_BLEND = 1.6;
/** EVA: the suit's SAFER jets — slow, precise, no weapons. */
const E = 1.5 * H;
const EVA: Regime = { max: 0.16 * U, boost: 0.3 * U, accel: 1 * U, turn: 1, camBack: 14 * E, fov: 50 };
const EVA_CAM_UP = 0.9 * E;
const EVA_HULL_RADIUS = 0.6 * E;
/** How close the suit must be to climb back aboard. */
const BOARD_RANGE = 14 * H;
const STATION_HP = 6;
/** Docking: a station takes a ship arriving this slowly as a visitor rather
 *  than as a wreck, and berths it this far off the hull. */
const DOCK_SPEED = 0.45 * U;
/** Faster than this into a station and it comes apart; slower is a bump. */
const DOCK_WRECK_SPEED = 1.0 * U;
/** The docking computer takes the con inside this many station radii, and
 *  flies the approach at this pace at most. */
const DOCK_ASSIST_RADII = 14;
const DOCK_ASSIST_SPEED = 0.5 * U;
/** … and never less than this, or the ISS would have to be touched first. */
const DOCK_ASSIST_MIN = 70 * H;
const DOCK_GAP = 5 * H;
/** The berth clamps on for this long before thrust can cast off again —
 *  without it the throttle that flew the ship in would release it at once. */
const DOCK_HOLD = 1.6;
/** Berthed, the station tops the ship back up at this rate per second. */
const DOCK_REPAIR = 24;
/** A world that hails also resupplies: hull, shields and the banks, slowly. */
const SUPPLY_RATE = 8;
/** Standing order: cannon hits a world takes before it comes apart, and how
 *  long the completion banner holds before the next order comes in. */
const ORDER_HITS = 30;
const ORDER_DONE_HOLD = 9;
/** Worlds the order never picks: home, and the one world that talks to us. */
const ORDER_SPARED = new Set(['earth', 'centauriPrime']);
/** Anything further than this is in the other star system. */
const SYSTEM_REACH = 20;
/** Pilot's eye inside the hull, and the lens it looks through. */
const COCKPIT_EYE = new THREE.Vector3(0, 0.5 * H, 1.5 * H);
const COCKPIT_FOV = 70;
/** A hailing world opens its channel this close, in radii. */
const HAIL_RADII = 8;
const COMMS_LINES = 4;
const COMMS_LINE_SEC = 3.4;
const COMMS_GAP_SEC = 1.1;
const COMMS_COOLDOWN = 240;
/** Where the cannons' fire crosses the centreline. */
const BORESIGHT = 120 * H;
/** Mild aim assist: shots bend this far (rad) toward a hostile near the reticle. */
const AIM_ASSIST_CONE = 0.09;
const JUMP_CAM_BACK = 44 * H;
const JUMP_FOV = 74;
/** How far above the hull the chase camera rides. Kept low so the ship sits
 *  a little below the middle of the frame with the whole view open above it,
 *  and clear of the console along the bottom edge. */
const CAM_UP = 2.6 * H;
/** The chase camera stops here — closer and the hull clips the near plane.
 *  The canvas pulls the near plane in to FLIGHT_NEAR while a ship is flying,
 *  which is what lets the camera ride this close to something this small. */
const MIN_CAM_BACK = 10 * H;
/** Near / far planes for the world camera while flying. The ship is tiny and
 *  the camera rides just behind it, so the near plane has to come in; nothing
 *  past the star shell is drawn in flight, so the far plane comes in too —
 *  together they leave the depth buffer more precision than the orbit view. */
export const FLIGHT_NEAR = 0.0012;
export const FLIGHT_FAR = 1400;
const CAM_ZOOM_MIN = 0.45;
const CAM_ZOOM_MAX = 3.2;
const DRAG_PER_FRAME = 0.92; // at 60 fps; applied as pow(0.92, dt·60)
/** With flight assist off only a whisper of drag remains — momentum is the point. */
const FREE_DRAG_PER_FRAME = 0.9998;
const YAW_RATE = 1.15;
const PITCH_RATE = 1.0;
/** Steering is read through a short ease (per second) — about a tenth of
 *  a second from nothing to full — so a thumb sliding out of the dead zone
 *  is a swell and not a step. Thrust is not: a retro burn must bite at
 *  once, and the drive's answer to it is what stays smooth. */
const INPUT_EASE = 11;
const ROLL_RATE = 1.8;
/** Soft expo for analog steering: 0.5 of the travel is about 0.35 of the
 *  rate. Monotonic, odd, and exact at 0 and ±1. */
const steerCurve = (v: number) => v * (0.4 + 0.6 * Math.abs(v));
/** Assist-off: keys accelerate the rates instead of setting them. */
const FREE_ANG_ACCEL = 2.4;
const FREE_ANG_MAX = 2.2;
/** Flight assist rolls the wings level when the pilot lets go of the roll
 *  keys — the single biggest thing that stops a new pilot getting lost. It
 *  waits this long after a deliberate roll, then corrects at this rate. */
const LEVEL_DELAY = 0.8;
const LEVEL_RATE = 1.1;

const BOLT_SPEED = 30 * U;
const BOLT_LIFE = 0.8;
const BOLT_POOL = 16;
const FIRE_INTERVAL = CANNON_INTERVAL;
/** Held down, the cannon walks: each shot in a burst strays a little more,
 *  up to this cone (rad). A short pause settles it again. */
const SPREAD_PER_SHOT = 0.0018;
const SPREAD_MAX = 0.011;
const SPREAD_SETTLE = 0.3;

/** Cannon energy: each bolt spends some, the bank refills between bursts. */
const ENERGY_PER_SHOT = CANNON_ENERGY_PER_SHOT;
const ENERGY_REGEN = CANNON_ENERGY_REGEN;
/** Boost reservoir: burns while the throttle is firewalled, refills after. */
const BOOST_DRAIN = 0.12;
/** Dodge: the sideways kick (scene units/s), its cost from the boost
 *  reservoir, the wait before the next, and how long the airframe flicks. */
const DODGE_DV = 0.9 * U;
const DODGE_COST = 0.12;
const DODGE_COOL = 0.8;
const DODGE_FLICK = 0.4;
const BOOST_REGEN = 0.09;
const BOOST_REGEN_DELAY = 1.2;
/** Below this the reservoir is spent and the boost cuts out. */
const BOOST_FLOOR = 0.02;

// Shields, hull and their regeneration live in combat-balance.ts, beside
// the aliens' weapons they are tuned against.
/** How long an encounter's callout stays on the deck. */
const CALLOUT_HOLD = 4.5;
const RADAR_RANGE = 60 * U;
export const RADAR_MAX = 16;
/** Bodies the canvas may label with an on-screen bracket at once. */
export const MARKER_MAX = 4;

/** Collision sphere around the hull centre. */
const HULL_RADIUS = 1.3 * H;
/** Flight acceleration at 1 g on a body's surface — set against the cruise
 *  drive, so a world pulls hard enough to be felt and to be climbed out of. */
const ONE_G = 0.9 * U;
/** Gravity is felt out to this many radii. */
const GRAVITY_REACH = 10;
/** The nearest-body readout reaches further, so a star fills it on arrival. */
const NEAR_REACH = 24;
/** The Sun's real 274 m/s² would pin the inner system; cap the wells. */
const MAX_SURFACE_G = 30;

const JUMP_CHARGE = 2.4;
const JUMP_TRAVEL = 4.6;
const JUMP_FLOW = 40 * U;
const RESPAWN_DELAY = 3.6;
const DISCOVERY_HOLD = 6;

const DUST_N = 260;
const DUST_BOX = 40 * U;

export interface FlightInput {
  /** -1..1, forward positive. */
  thrust: number;
  /** -1..1, right positive (keys / left stick). */
  yaw: number;
  /** -1..1, right positive (right stick). */
  lookYaw: number;
  /** -1..1, nose-up positive. */
  pitch: number;
  /** -1..1, roll-right positive. */
  roll: number;
  boost: boolean;
  fire: boolean;
  /** Held: swing the nose onto the navigation target. */
  align: boolean;
  /** Accumulated pointer deltas (px) since the last frame. */
  mouseDX: number;
  mouseDY: number;
  /** One-shot: the HUD / keys asked for a regime; the ship consumes it. */
  modeRequest: SpeedMode | null;
  /** One-shot: sweep the wings. */
  foilsToggle: boolean;
  /** One-shot: leave the ship in the suit, or climb back aboard. */
  eject: boolean;
  /** One-shot: the next view — chase, cockpit, low, side, fly-by. */
  viewToggle: boolean;
  /** One-shot: flight assist on ↔ off. */
  assistToggle: boolean;
  /** One-shot for the deck itself, not the model: hide or show the HUD. */
  hudToggle: boolean;
  /** One-shot: hand the approach to the docking computer — or take it back. */
  dockRequest: boolean;
  /** One-shot for the deck: take the ship down to the surface below. */
  landRequest: boolean;
  /** One-shot: kick sideways on the thrusters, -1 to port, 1 to starboard. */
  dodge: number;
  /** One-shot: fly the arrival — the ship takes itself in to the world named here. */
  approachRequest: string | null;
  /** One-shot: the crew have seen it; put the ship where the arrival ends. */
  approachSkip: boolean;
  /** One-shot: the Land key — the short dive at the world named here, then
   *  the cut to the surface (the same as flying into its zone slowly). */
  diveRequest: string | null;
  /** One-shot: this launch starts at the default anchor near the Earth. A
   *  launch without it picks the ship up where this session parked it. */
  fromHome: boolean;
  /** One-shot: back from the surface — put the ship in a clean orbit over
   *  the world the crew came up from rather than wherever it was frozen.
   *  `relaunchAt` names that world when the flight never flew there. */
  relaunch: boolean;
  relaunchAt: string;
  /** One-shot: cycle the navigation target outward (+1) or inward (-1). */
  targetStep: number;
  targetClear: boolean;
  /** One-shot: lock a specific target by id (the HUD's list). */
  targetRequest: string | null;
  /** One-shot: lock the nearest target of these kinds, then walk them —
   *  one or more TargetKinds, comma separated, as the HUD's rail sends
   *  them ("star,blackhole" is one key for anything a system turns on). */
  targetKind: string | null;
  /** Chase-camera distance multiplier — 1 = the regime's own distance. */
  camZoom: number;
  /** One-shot: the next (+1) or previous (-1) weapon. */
  weaponStep: number;
  /** One-shot: a weapon by name. */
  weaponPick: WeaponKind | null;
  /** Right button held: the chase camera walks around the hull. */
  orbiting: boolean;
  /** Where the free look has walked to (rad); both zero = back on the tail. */
  orbitYaw: number;
  orbitPitch: number;
}

export interface FlightTelemetry {
  /** Simulation frames the ship has flown; the deck waits on it to advance
   *  before it takes the launch screen down. */
  frame: number;
  /** Flight units per second. */
  speed: number;
  speedKmS: number;
  /** Fraction of c. */
  speedC: number;
  /** 0..1 of the regime's ceiling. */
  speedFrac: number;
  throttle: number;
  mode: SpeedMode;
  assist: boolean;
  /** The hyperdrive is clear of every mass lock. */
  driveReady: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  boost: boolean;
  /** Radar contacts as (x, y) pairs in [-1, 1] — right / ahead positive. */
  radar: Float32Array;
  radarCount: number;
  /** 1 right after taking damage, decays to 0. */
  hitFlash: number;
  kills: number;
  foilsOpen: boolean;
  /** 0..1 — atmospheric entry heating. */
  heat: number;
  /** 0..1 — how deep into an atmosphere the ship is, regardless of speed. */
  atmo: number;
  /** 0..1 — the Sun (or another star) filling the view. */
  sunGlare: number;
  /** Distance flown under power, km. */
  odometerKm: number;
  /** 0..1 — cannon energy bank and boost reservoir. */
  energy: number;
  boostCharge: number;
  alert: FlightAlert;
  /** Nearest body ('' when nothing within reach) and altitude above its surface. */
  nearId: string;
  nearAltKm: number;
  /** A body has just come within sensor reach: named once, then cleared. */
  region: string;
  jumpPhase: JumpPhase;
  /** 0..1 through the current jump phase. */
  jumpT: number;
  /** The arrival the ship is flying itself: which leg, how far through the
   *  leg and through the whole thing, and the world it is going down to.
   *  '' when the ship is being flown by its pilot. */
  approachPhase: ApproachPhase | '';
  approachT: number;
  approachLegT: number;
  approachId: string;
  /** The landing zone (auto-land.ts): `land` the ship is going down on its
   *  own this frame, `slow` it is in a world's zone too fast to land. */
  landCue: LandCue;
  /** White-out at jump entry / exit, decays to 0. */
  jumpFlash: number;
  crashed: boolean;
  respawnIn: number;
  /** Camera shake amplitude, 0..~1.5. */
  shake: number;
  /** Which star system the ship is in, and where the hyperdrive points. */
  systemName: string;
  targetName: string;
  targetLy: number;
  pilot: Pilot;
  /** Ceiling of the current regime (with boost), km/s — scales the gauge. */
  maxKmS: number;
  /** In the suit and close enough to climb back aboard. */
  canBoard: boolean;
  view: ViewMode;
  /** Airframe bank (rad) and pitch rate, for the cockpit overlay. */
  bank: number;
  pitchRate: number;
  /** On-screen body brackets, filled by the canvas each frame: x, y in CSS
   *  pixels and the body's apparent size (0..1) per marker. */
  markers: Float32Array;
  markerIds: string[];
  markerCount: number;
  /** Navigation target: what, how far, where on the glass. */
  navId: string;
  navKind: TargetKind | '';
  navKm: number;
  nav: TargetScreen;
  /** Navigation target on the radar disc, body frame, (x, y) in [-1, 1]. */
  navRadarX: number;
  navRadarY: number;
  /** Velocity vector on the glass — where the ship is actually going. */
  vv: TargetScreen;
  /** Every lockable target this frame, for the HUD's list (reused array). */
  navList: TargetCandidate[];
  /** Newly unlocked discovery id; held for a few seconds, then ''. */
  discovery: string;
  discoveryCount: number;
  discoveryTotal: number;
  /** Alien contact state as the sensors see it. */
  contact: 'none' | 'scan' | 'hostile';
  /** The region of the system, as the aliens see it (combat-balance.ts). */
  zone: AlienZone;
  /** An encounter callout for the deck ('raiders', 'gift'…), held a few
   *  seconds, then ''. */
  encounter: string;
  /** Incoming transmission: who, which line (1-based, 0 = none), how far typed. */
  commsFrom: string;
  commsLine: number;
  commsProgress: number;
  /** Berthed at a station, and the id of the station holding the ship. */
  docked: boolean;
  dockedTo: string;
  /** A station is close enough for the docking computer; it has the con. */
  canDock: boolean;
  docking: boolean;
  /** Taking on fuel and stores from a friendly world. */
  supply: boolean;
  /** Standing order: the world to destroy, how much of it is left (1..0),
   *  and a short hold after it is done. */
  orderId: string;
  orderIntegrity: number;
  orderDone: boolean;
  /** Black hole (black-hole-fall.ts): the phase of a capture ('' none, 'pull'
   *  in the well, 'fall' past the point of no return, 'dark' past the
   *  horizon, 'spat' just thrown back out at home), 0..1 through it, and
   *  the tidal strength 0..1. */
  swallow: SwallowPhase;
  swallowT: number;
  tidal: number;
  /** The weapon up, the missile rack and its refill (0..1), the plasma
   *  charge (0..1), the seeker and where its target is on the glass. */
  weapon: WeaponKind;
  missiles: number;
  missileMax: number;
  missileRegen: number;
  charge: number;
  lock: LockState;
  lockScreen: TargetScreen;
  /** Where the guns converge, on the glass. */
  aim: TargetScreen;
  /** 1 on a hit landed / a kill, decaying to 0 — the crosshair's markers. */
  hitMarker: number;
  killMarker: number;
  /** Where the last hit on the ship came from: the angle round the glass
   *  (rad, 0 up, clockwise), and 1 decaying to 0 since. */
  hurtAngle: number;
  hurtT: number;
}

export interface FlightSession {
  /** Set by the overlay; the canvas spawns / tears down the ship on change. */
  active: boolean;
  paused: boolean;
  /** Photo mode holds the ship where it is, with the scene still drawn. */
  photo: boolean;
  /** Chosen in the hangar before launch. */
  shipKind: ShipKind;
  /** The livery (ship-skins.ts); a change is painted on in flight. */
  shipSkin: SkinId;
  /** Standing orders to take worlds apart. The game runs without them. */
  combat: boolean;
  /** The cannon — on wherever there are aliens to shoot at. */
  armed: boolean;
  /** The system the hyperdrive is set for; the canvas resolves it against
   *  the one the ship is in. */
  destination: string;
  input: FlightInput;
  telemetry: FlightTelemetry;
}

/** How far the ground is from a body's centre along unit direction `dir`:
 *  the radius, or on a flattened giant the spheroid's. */
export function surfaceRadius(b: FlightBody, dir: THREE.Vector3): number {
  if (!b.oblate || !b.pole) return b.radius;
  const c = dir.dot(b.pole);
  return b.radius / Math.sqrt(1 - c * c + (c * c) / (b.oblate * b.oblate));
}

/** A solid body the ship can orbit, burn up in, or hit. */
export interface FlightBody {
  id: string;
  kind: 'star' | 'blackhole' | 'planet' | 'moon' | 'station';
  position: THREE.Vector3;
  radius: number;
  radiusKm: number;
  /** Surface gravity, m/s². */
  surfaceG: number;
  /** Top of the atmosphere as a multiple of the radius (1 = airless). */
  atmosphere: number;
  /** Stations can be shot down or rammed; the scene hides them while set. */
  destroyed?: boolean;
  /** Polar radius over equatorial (the giants are flattened), about `pole`. */
  oblate?: number;
  pole?: THREE.Vector3;
  hp?: number;
  /** An inhabited world: it opens a channel and resupplies ships that come near. */
  hails?: boolean;
}

export interface FlightAnchor {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  /** Extra yaw after the look-at, so a planet can sit off to one side. */
  yaw: number;
}

export interface FlightWorld {
  bodies: FlightBody[];
  /** Points of interest that are not solid — the deep-space probes. */
  pois: TargetCandidate[];
  /** Where the ship respawns after a crash — a safe spot in the current system. */
  home: FlightAnchor;
  /** The hyperdrive's destination. */
  jump: FlightAnchor & { name: string; distanceLy: number };
  systemName: string;
}

export function createFlightSession(opts: { combat?: boolean; armed?: boolean } = {}): FlightSession {
  return {
    active: false,
    paused: false,
    photo: false,
    shipKind: 'kestrel',
    shipSkin: 'factory',
    combat: opts.combat ?? true,
    armed: opts.armed ?? opts.combat ?? true,
    destination: 'alphaCentauri',
    input: {
      thrust: 0, yaw: 0, lookYaw: 0, pitch: 0, roll: 0,
      boost: false, fire: false, align: false, mouseDX: 0, mouseDY: 0,
      modeRequest: null, foilsToggle: false, eject: false, viewToggle: false, assistToggle: false, hudToggle: false, dockRequest: false, landRequest: false, dodge: 0,
      approachRequest: null, approachSkip: false, diveRequest: null, fromHome: true, relaunch: false, relaunchAt: '',
      targetStep: 0, targetClear: false, targetRequest: null, targetKind: null,
      camZoom: 1, orbiting: false, orbitYaw: 0, orbitPitch: 0,
      weaponStep: 0, weaponPick: null,
    },
    telemetry: {
      speed: 0,
      speedKmS: 0,
      speedC: 0,
      speedFrac: 0,
      throttle: 0,
      mode: 'cruise',
      assist: true,
      driveReady: true,
      hp: MAX_HULL,
      maxHp: MAX_HULL,
      shield: MAX_SHIELD,
      maxShield: MAX_SHIELD,
      boost: false,
      radar: new Float32Array(RADAR_MAX * 2),
      radarCount: 0,
      hitFlash: 0,
      kills: 0,
      foilsOpen: false,
      heat: 0,
      atmo: 0,
      sunGlare: 0,
      odometerKm: 0,
      energy: 1,
      boostCharge: 1,
      frame: 0,
      alert: '',
      nearId: '',
      nearAltKm: 0,
      region: '',
      jumpPhase: 'none',
      jumpT: 0,
      approachPhase: '',
      approachT: 0,
      approachLegT: 0,
      approachId: '',
      landCue: '',
      jumpFlash: 0,
      crashed: false,
      respawnIn: 0,
      shake: 0,
      systemName: 'sol',
      targetName: 'alphaCentauri',
      targetLy: 4.37,
      pilot: 'ship',
      maxKmS: 5 * U * KM_PER_SCENE_UNIT,
      canBoard: false,
      view: 'chase',
      bank: 0,
      pitchRate: 0,
      markers: new Float32Array(MARKER_MAX * 3),
      markerIds: [],
      markerCount: 0,
      navId: '',
      navKind: '',
      navKm: 0,
      nav: { x: 0, y: 0, on: 0, angle: 0 },
      navRadarX: 0,
      navRadarY: 0,
      vv: { x: 0, y: 0, on: 0, angle: 0 },
      navList: [],
      discovery: '',
      discoveryCount: 0,
      discoveryTotal: 0,
      contact: 'none',
      zone: 'home',
      encounter: '',
      commsFrom: '',
      commsLine: 0,
      commsProgress: 0,
      docked: false,
      dockedTo: '',
      canDock: false,
      docking: false,
      supply: false,
      orderId: '',
      orderIntegrity: 1,
      orderDone: false,
      swallow: '',
      swallowT: 0,
      tidal: 0,
      weapon: 'pulse',
      missiles: MISSILE_MAX,
      missileMax: MISSILE_MAX,
      missileRegen: 1,
      charge: 0,
      lock: '',
      lockScreen: { x: 0, y: 0, on: 0, angle: 0 },
      aim: { x: 0, y: 0, on: 0, angle: 0 },
      hitMarker: 0,
      killMarker: 0,
      hurtAngle: 0,
      hurtT: 0,
    },
  };
}

/* ───────────────────────── ship runtime ───────────────────────── */

export interface PlayerShipHandle {
  group: THREE.Group;
  /** Where the scene's fill light rides: above and behind the hull, where the
   *  chase camera sits, so the airframe reads as a machine against black. */
  fillAnchor: THREE.Object3D;
  fillDistance: number;
  /** Bolts fly in world space — add this to the scene beside `group`. */
  boltGroup: THREE.Group;
  /** World-space effects: speed streaks, the hyperspace glow, crash debris, the suit. */
  fxGroup: THREE.Group;
  /** The pilot's suit, placed in world space while out on EVA. */
  eva: THREE.Group;
  /** The hull's animated parts — plumes, plasma, streaks — as the flight model drives them. */
  parts: ShipParts;
  spawn: (anchor: FlightAnchor) => void;
  /** The ship's velocity, live (scene units/s): tests and the QA hooks may set it. */
  velocity: THREE.Vector3;
  takeDamage: (amount: number, from?: THREE.Vector3) => void;
  /** A gift or salvage reached the ship: top the hull and shields up. */
  repair: (hull: number, shield: number) => void;
  /** Told of each shot as it leaves (where from, its velocity, which gun): a room sends it on. */
  onFire?: (from: THREE.Vector3, velocity: THREE.Vector3, weapon: WeaponKind) => void;
  /** Told of each warhead going off (where, how big): a room sends it on. */
  onBlast?: (at: THREE.Vector3, size: number) => void;
  update: (
    dtSec: number,
    timeSec: number,
    camera: THREE.PerspectiveCamera,
    aliens: AlienHandle,
    world: FlightWorld,
  ) => void;
  dispose: () => void;
}

interface Bolt {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number; // <0 idle
}

/** The starfighter trades armour for pace: faster, and it turns harder. The
 *  Endurance is a long-haul explorer: slower off the mark, slow to turn. The
 *  Meridian cruises a little faster than the survey ship but turns like the
 *  big hull it is, and the chase camera stands further back from it. */
const SHIP_TUNING: Record<Exclude<ShipKind, 'kestrel'>, { speed: number; accel: number; turn: number; cam: number }> = {
  xfoil: { speed: 1.2, accel: 1.3, turn: 1.15, cam: 1 },
  cruiser: { speed: 1.08, accel: 0.9, turn: 0.72, cam: 1.25 },
  endurance: { speed: 0.9, accel: 0.8, turn: 0.75, cam: 1 },
};

function shipRegimes(kind: ShipKind): Record<Exclude<SpeedMode, 'jump'>, Regime> {
  if (kind === 'kestrel') return REGIMES;
  const k = SHIP_TUNING[kind] ?? SHIP_TUNING.endurance;
  const tune = (r: Regime): Regime => ({ ...r, max: r.max * k.speed, boost: r.boost * k.speed, accel: r.accel * k.accel, turn: r.turn * k.turn, camBack: r.camBack * k.cam });
  return { cruise: tune(REGIMES.cruise), fast: tune(REGIMES.fast), ultra: tune(REGIMES.ultra) };
}

// The Endurance's ring faces the chase camera square on, so it is built a
// size down to sit in the frame the way the winged hulls do.
const BUILDERS: Record<ShipKind, (h: number) => ShipParts> = {
  kestrel: buildKestrel,
  xfoil: buildXfoil,
  cruiser: buildCruiser,
  endurance: (h) => buildEndurance(h * 0.6),
};

/** A hull at the size the player flies it — for the other explorers in a room. */
export const buildShip = (kind: ShipKind, skin?: SkinId): ShipParts => {
  const parts = (BUILDERS[kind] ?? BUILDERS.kestrel)(H);
  if (skin) applySkin(parts, skin);
  return parts;
};
export const buildSuitForFlight = (): ShipParts => buildCosmonaut(E);

export function createPlayerShip(session: FlightSession): PlayerShipHandle {
  const shipParts = buildShip(session.shipKind, session.shipSkin);
  const evaParts = buildSuitForFlight();
  const { group, cannonTips } = shipParts;
  const evaG = evaParts.group;
  evaG.visible = false;
  const regimes = shipRegimes(session.shipKind);
  const tel = session.telemetry;
  const input = session.input;
  const audio = makeFlightAudio();
  const crash = makeCrashFx(H, ONE_G);
  // A world or station going up has its own burst: the ship's crash must
  // not cut short an eight-second planet explosion still playing.
  const blast = makeCrashFx(H, ONE_G);
  // Engine trails, the shield's flare, smoke off a hurt hull.
  const shipFx = makeShipFx(H, shipParts.length);
  // The plume's own colour, not a copy: a new livery retints the trails too.
  const driveColor = shipParts.plumeMat?.color ?? new THREE.Color(0x9fd8ff);
  const rig = makeCameraRig();
  const reducedMotion = prefersReducedMotion();
  const missions = makeMissionTracker();
  const holeFall = createBlackHoleFall();
  tel.discoveryTotal = missions.total;
  tel.discoveryCount = missions.count();
  audio.launch();

  const fillAnchor = new THREE.Object3D();
  fillAnchor.position.set(0, 7 * H, -9 * H);
  group.add(fillAnchor);

  const fxGroup = new THREE.Group();
  fxGroup.name = 'playerFx';
  fxGroup.add(crash.group);
  fxGroup.add(blast.group);
  fxGroup.add(shipFx.group);
  fxGroup.add(evaG);

  // The guns' effects, and the missiles and plasma beside the cannon. A
  // phone or the performance preset gets the lighter set.
  let liteFx = false;
  try {
    liteFx = currentQuality().lite
      || (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  } catch {
    // No settings to read: the full set.
  }
  const weaponFx = makeWeaponFx({ unit: H * 4, lite: liteFx });
  fxGroup.add(weaponFx.group);
  const armory = makeArmory({ unit: U, hull: H }, weaponFx, audio, {
    onLaunch: (kind, from, velocity) => handle.onFire?.(from, velocity, kind),
    onBlast: (at, size) => {
      handle.onBlast?.(at, size);
      shakeFrom(at, size * 1.4);
    },
    onHit: (e, killed, at) => landed(e, killed, at),
    onBodyHit: (b, at, hits) => {
      const body = b as FlightBody;
      if (body.kind === 'station') {
        body.hp = (body.hp ?? STATION_HP) - hits;
        if (body.hp <= 0) destroyStation(body, at);
      } else if (body.id === orderId) {
        orderHits -= hits;
        if (orderHits <= 0) destroyWorld(body, at);
      }
    },
  });
  const armoryFrame = {
    dt: 0, trigger: false, ready: false,
    origin: new THREE.Vector3(), fwd: new THREE.Vector3(), aim: new THREE.Vector3(), vel: new THREE.Vector3(),
    energy: 1,
    aliens: null as unknown as AlienHandle,
    bodies: [] as FlightBody[],
  };
  tel.weapon = armory.weapon;
  const PULSE_FLASH = new THREE.Color(2.6, 1.6, 0.7);
  const IMPACT = new THREE.Color(3, 2, 1.1);

  // Pooled bolts — HDR amber so the bloom pass lights them up, and long
  // enough to read as a tracer rather than a dot. One draw each: a white-hot
  // core where the tube faces the eye, a soft amber edge round it, and a
  // tail that fades out behind the head.
  const boltGeom = new THREE.CylinderGeometry(0.3 * H, 0.3 * H, 10 * H, 6, 1, true);
  boltGeom.rotateX(Math.PI / 2); // along +Z, the head at +Z
  const boltMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(2.8, 1.5, 0.5) } },
    vertexShader: `
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vAlong = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(facing, 4.0);
        float tail = smoothstep(0.0, 0.85, vAlong);
        vec3 col = uColor * (0.25 + 0.75 * facing) + vec3(1.6, 1.4, 1.1) * core;
        gl_FragColor = vec4(col * tail * facing, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bolts: Bolt[] = [];
  const boltGroup = new THREE.Group();
  boltGroup.name = 'playerBolts';
  for (let i = 0; i < BOLT_POOL; i++) {
    const mesh = new THREE.Mesh(boltGeom, boltMat);
    mesh.visible = false;
    boltGroup.add(mesh);
    bolts.push({ mesh, dir: new THREE.Vector3(), velocity: new THREE.Vector3(), life: -1 });
  }

  // Speed streaks: a box of particles around the ship, drawn as segments
  // stretched along the flow — motes at cruise, lines at a tenth of c, a
  // tunnel in hyperspace. The buffer holds positions relative to the ship
  // and the mesh rides on it, so float32 never has to carry a coordinate
  // the size of the solar system (the streaks used to shimmer out past the
  // inner planets). Each segment is bright at its head and fades to black
  // down its tail — under additive blending that is a taper for free.
  const dustRel: THREE.Vector3[] = [];
  const dustPos = new Float32Array(DUST_N * 6);
  const dustCol = new Float32Array(DUST_N * 6);
  for (let i = 0; i < DUST_N; i++) {
    dustRel.push(new THREE.Vector3(
      (Math.random() - 0.5) * DUST_BOX,
      (Math.random() - 0.5) * DUST_BOX,
      (Math.random() - 0.5) * DUST_BOX,
    ));
    const b = 0.55 + 0.45 * Math.random();
    dustCol[i * 6] = dustCol[i * 6 + 1] = dustCol[i * 6 + 2] = b;
  }
  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeom.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.LineBasicMaterial({
    color: 0xaac4ff,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.LineSegments(dustGeom, dustMat);
  dust.frustumCulled = false;
  fxGroup.add(dust);

  // Hyperspace: a glow far down the tunnel, and a ring of streaks that
  // converge on it.
  const jumpGlowMat = new THREE.SpriteMaterial({
    map: softSpriteTexture(),
    color: new THREE.Color(1.2, 1.5, 2.4),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const jumpGlow = new THREE.Sprite(jumpGlowMat);
  jumpGlow.visible = false;
  fxGroup.add(jumpGlow);
  const TUNNEL_N = 140;
  const tunnelPos = new Float32Array(TUNNEL_N * 6);
  const tunnelSeed = new Float32Array(TUNNEL_N * 3);
  for (let i = 0; i < TUNNEL_N; i++) {
    tunnelSeed[i * 3] = Math.random() * Math.PI * 2;
    tunnelSeed[i * 3 + 1] = 0.35 + Math.random() * 0.65;
    tunnelSeed[i * 3 + 2] = Math.random();
  }
  const tunnelGeom = new THREE.BufferGeometry();
  tunnelGeom.setAttribute('position', new THREE.BufferAttribute(tunnelPos, 3));
  const tunnelMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(0.7, 0.9, 1.6),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  // Each streak carries its own colour: cold blue out at the wall, white
  // hot down the middle of the throat.
  const tunnelCol = new Float32Array(TUNNEL_N * 6);
  for (let i = 0; i < TUNNEL_N; i++) {
    const warm = 1 - tunnelSeed[i * 3 + 1];
    for (const end of [0, 3]) {
      const o = i * 6 + end;
      tunnelCol[o] = 0.35 + warm * 0.85;
      tunnelCol[o + 1] = 0.6 + warm * 0.45;
      tunnelCol[o + 2] = 1.5;
    }
  }
  tunnelGeom.setAttribute('color', new THREE.BufferAttribute(tunnelCol, 3));
  tunnelMat.vertexColors = true;
  const tunnel = new THREE.LineSegments(tunnelGeom, tunnelMat);
  tunnel.frustumCulled = false;
  tunnel.visible = false;
  fxGroup.add(tunnel);

  // The tube itself: striations flowing past on the inside of a cylinder
  // laid along the line of flight. Drawn from within, so its back faces.
  const WARP_R = 13 * U;
  const WARP_LEN = 110 * U;
  const warpGeom = new THREE.CylinderGeometry(WARP_R, WARP_R, WARP_LEN, 48, 1, true);
  const warpMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uTight: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpen;
      uniform float uTight;
      varying vec2 vUv;
      /** Layered sine bands round the tube: a field of long, thin streaks. */
      float streaks(float a, float t) {
        float n = 0.55 * sin(a * 37.0 + t * 1.7)
                + 0.32 * sin(a * 83.0 - t * 2.6)
                + 0.18 * sin(a * 151.0 + t * 4.1)
                + 0.12 * sin(a * 211.0 - t * 6.0);
        return pow(max(0.0, n * 0.5 + 0.5), 7.0);
      }
      void main() {
        float a = vUv.x * 6.2831853;
        float s1 = streaks(a, uTime);
        float s2 = streaks(a + 1.7, uTime * 1.6);
        // Fade in behind the ship, fade out into the throat ahead.
        float along = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
        float body = (s1 * 0.75 + s2 * 0.5) * along;
        // A longitudinal ripple, so the walls read as moving, not painted.
        body *= 0.72 + 0.28 * sin(vUv.y * 26.0 - uTime * 9.0);
        // The throat: everything converges on the light far ahead.
        float throat = smoothstep(0.72, 1.0, vUv.y) * 0.55 * uTight;
        vec3 cool = vec3(0.16, 0.42, 1.25);
        vec3 hot = vec3(1.15, 1.05, 1.6);
        vec3 col = mix(cool, hot, clamp(body * 1.7, 0.0, 1.0)) * (body + throat);
        gl_FragColor = vec4(col * uOpen, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
  const warp = new THREE.Mesh(warpGeom, warpMat);
  warp.frustumCulled = false;
  warp.visible = false;
  fxGroup.add(warp);
  /** The ring: it collapses onto the hull as the drive charges, and is
   *  thrown off again as a shockwave on arrival. */
  const ringGeom = new THREE.TorusGeometry(1, 0.035, 8, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 2.0, 3.2),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.frustumCulled = false;
  ring.visible = false;
  fxGroup.add(ring);
  /** How far open the warp is (0 … 1) and the shockwave's own clock. */
  let warpOpen = 0;
  let shockT = -1;
  const warpQ = new THREE.Quaternion();
  const UP_Y = new THREE.Vector3(0, 1, 0);
  const UP_Z = new THREE.Vector3(0, 0, 1);

  const vel = new THREE.Vector3();
  const angVel = new THREE.Vector3();
  const angTarget = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const seg = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const jumpDir = new THREE.Vector3();
  const jumpStart = new THREE.Vector3();
  const jumpTarget: FlightAnchor = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), yaw: 0 };
  const relaunchAnchor: FlightAnchor = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), yaw: 0 };
  let jumpName = '';
  let jumpLy = 0;
  let jumpOrigin = '';
  let arrivedHold = 0;
  const crashLook = new THREE.Vector3();
  const invQ = new THREE.Quaternion();
  const qA = new THREE.Quaternion();
  const qB = new THREE.Quaternion();
  const navPos = new THREE.Vector3();
  const candidates: TargetCandidate[] = [];
  const jumpCandidate: TargetCandidate = { id: 'jump', kind: 'jump', position: new THREE.Vector3() };
  const contactCandidate: TargetCandidate = { id: 'contact', kind: 'contact', position: new THREE.Vector3() };
  const bodyCandidates = new Map<string, TargetCandidate>();
  const missionCtx: MissionContext = {
    nearId: '', altRadii: 99, sunDist: 0, speedFrac: 0, mode: 'cruise', systemName: 'sol',
    kills: 0, scanned: false, probeDist: Infinity, targetId: '',
  };

  let pilot: Pilot = 'ship';
  let view: ViewMode = 'chase';
  let mode: SpeedMode = 'cruise';
  /** The ship's speed after last frame's approach ceiling (Infinity when none applied). */
  let assist = true;
  let commsLine = -1;
  let commsT = 0;
  let commsCool = 0;
  let commsFrom = '';
  let regime: Regime = regimes.cruise;
  // The drive re-tunes between regimes over a second or so rather than
  // stepping — the effective numbers chase the selected regime.
  const eff = { max: regimes.cruise.max, boost: regimes.cruise.boost, accel: regimes.cruise.accel, turn: regimes.cruise.turn };
  let jumpPhase: JumpPhase = 'none';
  let jumpT = 0;
  let pendYaw = 0;
  let pendPitch = 0;
  let fireAcc = 0;
  let spread = 0;
  let sinceShot = 99;
  let cannonIdx = 0;
  let hull = MAX_HULL;
  let shield = MAX_SHIELD;
  let sinceHit = 99;
  let camBack = REGIMES.cruise.camBack;
  /** The eased steering the model actually flies on. */
  const eased = { yaw: 0, pitch: 0 };
  let bank = 0;
  let dodgeCool = 0;
  let dodgeT = 99;
  let dodgeSide = 0;
  /** Visual-only nose attitude under thrust (rad): the hull squats nose-up
   *  as the drive bites and settles as the speed comes up. */
  let noseLift = 0;
  let foilT = 0;
  let foilsForced: boolean | null = null;
  let heat = 0;
  let heatSoak = 0;
  let energy = 1;
  let boostCharge = 1;
  let sinceBoost = 99;
  let odometerKm = 0;
  let crashT = -1;
  let alertHold = 0;
  let levelHold = 0;
  let heldAlert: FlightAlert = '';
  let navId = '';
  let lastRegion = '';
  let regionHold = 0;
  let discoveryHold = 0;
  let lastEnemies = 0;
  let lastContact: 'none' | 'scan' | 'hostile' = 'none';
  let lastCalloutSeq = 0;
  let calloutKey = '';
  let calloutHold = 0;
  const zoneOrbits: ZoneOrbits = { mars: NaN, jupiter: NaN, neptune: NaN };
  let lowShieldWarned = false;
  let vibe = 0;
  /** The engine glow's terms, eased so a throttle, boost or regime step
   *  swells the plume instead of switching it; and the flare a boost lights. */
  let thrustGlow = 0;
  let boostGlow = 0;
  let driveGlow = 0;
  let boostFlash = 0;
  let wasBoost = false;
  let lastMode: SpeedMode = 'cruise';
  let dockedTo: FlightBody | null = null;
  let dockHold = 0;
  /** Frames the relaunch has waited for the world it is going back to. */
  let relaunchTries = 0;
  const dockOffset = new THREE.Vector3();
  /** The docking computer's berth: the station and the side it comes in on. */
  let autodock: FlightBody | null = null;
  const berthDir = new THREE.Vector3();
  /** The arrival: the world being flown down to, how long it has been
   *  running, how far out it began, and the two directions it swings
   *  between — the one the ship was in, and the one it lands from. */
  let arrival: FlightBody | null = null;
  let arrivalClock = 0;
  let arrivalRadii = 12;
  /** Which run: the entry through air, the burn over vacuum, or — for the
   *  worlds flown down from orbit in their own scene — orbit insertion, where
   *  nothing glows and the air the orrery draws is not flown through. */
  let arrivalProfile: ApproachProfile = 'air';
  /** What the profile says the air is doing to the hull this frame, and how
   *  hard the engines are flaring against the fall. */
  let arrivalHeat = 0;
  let arrivalBurn = 0;
  /** The dive's world has no air: a retro burn instead of a glow. */
  let arrivalAirless = false;
  /** The landing zone's memory: the cooldown since the last start. */
  const landArm = makeLandArm();
  const arrivalFrom = new THREE.Vector3();
  const arrivalTo = new THREE.Vector3();
  const arrivalAt = new THREE.Vector3();
  const arrivalNext = new THREE.Vector3();
  const arrivalLook = new THREE.Vector3();
  const berth = new THREE.Vector3();
  /** How near a station has to be before its docking computer will answer. */
  const dockReach = (b: FlightBody) => Math.max(b.radius * DOCK_ASSIST_RADII, DOCK_ASSIST_MIN);
  let orderId = '';
  let orderHits = ORDER_HITS;
  let orderDoneHold = 0;

  /** Whatever the player is flying right now — the ship, or the suit. */
  const actor = () => (pilot === 'ship' ? group : evaG);
  const parts = () => (pilot === 'ship' ? shipParts : evaParts);
  const hullRadius = () => (pilot === 'ship' ? HULL_RADIUS : EVA_HULL_RADIUS);

  const setAlert = (a: FlightAlert, hold: number) => {
    heldAlert = a;
    alertHold = hold;
  };

  const fire = (enemies: AlienHandle['enemies']) => {
    const b = bolts.find((x) => x.life < 0);
    if (!b) return;
    cannonIdx = (cannonIdx + 1) % cannonTips.length;
    group.updateMatrixWorld(true);
    cannonTips[cannonIdx].getWorldPosition(b.mesh.position);
    b.mesh.position.addScaledVector(fwd, 2 * H);
    // Guns are boresighted to converge well ahead of the nose…
    tmp.copy(group.position).addScaledVector(fwd, BORESIGHT);
    // …and bend a little toward a hostile sitting near the reticle, because
    // browser mouse-flight combat is otherwise a coin toss.
    let bestDot = Math.cos(AIM_ASSIST_CONE);
    for (const e of enemies) {
      // Friendly and neutral craft are fair game, but the sight does not pull toward them.
      if (e.hostile === false) continue;
      tmp2.copy(e.group.position).sub(group.position);
      const d = tmp2.length();
      if (d < 1e-9 || d > BORESIGHT * 3) continue;
      const dot = tmp2.divideScalar(d).dot(fwd);
      if (dot > bestDot) {
        bestDot = dot;
        tmp.copy(e.group.position);
      }
    }
    b.dir.copy(tmp).sub(b.mesh.position).normalize();
    // A held trigger walks the shots off the line a little.
    if (spread > 0) {
      tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(b.dir);
      if (tmp.lengthSq() > 1e-12) b.dir.addScaledVector(tmp.normalize(), Math.random() * spread).normalize();
    }
    spread = Math.min(SPREAD_MAX, spread + SPREAD_PER_SHOT);
    b.mesh.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), b.dir);
    b.velocity.copy(b.dir).multiplyScalar(BOLT_SPEED).add(vel);
    b.life = 0;
    b.mesh.visible = true;
    weaponFx.muzzle(b.mesh.position, b.dir, PULSE_FLASH);
    handle.onFire?.(b.mesh.position, b.velocity, 'pulse');
    audio.laser();
    rig.kick(0.05);
  };

  /** A shot of any gun landed on a craft: the light where it struck, the
   *  hull's flicker, the crosshair's marker; a kill blows it apart. */
  const landed = (e: AlienHandle['enemies'][number], killed: boolean, at: THREE.Vector3) => {
    weaponFx.impact(at, IMPACT, e.radius * 1.6);
    tel.hitMarker = 1;
    if (!killed) {
      weaponFx.flicker(e.group, e.radius * 2.6);
      // A hit is felt as well as seen: a tick in the rig.
      rig.kick(0.06);
      return;
    }
    tel.kills += 1;
    tel.killMarker = 1;
    weaponFx.explode(e.group.position, e.radius * 1.2);
    const big = e.radius > 0.003 || e.kind === 'mothership' || e.kind === 'gunship';
    audio.blast(big);
    shakeFrom(e.group.position, e.radius * 2);
    // The lens punches in on a kill, and a big one is held in slow motion.
    rig.surge(big ? -0.35 : -0.15);
    if (big) slowMo.trigger(e.kind === 'mothership' ? 'boss' : 'kill');
  };

  /** A kick of the camera for something going off nearby, by how big it
   *  was against how far. The rig keeps it to a trace under reduced motion. */
  const shakeFrom = (at: THREE.Vector3, size: number) => {
    const d = Math.max(at.distanceTo(group.position), 1e-6);
    const k = Math.min(0.7, (size / d) * 1.5);
    if (k > 0.02) rig.kick(k);
  };

  const spawn = (anchor: FlightAnchor) => {
    pilot = 'ship';
    evaG.visible = false;
    group.position.copy(anchor.position);
    group.lookAt(anchor.lookAt);
    group.rotateY(anchor.yaw);
    vel.set(0, 0, 0);
    angVel.set(0, 0, 0);
    pendYaw = pendPitch = 0;
    input.mouseDX = 0;
    input.mouseDY = 0;
    input.modeRequest = null;
    input.foilsToggle = false;
    input.eject = false;
    hull = MAX_HULL;
    shield = MAX_SHIELD;
    sinceHit = 99;
    heat = 0;
    heatSoak = 0;
    energy = 1;
    boostCharge = 1;
    sinceBoost = 99;
    crashT = -1;
    dockedTo = null;
    autodock = null;
    arrival = null;
    tel.approachPhase = '';
    tel.approachId = '';
    tel.approachT = tel.approachLegT = 0;
    tel.landCue = '';
    input.diveRequest = null;
    // A new start — the game's, a respawn, the climb back from a surface —
    // never lands at once: the zone waits out a short cooldown.
    disarm(landArm);
    audio.stopCharge();
    dockHold = 0;
    mode = 'cruise';
    regime = regimes.cruise;
    eased.yaw = eased.pitch = 0;
    eff.max = regime.max;
    eff.boost = regime.boost;
    eff.accel = regime.accel;
    eff.turn = regime.turn;
    jumpPhase = 'none';
    foilsForced = null;
    lowShieldWarned = false;
    group.visible = true;
    shipFx.clear();
    armory.clear();
    tel.hurtT = 0;
    input.dodge = 0;
    dodgeCool = 0;
    dodgeT = 99;
    // Back at the cruise distance, or the camera snaps to the old regime's
    // and then visibly zooms in for a second after every respawn.
    camBack = Math.max(MIN_CAM_BACK, regimes.cruise.camBack * THREE.MathUtils.clamp(input.camZoom || 1, CAM_ZOOM_MIN, CAM_ZOOM_MAX));
    rig.snap();
    tel.hp = hull;
    tel.shield = shield;
    tel.crashed = false;
    tel.respawnIn = 0;
    tel.pilot = 'ship';
    holeFall.reset();
  };

  /** Come alongside: the berth holds the ship a few hull-lengths off the
   *  structure with the nose already pointing out, so W departs. */
  const dock = (b: FlightBody, outward: THREE.Vector3) => {
    autodock = null;
    dockedTo = b;
    dockHold = DOCK_HOLD;
    dockOffset.copy(outward).multiplyScalar(b.radius + HULL_RADIUS + DOCK_GAP);
    group.position.copy(b.position).add(dockOffset);
    group.lookAt(tmp.copy(group.position).add(outward));
    vel.set(0, 0, 0);
    angVel.set(0, 0, 0);
    pendYaw = pendPitch = 0;
    mode = 'cruise';
    regime = regimes.cruise;
    eased.yaw = eased.pitch = 0;
    setAlert('docked', 4);
    audio.confirm();
    rig.snap();
  };

  const undock = () => {
    if (!dockedTo) return;
    vel.copy(dockOffset).normalize().multiplyScalar(0.25 * regimes.cruise.max);
    dockedTo = null;
    setAlert('undocked', 2);
    audio.confirm();
  };

  /** Standing order: one world in the system the ship is actually in. */
  const pickOrder = (w: FlightWorld, from: THREE.Vector3) => {
    const pool = w.bodies.filter((b) => b.kind === 'planet' && !b.destroyed
      && !ORDER_SPARED.has(b.id) && from.distanceTo(b.position) < SYSTEM_REACH);
    if (pool.length === 0) {
      // Nothing in reach worth naming — look again in a few seconds rather
      // than rebuilding the pool every frame.
      orderDoneHold = 5;
      return;
    }
    orderId = pool[Math.floor(Math.random() * pool.length)].id;
    orderHits = ORDER_HITS;
  };

  const destroyWorld = (b: FlightBody, from: THREE.Vector3) => {
    tmp2.copy(from).sub(b.position);
    if (tmp2.lengthSq() < 1e-12) tmp2.set(0, 1, 0);
    tmp2.normalize();
    blast.trigger(b.position, tmp2, null, vel, b.radius / (8 * H));
    b.destroyed = true;
    audio.boom();
    rig.kick(1.2);
    slowMo.trigger('boss');
    tel.jumpFlash = 0.9;
    orderId = '';
    orderDoneHold = ORDER_DONE_HOLD;
  };

  const destroyStation = (b: FlightBody, from: THREE.Vector3) => {
    tmp2.copy(from).sub(b.position).normalize();
    if (tmp2.lengthSq() < 0.5) tmp2.set(0, 1, 0);
    blast.trigger(b.position, tmp2, b, vel);
    b.destroyed = true;
    audio.boom();
  };

  const doCrash = (at: THREE.Vector3, normal: THREE.Vector3, body: FlightBody | null) => {
    if (jumpPhase !== 'none') {
      jumpPhase = 'none';
      jumpT = 0;
      mode = 'cruise';
      regime = regimes.cruise;
      audio.stopCharge();
    }
    holeFall.reset();
    shipFx.clear();
    crash.trigger(at, normal, body, vel);
    crashLook.copy(at);
    vel.set(0, 0, 0);
    angVel.set(0, 0, 0);
    hull = 0;
    shield = 0;
    crashT = 0;
    rig.kick(1.5);
    heat = 0;
    actor().visible = false;
    for (const b of bolts) {
      b.life = -1;
      b.mesh.visible = false;
    }
    armory.clear();
    audio.boom();
    tel.hp = 0;
    tel.shield = 0;
    tel.hitFlash = 1;
    tel.crashed = true;
    tel.jumpFlash = 0.8;
  };

  /** Shields take the hit first; whatever is left reaches the hull. */
  const damage = (amount: number, fromHeat: boolean, from?: THREE.Vector3) => {
    if (crashT >= 0 || jumpPhase === 'travel') return;
    sinceHit = 0;
    const hadShield = shield > 0;
    const toShield = Math.min(shield, amount);
    shield -= toShield;
    const rest = amount - toShield;
    if (rest > 0) hull = Math.max(0, hull - rest);
    tel.shield = shield;
    tel.hp = hull;
    if (!fromHeat) {
      if (from) {
        hurtFrom.copy(from).sub(actor().position);
        hurtLive = hurtFrom.lengthSq() > 1e-14;
        if (hurtLive) tel.hurtT = 1;
      }
      if (toShield > 0) shipFx.shieldHit(from ?? null, toShield / 30);
      tel.hitFlash = 1;
      rig.kick(rest > 0 ? 0.5 : 0.25);
      audio.hit(rest > 0);
    }
    if (hadShield && shield <= 0) {
      setAlert('shielddown', 2.2);
      audio.warn();
    } else if (shield > 0 && shield < MAX_SHIELD * 0.25 && !lowShieldWarned) {
      lowShieldWarned = true;
      setAlert('lowshield', 1.6);
    }
    if (shield > MAX_SHIELD * 0.25) lowShieldWarned = false;
    if (hull <= 0) {
      up.set(0, 1, 0).applyQuaternion(actor().quaternion);
      doCrash(tmp.copy(actor().position), up, null);
    } else if (hull < MAX_HULL * 0.25 && rest > 0) {
      if (alertHold <= 0 || heldAlert !== 'hullcritical') audio.warn();
      setAlert('hullcritical', 2);
    }
  };

  const camFrame: CameraFrame = {
    view: 'chase',
    position: group.position,
    quaternion: group.quaternion,
    velocity: vel,
    angular: angVel,
    speedFrac: 0,
    accelRef: REGIMES.cruise.accel,
    boost: false,
    bank: 0,
    camBack: REGIMES.cruise.camBack,
    camUp: CAM_UP,
    lookAhead: 6 * U,
    fov: REGIMES.cruise.fov,
    cockpitEye: COCKPIT_EYE,
    orbitYaw: 0,
    orbitPitch: 0,
    heat: 0,
    entry: 0,
    crashLook,
  };

  const updateCamera = (dt: number, camera: THREE.PerspectiveCamera, fovTarget: number, bodies: readonly FlightBody[] = []) => {
    const a = actor();
    // The arrival flies its own choreography on the chase rig; the suit has no cockpit.
    // The jump and the black hole are framed for the chase alone.
    const chaseOnly = !!arrival || jumpPhase !== 'none' || holeFall.phase === 'fall' || holeFall.phase === 'dark';
    camFrame.view = crashT >= 0 ? 'crash' : view === 'cockpit' ? (pilot === 'ship' ? 'cockpit' : 'chase') : chaseOnly ? 'chase' : view;
    // From the cockpit the run is seen from the seat, as it always was.
    camFrame.cine = arrival && camFrame.view === 'chase' ? arrivalShot() : null;
    camFrame.position = a.position;
    camFrame.quaternion = a.quaternion;
    camFrame.speedFrac = eff.max > 0 ? vel.length() / eff.max : 0;
    camFrame.accelRef = eff.accel;
    camFrame.boost = tel.boost;
    camFrame.bank = bank;
    camFrame.camBack = camBack;
    camFrame.camUp = pilot === 'ship' ? CAM_UP : EVA_CAM_UP;
    camFrame.lookAhead = pilot === 'ship' ? 6 * U : 2 * E;
    camFrame.fov = fovTarget;
    camFrame.orbitYaw = input.orbiting ? input.orbitYaw : 0;
    camFrame.orbitPitch = input.orbiting ? input.orbitPitch : 0;
    camFrame.heat = heat;
    // The entry shakes the rig harder than ordinary heating, and a retro
    // burn shakes it a little: the frame under the seat, not the air.
    camFrame.entry = arrival ? Math.max(arrivalHeat, arrivalBurn * 0.35) : 0;
    rig.update(dt, camFrame, camera);
    // The chase camera sits behind and above the ship: skimming a world
    // nose-up it would sink into the ground and the world would vanish
    // (seen from inside). Lift it back out over the surface.
    for (const b of bodies) {
      if (b.destroyed) continue;
      const floor = b.radius + 2 * FLIGHT_NEAR;
      camLift.subVectors(camera.position, b.position);
      const d = camLift.length();
      if (d >= floor || d < 1e-9) continue;
      camera.position.copy(b.position).addScaledVector(camLift, floor / d);
      camera.updateMatrixWorld();
    }
  };
  const camLift = new THREE.Vector3();
  /** Where the last hit came from, relative to the ship. */
  const hurtFrom = new THREE.Vector3();
  let hurtLive = false;
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();

  const updateDust = (dt: number, speed: number) => {
    const jumping = jumpPhase === 'travel';
    let stretch: number;
    if (jumping) {
      flow.copy(jumpDir).multiplyScalar(JUMP_FLOW);
      stretch = 0.5;
    } else if (jumpPhase === 'charge') {
      // Charging: space begins to pour past before the ship moves at all.
      const k = Math.min(1, jumpT / JUMP_CHARGE);
      flow.copy(jumpDir).multiplyScalar(JUMP_FLOW * 0.18 * k * k);
      stretch = 0.06 + 0.4 * k * k;
    } else {
      flow.copy(vel);
      // Motes at cruise, streaks once the ship is really moving, and long
      // drawn lines in the ultra regime.
      stretch = 0.02 + 0.06 * THREE.MathUtils.clamp(speed / (10 * U), 0, 1)
        + 0.07 * THREE.MathUtils.clamp((speed - 12 * U) / (80 * U), 0, 1);
    }
    // Reduced motion: motes drift past, they never draw out into lines.
    if (reducedMotion) stretch = Math.min(stretch, 0.03);
    const half = DUST_BOX / 2;
    // The mesh rides on the ship; the buffer is ship-relative (see above).
    dust.position.copy(actor().position);
    for (let i = 0; i < DUST_N; i++) {
      const r = dustRel[i];
      r.addScaledVector(flow, -dt);
      if (r.x > half) r.x -= DUST_BOX; else if (r.x < -half) r.x += DUST_BOX;
      if (r.y > half) r.y -= DUST_BOX; else if (r.y < -half) r.y += DUST_BOX;
      if (r.z > half) r.z -= DUST_BOX; else if (r.z < -half) r.z += DUST_BOX;
      const o = i * 6;
      dustPos[o] = r.x;
      dustPos[o + 1] = r.y;
      dustPos[o + 2] = r.z;
      dustPos[o + 3] = r.x - flow.x * stretch;
      dustPos[o + 4] = r.y - flow.y * stretch;
      dustPos[o + 5] = r.z - flow.z * stretch;
    }
    dustGeom.getAttribute('position').needsUpdate = true;
    if (jumping) {
      dustMat.opacity = 0.95;
      dustMat.color.setRGB(0.9, 1.2, 2.0);
    } else {
      // The tapered tails carry half the light the flat lines did: a little
      // more opacity keeps the field as present, and the boost lifts it.
      dustMat.opacity = Math.min(1, THREE.MathUtils.clamp(speed / (3 * U), 0.06, 1) * 0.62 * (tel.boost ? 1.25 : 1));
      dustMat.color.setRGB(0.67, 0.77, 1.0);
    }
    dust.visible = crashT < 0 && dustMat.opacity > 0.01;
  };

  /** The hyperspace tunnel: streaks on a ring around the line of flight,
   *  sliding toward the ship, growing brighter and tighter as the jump runs. */
  const updateTunnel = (dt: number, timeSec: number) => {
    // How far open the warp wants to be: a hint of it as the drive charges,
    // all of it in the jump, and a tail that decompresses after arrival.
    const target = jumpPhase === 'travel' ? 1 : jumpPhase === 'charge' ? 0.3 * Math.min(1, jumpT / JUMP_CHARGE) : 0;
    warpOpen += (target - warpOpen) * (1 - Math.exp(-dt * (target > warpOpen ? 6 : 3.4)));
    if (warpOpen < 0.004) warpOpen = 0;

    // The shockwave thrown off on arrival.
    if (shockT >= 0) {
      shockT += dt;
      const k = Math.min(1, shockT / 0.85);
      ring.visible = true;
      ring.position.copy(group.position);
      warpQ.setFromUnitVectors(UP_Z, jumpDir);
      ring.quaternion.copy(warpQ);
      ring.scale.setScalar((1.5 + 44 * k * k) * U);
      ringMat.opacity = (1 - k) * 0.9;
      if (k >= 1) { shockT = -1; ring.visible = false; }
    } else if (jumpPhase === 'charge') {
      // Charging: a ring of light closes onto the hull.
      const k = Math.min(1, jumpT / JUMP_CHARGE);
      ring.visible = true;
      ring.position.copy(group.position).addScaledVector(jumpDir, 2 * H);
      warpQ.setFromUnitVectors(UP_Z, jumpDir);
      ring.quaternion.copy(warpQ);
      ring.scale.setScalar((14 - 12.4 * k * k) * U);
      ringMat.opacity = 0.2 + 0.75 * k;
    } else if (shockT < 0 && jumpPhase !== 'travel') {
      ring.visible = false;
    }

    warp.visible = warpOpen > 0;
    if (warp.visible) {
      warpMat.uniforms.uTime.value = timeSec;
      warpMat.uniforms.uOpen.value = warpOpen;
      warpMat.uniforms.uTight.value = jumpPhase === 'travel' ? 1 : 0.35;
      warp.position.copy(group.position).addScaledVector(jumpDir, WARP_LEN * 0.34);
      warpQ.setFromUnitVectors(UP_Y, jumpDir);
      warp.quaternion.copy(warpQ);
      // The tube breathes: wide at entry, tight down the middle, blooming
      // out again as the destination comes up.
      const s = jumpPhase === 'travel' ? Math.min(1, jumpT / JUMP_TRAVEL) : 0;
      const squeeze = 1 - 0.42 * Math.sin(s * Math.PI);
      warp.scale.set(squeeze, 1, squeeze);
    }

    if (jumpPhase !== 'travel') {
      tunnel.visible = false;
      return;
    }
    tunnel.visible = true;
    const s = Math.min(1, jumpT / JUMP_TRAVEL);
    const tighten = 1 - 0.55 * Math.sin(s * Math.PI);
    up.set(0, 1, 0);
    if (Math.abs(up.dot(jumpDir)) > 0.9) up.set(1, 0, 0);
    right.crossVectors(jumpDir, up).normalize();
    up.crossVectors(right, jumpDir).normalize();
    const p = group.position;
    const len = (12 + 26 * Math.sin(s * Math.PI)) * U;
    for (let i = 0; i < TUNNEL_N; i++) {
      const a = tunnelSeed[i * 3];
      const r = tunnelSeed[i * 3 + 1] * 9 * U * tighten;
      // Each streak slides back along the tunnel and wraps.
      let z = (tunnelSeed[i * 3 + 2] + jumpT * 1.7) % 1;
      z = (z - 0.5) * 60 * U;
      const cx = Math.cos(a) * r;
      const cy = Math.sin(a) * r;
      const o = i * 6;
      tunnelPos[o] = p.x + right.x * cx + up.x * cy + jumpDir.x * z;
      tunnelPos[o + 1] = p.y + right.y * cx + up.y * cy + jumpDir.y * z;
      tunnelPos[o + 2] = p.z + right.z * cx + up.z * cy + jumpDir.z * z;
      tunnelPos[o + 3] = tunnelPos[o] + jumpDir.x * len;
      tunnelPos[o + 4] = tunnelPos[o + 1] + jumpDir.y * len;
      tunnelPos[o + 5] = tunnelPos[o + 2] + jumpDir.z * len;
    }
    tunnelGeom.getAttribute('position').needsUpdate = true;
    tunnelMat.opacity = 0.55 + 0.4 * Math.sin(s * Math.PI);
  };

  // ── The arrival: the ship flies itself down ──
  // Asked for with a world under the nose, the ship turns onto it, runs in,
  // swings around to the side the Earth is on and pitches over with the
  // ground in the windscreen. The profile is in flight-approach.ts; this
  // puts the hull on it and keeps the pilot's hands off the controls.
  const arrivalPointAt = (radii: number, swing: number, body: FlightBody, out: THREE.Vector3) => {
    out.copy(arrivalFrom).lerp(arrivalTo, swing);
    if (out.lengthSq() < 1e-12) out.copy(arrivalTo);
    out.normalize().multiplyScalar(body.radius * radii).add(body.position);
  };
  const armApproach = (world: FlightWorld, id: string, profile?: ApproachProfile) => {
    const body = world.bodies.find((b) => b.id === id && !b.destroyed);
    if (!body || pilot !== 'ship' || crashT >= 0 || jumpPhase !== 'none' || arrival) return;
    arrival = body;
    arrivalClock = 0;
    cineArmed = false;
    arrivalProfile = profile ?? approachProfileFor(id, body.atmosphere);
    arrivalAirless = isAirlessSite(id, body.atmosphere);
    arrivalHeat = 0;
    arrivalBurn = 0;
    autodock = null;
    dockedTo = null;
    arrivalFrom.copy(group.position).sub(body.position);
    arrivalRadii = arrivalFrom.length() / body.radius;
    if (arrivalFrom.lengthSq() < 1e-12) arrivalFrom.set(0, 0, 1);
    arrivalFrom.normalize();
    // The crew come down on the side home is on, so the Earth stands behind
    // the mare the whole way in. Around another star, the star does instead.
    const home = world.bodies.find((b) => b.id === 'earth' && b !== body)
      ?? world.bodies.find((b) => b.kind === 'star' && b !== body);
    if (arrivalProfile === 'dive') arrivalTo.copy(arrivalFrom);
    else if (home) arrivalTo.copy(home.position).sub(body.position).normalize();
    else arrivalTo.copy(arrivalFrom);
    if (arrivalTo.lengthSq() < 1e-12 || arrivalTo.dot(arrivalFrom) < -0.999) {
      arrivalTo.set(-arrivalFrom.y, arrivalFrom.x, arrivalFrom.z).normalize();
    }
    tel.approachId = body.id;
    tel.approachPhase = arrivalProfile === 'dive' ? 'dive' : 'transit';
    tel.approachT = 0;
    tel.approachLegT = 0;
  };
  const stepApproach = (dt: number) => {
    const body = arrival;
    if (!body) return;
    if (input.approachSkip) {
      input.approachSkip = false;
      arrivalClock = APPROACH_SECONDS;
    } else {
      arrivalClock += dt;
    }
    const dive = arrivalProfile === 'dive';
    const pose = approachPose(arrivalClock, arrivalRadii, arrivalProfile);
    const ahead = approachPose(arrivalClock + Math.max(dt, 1 / 120), arrivalRadii, arrivalProfile);
    arrivalHeat = dive ? diveHeat(pose.t, arrivalAirless) : entryHeat(arrivalClock, arrivalProfile);
    arrivalBurn = dive ? diveBurn(pose.t, arrivalAirless) : descentBurn(arrivalClock, arrivalProfile);
    arrivalPointAt(pose.radii, pose.swing, body, arrivalAt);
    arrivalPointAt(ahead.radii, ahead.swing, body, arrivalNext);
    // The integrator does the move; this is the velocity that lands on it.
    vel.copy(arrivalNext).sub(group.position).divideScalar(Math.max(dt, 1e-4));
    // Nose along the track, coming down onto the ground as the profile asks.
    arrivalLook.copy(arrivalNext).sub(arrivalAt);
    if (arrivalLook.lengthSq() < 1e-12) arrivalLook.copy(arrivalTo).multiplyScalar(-1);
    arrivalLook.normalize();
    tmp2.copy(body.position).sub(arrivalAt).normalize();
    arrivalLook.lerp(tmp2, pose.pitch);
    if (arrivalLook.lengthSq() < 1e-12) arrivalLook.copy(tmp2);
    arrivalLook.normalize();
    qA.copy(group.quaternion);
    group.lookAt(tmp.copy(group.position).add(arrivalLook));
    qB.copy(group.quaternion);
    group.quaternion.copy(qA).slerp(qB, 1 - Math.exp(-dt * 2.6));
    angVel.set(0, 0, 0);
    // The camera walks around to the nose through the approach, so the Earth
    // they came from stands behind the ship over the mare, then falls back
    // onto the tail as the air (or the burn) takes hold, and rides there,
    // behind and a little above, through the glide to the ground.
    // The dive keeps the camera on the tail: it pushes in behind the ship.
    const around = dive ? 0 : pose.phase === 'approach' ? THREE.MathUtils.smoothstep(pose.legT, 0, 1)
      : pose.phase === 'entry' || pose.phase === 'burn' || pose.phase === 'orbit' ? 1 - THREE.MathUtils.smoothstep(pose.legT, 0, 0.55) : 0;
    input.orbitYaw = around * Math.PI * 0.86;
    input.orbitPitch = around * 0.22;
    tel.approachPhase = pose.phase;
    tel.approachT = pose.t;
    tel.approachLegT = pose.legT;
    // The dive's end: the ship holds there, nose down over the world, until
    // the deck has cut to the surface and paused the flight (or a new start
    // takes it somewhere else).
    if (pose.done && dive) {
      vel.set(0, 0, 0);
      arrivalBurn = 0;
      return;
    }
    // Down: the deck takes the con from here and opens the surface.
    if (pose.done) {
      arrival = null;
      // Handed to the surface: the zone must not take the ship a second time.
      disarm(landArm);
      arrivalHeat = 0;
      arrivalBurn = 0;
      input.orbitYaw = 0;
      input.orbitPitch = 0;
    }
  };

  /** The landing's establishing shot: through the first leg the camera
   *  stands off to the side of the run, wide, with the ship coming in and
   *  the base's side of the world in frame; then it hands back to the
   *  chase choreography above. Only the camera: the run itself is the same. */
  const cineShot: CineShot = { position: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, weight: 0 };
  const cineBase = new THREE.Vector3();
  const cineSide = new THREE.Vector3();
  const cineRun = new THREE.Vector3();
  let cineArmed = false;
  const arrivalShot = (): CineShot | null => {
    const body = arrival;
    if (!body || arrivalProfile === 'dive' || !getSettings().longLanding || reducedMotion) return null;
    const legs = legsFor(arrivalProfile);
    const first = legs[0]?.seconds ?? 0;
    const t = arrivalClock;
    if (first <= 0 || t >= first) { cineArmed = false; return null; }
    if (!cineArmed) {
      // Fixed once per arrival: where the base is, and a spot off the run.
      cineArmed = true;
      cineBase.copy(arrivalTo).multiplyScalar(body.radius).add(body.position);
      const run = cineRun.copy(cineBase).sub(group.position);
      const len = Math.max(run.length(), body.radius);
      cineSide.crossVectors(run, arrivalFrom);
      if (cineSide.lengthSq() < 1e-16) cineSide.set(0, 1, 0).cross(run);
      if (cineSide.lengthSq() < 1e-16) cineSide.set(1, 0, 0);
      cineSide.normalize();
      cineShot.position.copy(group.position).lerp(cineBase, 0.55)
        .addScaledVector(cineSide, Math.min(len * 0.45, body.radius * 3.2));
    }
    // The ship and the base both in the frame; the lens wide.
    cineShot.look.copy(group.position).lerp(cineBase, 0.35);
    cineShot.fov = 62;
    // In over a fifth of a second, out across the last second of the leg.
    cineShot.weight = Math.min(1, t / 0.2) * (1 - THREE.MathUtils.smoothstep(t, first - 1, first));
    return cineShot;
  };

  /** A hostile craft that came within a hull's breadth or two at speed and
   *  went by without touching: the moment is held in slow motion. Read at
   *  the closest point of the pass, once per pass. */
  const missGap = new WeakMap<AlienHandle['enemies'][number], number>();
  const nearMisses = (enemies: AlienHandle['enemies']) => {
    const hullR = shipParts.length * 0.5;
    const fast = eff.max > 0 && vel.length() > eff.max * 0.45;
    for (const e of enemies) {
      const d = e.group.position.distanceTo(group.position);
      const close = hullR * 2.5 + e.radius * 1.5;
      const was = missGap.get(e);
      // Closing: keep the nearest so far. Opening again after a close pass: that was the miss.
      if (d < close) missGap.set(e, was === undefined ? d : Math.min(was, d));
      else if (was !== undefined) {
        missGap.delete(e);
        if (fast && was > hullR + e.radius && e.hostile !== false && e.hp > 0) slowMo.trigger('nearMiss');
      }
    }
  };

  const holdTelemetry = (camera: THREE.PerspectiveCamera, dt: number) => {
    tel.speed = tel.speedKmS = tel.speedC = tel.speedFrac = 0;
    tel.throttle = 0;
    tel.boost = false;
    tel.driveReady = false;
    tel.alert = '';
    tel.heat = 0;
    tel.atmo = 0;
    tel.shake = rig.shake();
    tel.radarCount = 0;
    tel.canBoard = false;
    tel.nav.on = 0;
    tel.navId = '';
    tel.docked = false;
    tel.docking = false;
    tel.canDock = false;
    tel.supply = false;
    tel.commsLine = 0;
    tel.contact = 'none';
    updateCamera(dt, camera, REGIMES.cruise.fov);
    updateDust(dt, 0);
    updateTunnel(dt, 0);
    for (const j of shipParts.rcs) j.mat.opacity = 0;
  };

  const handle: PlayerShipHandle = {
    group,
    fillAnchor,
    fillDistance: 80 * H,
    boltGroup,
    fxGroup,
    eva: evaG,
    parts: shipParts,
    spawn,
    velocity: vel,
    takeDamage(amount, from) {
      damage(amount, false, from);
    },
    repair(h, s) {
      if (crashT >= 0) return;
      hull = Math.min(MAX_HULL, hull + h);
      shield = Math.min(MAX_SHIELD, shield + s);
      tel.hp = hull;
      tel.shield = shield;
      if (shield > MAX_SHIELD * 0.25) lowShieldWarned = false;
      audio.confirm();
    },
    update(dt, timeSec, camera, aliens, world) {
      audio.setPaused(session.paused || session.photo);
      if (shipParts.skin !== session.shipSkin) applySkin(shipParts, session.shipSkin);
      if (session.paused || session.photo) return;
      audio.muffle(slowMo.muffle());
      // One step is never longer than a tenth of a second, whatever the
      // caller was doing between frames.
      dt = Math.min(0.1, Math.max(0, dt));
      tel.frame += 1;
      if (input.approachRequest) {
        const id = input.approachRequest;
        input.approachRequest = null;
        armApproach(world, id);
      }
      if (input.diveRequest) {
        const id = input.diveRequest;
        input.diveRequest = null;
        if (!dockedTo && !autodock && tel.swallow === '') armApproach(world, id, 'dive');
      }
      // Hands off the controls while the ship flies its own arrival: the one
      // thing the pilot can still do is skip it, and that is read in the step.
      if (arrival) {
        input.thrust = 0;
        input.yaw = input.lookYaw = input.pitch = input.roll = 0;
        input.mouseDX = input.mouseDY = 0;
        input.boost = input.fire = input.align = false;
        input.dockRequest = input.landRequest = input.eject = input.foilsToggle = false;
        input.dodge = 0;
        input.modeRequest = null;
      }
      if (input.relaunch) {
        // The world the crew went down to is still the nearest one on the
        // telemetry — the deck was paused the whole time they were away —
        // unless they never flew down at all, and the deck names it instead.
        const came = input.relaunchAt || tel.nearId;
        const from = world.bodies.find((b) => b.id === came && !b.destroyed)
          ?? world.bodies.find((b) => b.id === 'moon' && !b.destroyed);
        // A canvas that has only just been built has the planets, but its
        // moons are still at their parents' centres for a frame or two.
        // Spawning into that puts the crew back at the Earth, so the climb
        // out waits for a world that has settled — and gives up eventually
        // rather than leaving the ship in limbo.
        relaunchTries += 1;
        const settled = !!from && relaunchTries > 3;
        if (settled || relaunchTries > 240) {
          input.relaunch = false;
          input.relaunchAt = '';
          relaunchTries = 0;
        }
        if (from && settled) {
          // Up from the base: a couple of radii out along the line the ship
          // went down, nose away from the surface, a little way on.
          tmp.copy(group.position).sub(from.position);
          if (tmp.lengthSq() < 1e-12) tmp.set(0, 1, 0);
          tmp.normalize();
          relaunchAnchor.position.copy(from.position).addScaledVector(tmp, from.radius * 2.4);
          relaunchAnchor.lookAt.copy(relaunchAnchor.position).add(tmp);
          spawn(relaunchAnchor);
          vel.copy(tmp).multiplyScalar(0.2 * regimes.cruise.max);
        }
      }
      tel.hitFlash = Math.max(0, tel.hitFlash - dt * 2.5);
      tel.jumpFlash = Math.max(0, tel.jumpFlash - dt * 1.6);
      tel.hitMarker = Math.max(0, tel.hitMarker - dt * 5);
      tel.killMarker = Math.max(0, tel.killMarker - dt * 1.6);
      tel.hurtT = Math.max(0, tel.hurtT - dt * 1.1);
      alertHold -= dt;
      crash.update(dt);
      blast.update(dt);
      weaponFx.update(dt);
      if (input.weaponPick) {
        armory.select(input.weaponPick);
        input.weaponPick = null;
      }
      if (input.weaponStep) {
        armory.step(input.weaponStep);
        input.weaponStep = 0;
      }
      if (armory.weapon !== tel.weapon) {
        tel.weapon = armory.weapon;
        audio.weaponSwitch();
      }
      if (jumpPhase !== 'none' || crashT >= 0) {
        input.mouseDX = input.mouseDY = 0;
        input.dockRequest = false;
        pendYaw = pendPitch = 0;
      }
      const enemies = aliens.enemies;
      tel.systemName = arrivedHold > 0 ? jumpName : jumpPhase === 'none' ? world.systemName : jumpOrigin;
      if (arrivedHold > 0) arrivedHold -= dt;
      tel.targetName = jumpPhase === 'none' ? world.jump.name : jumpName;
      // Latched for the jump: mid-run the canvas already counts the ship as
      // in the destination system, and the live figure would jump.
      tel.targetLy = jumpPhase !== 'none' ? jumpLy : world.jump.distanceLy;

      // ── Wreck: hold the camera on the impact, count down, respawn. ──
      if (crashT >= 0) {
        crashT += dt;
        if (crashT >= RESPAWN_DELAY) {
          spawn(world.home);
        } else {
          tel.respawnIn = RESPAWN_DELAY - crashT;
          holdTelemetry(camera, dt);
          return;
        }
      }

      // ── Black hole: the well, spaghettification, the horizon and the way
      // out (black-hole-fall.ts). From the point of no return the hole has
      // the frame; past the horizon the ship is spat back out by the Earth. ──
      {
        const flown = parts();
        const act = holeFall.step(dt, world.bodies, actor(), flown.hull, flown.length, vel, input.thrust,
          eff.accel * (input.boost && input.thrust > 0 && boostCharge > BOOST_FLOOR ? 2 : 1),
          jumpPhase === 'none' && !arrival && !dockedTo && !autodock);
        if (act === 'respawn') {
          spawn(holeFall.homeAnchor(world));
          audio.drone(0);
          audio.whoosh();
          tel.jumpFlash = holeFall.flash;
        } else if (act === 'hold') {
          heat = 0;
          rig.kick(holeFall.shake);
          camBack += (holeFall.camBack(regimes.cruise.camBack) - camBack) * (1 - Math.exp(-dt * 1.5));
          updateCamera(dt, camera, holeFall.fov(regimes.cruise.fov), world.bodies);
          updateDust(dt, vel.length());
          updateTunnel(dt, timeSec);
          for (const j of shipParts.rcs) j.mat.opacity = 0;
          audio.drone(holeFall.phase === 'fall' ? 1 : 0, holeFall.rise);
          tel.shake = rig.shake();
        }
        holeFall.fillTelemetry(tel, act === 'hold');
        if (act === 'hold') return;
      }

      energy = Math.min(1, energy + ENERGY_REGEN * dt);
      sinceBoost += dt;
      if (sinceBoost > BOOST_REGEN_DELAY) boostCharge = Math.min(1, boostCharge + BOOST_REGEN * dt);
      sinceHit += dt;
      if (shield < MAX_SHIELD && sinceHit > SHIELD_REGEN_DELAY) {
        shield = Math.min(MAX_SHIELD, shield + SHIELD_REGEN_PER_SEC * dt);
        tel.shield = shield;
      }
      if (hull < MAX_HULL && sinceHit > HULL_REGEN_DELAY) {
        hull = Math.min(MAX_HULL, hull + HULL_REGEN_PER_SEC * dt);
        tel.hp = hull;
      }

      // ── Leave the ship, or climb back in. ──
      if (input.eject) {
        input.eject = false;
        if (jumpPhase === 'none') {
          if (pilot === 'ship') {
            pilot = 'eva';
            up.set(0, 1, 0).applyQuaternion(group.quaternion);
            evaG.position.copy(group.position).addScaledVector(up, 2.5 * H);
            evaG.quaternion.copy(group.quaternion);
            evaG.visible = true;
            vel.set(0, 0, 0);
            angVel.set(0, 0, 0);
            mode = 'cruise';
            Object.assign(eff, EVA);
            camBack = Math.max(MIN_CAM_BACK, EVA.camBack * (input.camZoom || 1));
            rig.snap();
          } else if (evaG.position.distanceTo(group.position) < BOARD_RANGE) {
            pilot = 'ship';
            evaG.visible = false;
            vel.set(0, 0, 0);
            angVel.set(0, 0, 0);
            camBack = Math.max(MIN_CAM_BACK, regimes[mode === 'jump' ? 'cruise' : mode].camBack * (input.camZoom || 1));
            rig.snap();
          }
        }
      }
      if (input.viewToggle) {
        input.viewToggle = false;
        view = nextFlightView(view);
        // The rig blends between the outside views and cuts where it must.
      }
      if (input.assistToggle) {
        input.assistToggle = false;
        assist = !assist;
      }
      const me = actor();
      tel.pilot = pilot;
      tel.view = view;
      tel.assist = assist;
      regime = pilot === 'eva' ? EVA : mode === 'jump' ? regime : regimes[mode];
      // Effective drive numbers chase the selected regime.
      const bk = 1 - Math.exp(-dt * REGIME_BLEND);
      eff.max += (regime.max - eff.max) * bk;
      eff.boost += (regime.boost - eff.boost) * bk;
      eff.accel += (regime.accel - eff.accel) * bk;
      eff.turn += (regime.turn - eff.turn) * bk;

      // The jump drive works anywhere: no mass lock.
      tel.driveReady = pilot === 'ship' && jumpPhase === 'none';

      const req = input.modeRequest;
      input.modeRequest = null;
      if (req && jumpPhase === 'none' && pilot === 'ship') {
        if (req === 'jump') {
          // Let go of the berth and of the docking computer: neither
          // means anything in the system the drive is about to reach.
          autodock = null;
          dockedTo = null;
          mode = 'jump';
          jumpPhase = 'charge';
          jumpT = 0;
          audio.charge(JUMP_CHARGE);
          foilsForced = null;
          jumpTarget.position.copy(world.jump.position);
          jumpTarget.lookAt.copy(world.jump.lookAt);
          jumpTarget.yaw = world.jump.yaw;
          jumpName = world.jump.name;
          jumpLy = world.jump.distanceLy;
          jumpOrigin = world.systemName;
        } else {
          mode = req;
          regime = regimes[req];
          foilsForced = null;
        }
      }
      if (input.foilsToggle) {
        input.foilsToggle = false;
        foilsForced = !(foilsForced ?? foilT > 0.5);
      }

      // ── Hyperdrive. ──
      let speed = vel.length();
      let rcsYaw = 0;
      let rcsPitch = 0;
      let rcsRoll = 0;
      let rcsBrake = 0;
      if (jumpPhase !== 'none') tel.boost = false;
      if (jumpPhase === 'charge') {
        jumpT += dt;
        jumpDir.copy(jumpTarget.position).sub(group.position).normalize();
        qA.copy(group.quaternion);
        group.lookAt(tmp.copy(group.position).add(jumpDir));
        qB.copy(group.quaternion);
        group.quaternion.copy(qA).slerp(qB, 1 - Math.exp(-dt * 4));
        vel.multiplyScalar(Math.exp(-dt * 3));
        // The charge only bleeds the way off: a ship charging straight at a
        // world still meets it. Then the drive drops out and the ordinary
        // flight below sweeps the path, so the contact is a crash as always.
        let blocked = false;
        const hrc = hullRadius();
        for (const b of world.bodies) {
          if (b.destroyed) continue;
          tmp.copy(b.position).sub(group.position);
          const t = THREE.MathUtils.clamp(tmp.dot(vel) * dt / Math.max(1e-18, vel.lengthSq() * dt * dt), 0, 1);
          tmp2.copy(group.position).addScaledVector(vel, dt * t);
          if (tmp2.distanceTo(b.position) < b.radius + hrc) { blocked = true; break; }
        }
        if (blocked) {
          jumpPhase = 'none';
          jumpT = 0;
          mode = 'cruise';
          regime = regimes.cruise;
          audio.stopCharge();
        } else group.position.addScaledVector(vel, dt);
        rig.kick(Math.min(0.35, jumpT / JUMP_CHARGE * 0.35));
        if (jumpPhase === 'charge' && jumpT >= JUMP_CHARGE) {
          jumpPhase = 'travel';
          jumpT = 0;
          jumpStart.copy(group.position);
          group.lookAt(tmp.copy(group.position).add(jumpDir));
          vel.set(0, 0, 0);
          tel.jumpFlash = 1;
          rig.kick(0.8);
          audio.whoosh();
          shockT = 0;
        }
      } else if (jumpPhase === 'travel') {
        jumpT += dt;
        const s = Math.min(1, jumpT / JUMP_TRAVEL);
        const e = s * s * (3 - 2 * s);
        group.position.lerpVectors(jumpStart, jumpTarget.position, e);
        // The ride shakes hardest through the middle of the run.
        rig.kick(0.12 + 0.3 * Math.sin(s * Math.PI));
        if (s >= 1) {
          jumpPhase = 'none';
          mode = 'cruise';
          regime = regimes.cruise;
          group.position.copy(jumpTarget.position);
          group.lookAt(jumpTarget.lookAt);
          group.rotateY(jumpTarget.yaw);
          // Drop out with a little way on, nose on the star, so arrival is
          // a coast into the system rather than a dead stop.
          fwd.set(0, 0, 1).applyQuaternion(group.quaternion);
          vel.copy(fwd).multiplyScalar(0.3 * regimes.cruise.max);
          angVel.set(0, 0, 0);
          rig.snap();
          arrivedHold = 3;
          shockT = 0;
          tel.systemName = jumpName;
          tel.jumpFlash = 1;
          setAlert('arrived', 3);
          audio.whoosh();
          audio.arrive();
        }
      } else {
        // ── Attitude. With assist the keys command rates and the airframe
        // damps itself; without it they command angular acceleration and
        // the rates persist until countered. The mouse commands an angle
        // either way, shaped in flight-input. ──
        const turn = eff.turn;
        const ek = 1 - Math.exp(-dt * INPUT_EASE);
        // A soft expo on analog travel (stick, pad, thumb): fine aim near
        // the centre, the full rate at the stop. Keys are ±1 and unchanged.
        eased.yaw += (steerCurve(THREE.MathUtils.clamp(input.yaw + input.lookYaw, -1, 1)) - eased.yaw) * ek;
        eased.pitch += (steerCurve(input.pitch) - eased.pitch) * ek;
        const yawIn = eased.yaw;
        angTarget.set(-eased.pitch * PITCH_RATE * turn, -yawIn * YAW_RATE * turn, input.roll * ROLL_RATE);
        if (assist || pilot === 'eva') {
          angVel.lerp(angTarget, 1 - Math.exp(-dt * 4.2));
        } else {
          angVel.addScaledVector(angTarget, FREE_ANG_ACCEL * dt);
          angVel.multiplyScalar(Math.exp(-dt * 0.12));
          const am = angVel.length();
          if (am > FREE_ANG_MAX) angVel.multiplyScalar(FREE_ANG_MAX / am);
        }
        pendYaw += shapeMouse(-input.mouseDX, turn, dt);
        pendPitch += shapeMouse(input.mouseDY, turn, dt);
        input.mouseDX = 0;
        input.mouseDY = 0;
        const mk = 1 - Math.exp(-dt * 9);
        let dYaw = pendYaw * mk;
        let dPitch = pendPitch * mk;
        pendYaw -= dYaw;
        pendPitch -= dPitch;
        // Align: a limited cruise assist that swings the nose onto the
        // target while held. The player still flies; this only points.
        if (input.align && navId && pilot === 'ship') {
          qA.copy(me.quaternion);
          me.lookAt(navPos);
          qB.copy(me.quaternion);
          me.quaternion.copy(qA).slerp(qB, 1 - Math.exp(-dt * 2.5));
          angVel.multiplyScalar(Math.exp(-dt * 6));
          dYaw = dPitch = 0;
          pendYaw = pendPitch = 0;
        }
        me.rotateY(angVel.y * dt + dYaw);
        me.rotateX(angVel.x * dt + dPitch);
        me.rotateZ(angVel.z * dt);
        // Wings level. With assist on, the moment the pilot stops rolling the
        // airframe rights itself against the ecliptic, so "up" stays up and a
        // turn never quietly becomes a barrel roll. The correction fades out
        // as the nose points at the poles, where level has no meaning.
        levelHold = input.roll !== 0 || input.align ? LEVEL_DELAY : Math.max(0, levelHold - dt);
        if (assist && pilot === 'ship' && levelHold <= 0) {
          right.set(1, 0, 0).applyQuaternion(me.quaternion);
          const upright = 1 - Math.abs(fwd.y);
          me.rotateZ(-THREE.MathUtils.clamp(right.y * 2, -1, 1) * LEVEL_RATE * upright * upright * dt);
        }
        rcsYaw = THREE.MathUtils.clamp(yawIn - dYaw * 25, -1, 1);
        rcsPitch = THREE.MathUtils.clamp(input.pitch - dPitch * 25, -1, 1);
        rcsRoll = input.roll;
        // A dodge: the side jets fire hard, and the airframe flicks into it.
        dodgeT += dt;
        const flick = dodgeT < DODGE_FLICK ? dodgeSide * 0.65 * Math.sin(Math.PI * dodgeT / DODGE_FLICK) : 0;
        if (dodgeT < 0.25) rcsYaw = -dodgeSide;
        // The airframe banks into the turn; the physics frame does not.
        // Forward is +Z with the port wing on +X, so a turn to starboard is a
        // negative yaw rate and dropping the starboard wing is a positive roll.
        const bankTarget = yawIn * 0.32 - dYaw * 5 - angVel.y * 0.1;
        bank += (THREE.MathUtils.clamp(bankTarget, -0.55, 0.55) - bank) * (1 - Math.exp(-dt * 3.4));
        parts().hull.rotation.z = pilot === 'ship' ? bank + flick : bank * 0.3;
        // Weight: the nose lags the pitch rate a touch, and squats up as
        // the drive bites — most at a standstill, gone at the ceiling.
        const pushing = input.thrust > 0 && !autodock ? input.thrust * (input.boost && boostCharge > BOOST_FLOOR ? 1.7 : 1) : 0;
        const room = eff.max > 0 ? THREE.MathUtils.clamp(1 - vel.length() / eff.max, 0.2, 1) : 1;
        const liftTarget = pilot === 'ship' ? -0.035 * pushing * room + (input.thrust < 0 ? 0.025 : 0) : 0;
        noseLift += (liftTarget - noseLift) * (1 - Math.exp(-dt * 3));
        parts().hull.rotation.x = -angVel.x * 0.05 + noseLift;

        // ── The docking computer: asked for with a station in reach, it
        // brings the ship to the berth on the side it was on, nose on the
        // station, at a walking pace, and hands over to the clamps. Asked
        // again, or thrown off by a crash, it lets go. ──
        if (input.dockRequest) {
          input.dockRequest = false;
          if (autodock) autodock = null;
          else if (pilot === 'ship' && !dockedTo) {
            let best: FlightBody | null = null; let bestD = Infinity;
            for (const b of world.bodies) {
              if (b.destroyed || b.kind !== 'station') continue;
              const d = me.position.distanceTo(b.position);
              if (d < dockReach(b) && d < bestD) { best = b; bestD = d; }
            }
            if (best) {
              autodock = best;
              berthDir.copy(me.position).sub(best.position).normalize();
              foilsForced = null;
            }
          }
        }
        if (autodock && (autodock.destroyed || pilot !== 'ship' || !world.bodies.includes(autodock))) autodock = null;
        if (autodock) {
          berth.copy(autodock.position).addScaledVector(berthDir, autodock.radius + HULL_RADIUS + DOCK_GAP);
          // Nose onto the station as it closes.
          qA.copy(me.quaternion);
          me.lookAt(tmp2.copy(autodock.position));
          qB.copy(me.quaternion);
          me.quaternion.copy(qA).slerp(qB, 1 - Math.exp(-dt * 2.5));
          angVel.set(0, 0, 0);
          if (berth.distanceTo(me.position) < 1.5 * H) dock(autodock, berthDir);
        }

        // ── Thrust, drag, gravity. ──
        const boost = !autodock && input.boost && input.thrust > 0 && boostCharge > BOOST_FLOOR;
        if (boost) {
          boostCharge = Math.max(0, boostCharge - BOOST_DRAIN * dt);
          sinceBoost = 0;
        }
        fwd.set(0, 0, 1).applyQuaternion(me.quaternion);
        const drag = assist || pilot === 'eva' ? DRAG_PER_FRAME : FREE_DRAG_PER_FRAME;
        const decay = -60 * Math.log(drag);
        const damping = Math.exp(-decay * dt);
        vel.multiplyScalar(damping);
        if (!autodock && !arrival) vel.addScaledVector(fwd, input.thrust * eff.accel * (boost ? 2 : 1) * (1 - damping) / decay);
        // ── Dodge: a sideways kick on the thrusters, paid for from the boost
        // reservoir. With assist on the drag takes it off again in a beat,
        // about half a hull-length aside; with assist off it carries on. ──
        dodgeCool = Math.max(0, dodgeCool - dt);
        if (input.dodge !== 0) {
          const side = Math.sign(input.dodge);
          input.dodge = 0;
          if (pilot === 'ship' && !autodock && !dockedTo && !arrival && dodgeCool <= 0 && boostCharge >= DODGE_COST) {
            // Starboard is -X: the port wing is on +X.
            right.set(-side, 0, 0).applyQuaternion(me.quaternion);
            vel.addScaledVector(right, Math.max(DODGE_DV, 0.05 * eff.max));
            boostCharge -= DODGE_COST;
            sinceBoost = 0;
            dodgeCool = DODGE_COOL;
            dodgeT = 0;
            dodgeSide = side;
            rig.kick(0.25);
            audio.thrusters();
          }
        }
        rcsBrake = input.thrust < 0 ? -input.thrust : 0;
        for (const b of world.bodies) {
          if (b.destroyed || b.kind === 'station') continue;
          tmp.copy(b.position).sub(me.position);
          const d = tmp.length();
          if (d < 1e-9) continue;
          const reach = b.radius * GRAVITY_REACH;
          if (d >= reach) continue;
          const g = (Math.min(MAX_SURFACE_G, b.surfaceG) / 9.81) * ONE_G;
          const ratio = b.radius / Math.max(d, b.radius);
          const edge = THREE.MathUtils.clamp((reach - d) / (b.radius * 3), 0, 1);
          vel.addScaledVector(tmp.divideScalar(d), g * ratio * ratio * edge * dt);
        }
        // Air bites: heat bleeds speed and scorches the hull.
        vel.multiplyScalar(Math.exp(-dt * 2.5 * heat));
        // The docking computer's approach, commanded over gravity and drag:
        // a walking pace that eases off as the berth comes up.
        if (autodock) {
          tmp.copy(berth).sub(me.position);
          const dist = tmp.length();
          const pace = Math.min(DOCK_ASSIST_SPEED, Math.max(dist * 1.6, Math.min(dist / Math.max(dt, 1e-3), 0.08 * U)));
          if (dist > 1e-9) vel.copy(tmp.divideScalar(dist).multiplyScalar(pace));
          // The pilot can always take the ship back: a push on the stick
          // ends the approach, and so does a station that has drawn out of reach.
          if (Math.abs(input.thrust) > 0.5 || dist > dockReach(autodock) * 1.5) autodock = null;
        }
        if (arrival) stepApproach(dt);
        let max = boost ? eff.boost : eff.max;
        speed = vel.length();
        if (speed > max && !arrival) {
          vel.multiplyScalar(max / speed);
          speed = max;
        }
        prevPos.copy(me.position);
        me.position.addScaledVector(vel, dt);
        tel.boost = boost;

        // ── Berthed: the station carries the ship, its crews put the hull
        // and the banks back together, and any thrust casts off. ──
        if (dockedTo) {
          if (dockedTo.destroyed || pilot !== 'ship') {
            dockedTo = null;
          } else if (dockHold <= 0 && input.thrust > 0) {
            undock();
          } else {
            dockHold -= dt;
            me.position.copy(dockedTo.position).add(dockOffset);
            prevPos.copy(me.position);
            vel.set(0, 0, 0);
            speed = 0;
            shield = Math.min(MAX_SHIELD, shield + DOCK_REPAIR * dt);
            hull = Math.min(MAX_HULL, hull + DOCK_REPAIR * dt);
            energy = 1;
            boostCharge = 1;
            tel.shield = shield;
            tel.hp = hull;
            if (alertHold <= 0) setAlert('docked', 1);
          }
        }

        // ── Solid bodies: swept sphere test, so a tenth of c cannot tunnel
        // through a planet between two frames. ──
        seg.copy(me.position).sub(prevPos);
        const segLen2 = seg.lengthSq();
        const hr = hullRadius();
        for (const b of world.bodies) {
          if (b.destroyed) continue;
          tmp.copy(b.position).sub(prevPos);
          const t = segLen2 > 0 ? THREE.MathUtils.clamp(tmp.dot(seg) / segLen2, 0, 1) : 0;
          tmp2.copy(prevPos).addScaledVector(seg, t).sub(b.position);
          const d = tmp2.length();
          const ground = d > 1e-9 ? surfaceRadius(b, tmp2.divideScalar(d)) : b.radius;
          tmp2.multiplyScalar(d);
          // The arrival is flown by the profile down to just over the ground,
          // closer than the hull's own sphere on a small world: it cannot crash.
          if (d < ground + hr && !arrival) {
            // The normal where the path first meets the body, not at the
            // path's closest point: head-on through the centre that point is
            // the centre itself, and a zero normal let the ship through.
            const R = ground + hr;
            tmp.copy(prevPos).sub(b.position);
            const c = tmp.lengthSq() - R * R;
            if (c > 0 && segLen2 > 0) {
              const bq = tmp.dot(seg);
              const th = (-bq - Math.sqrt(Math.max(0, bq * bq - segLen2 * c))) / segLen2;
              tmp2.copy(tmp).addScaledVector(seg, THREE.MathUtils.clamp(th, 0, 1));
            } else if (d < 1e-9) tmp2.copy(tmp);
            if (tmp2.lengthSq() < 1e-18) tmp2.copy(seg).negate();
            if (tmp2.lengthSq() < 1e-18) tmp2.set(0, 1, 0);
            tmp2.normalize();
            tmp.copy(b.position).addScaledVector(tmp2, ground);
            if (b.kind === 'station' && speed <= DOCK_SPEED && pilot === 'ship') {
              dock(b, tmp2);
              break;
            }
            if (b.kind === 'station' && speed < DOCK_WRECK_SPEED) {
              // A bump: pushed back off the hull with most of the way taken off.
              autodock = null;
              me.position.copy(b.position).addScaledVector(tmp2, b.radius + hr + 0.2 * H);
              vel.multiplyScalar(-0.25);
              damage(6, false);
              rig.kick(0.4);
              break;
            }
            if (b.kind === 'station') destroyStation(b, prevPos);
            autodock = null;
            // The wreck stays where it struck, outside the body, however far the frame carried it.
            me.position.copy(b.position).addScaledVector(tmp2, ground + hr);
            doCrash(tmp, tmp2, b);
            break;
          }
        }
        if (crashT >= 0) {
          tel.respawnIn = RESPAWN_DELAY;
          holdTelemetry(camera, dt);
          return;
        }

        // The leftover carries, so the rate is the same at 20 fps as at 60;
        // an idle gun does not bank a burst.
        const pulse = armory.weapon === 'pulse';
        const canFight = session.armed && pilot === 'ship' && cannonTips.length > 0;
        fireAcc -= dt;
        fireAcc = Math.max(fireAcc, input.fire && pulse ? -FIRE_INTERVAL : 0);
        sinceShot += dt;
        if (sinceShot > SPREAD_SETTLE) spread = 0;
        if (pulse && input.fire && canFight && fireAcc <= 0 && energy >= ENERGY_PER_SHOT) {
          fireAcc += FIRE_INTERVAL;
          energy -= ENERGY_PER_SHOT;
          sinceShot = 0;
          fire(enemies);
        }
        // The missiles and the plasma: from the nose, along the line the
        // cannon's aim help would pick.
        const f = armoryFrame;
        f.dt = dt;
        f.trigger = input.fire;
        f.ready = canFight && jumpPhase === 'none' && !dockedTo;
        f.fwd.copy(fwd);
        f.origin.copy(group.position).addScaledVector(fwd, 3 * H);
        f.vel.copy(vel);
        f.energy = energy;
        f.aliens = aliens;
        f.bodies = world.bodies;
        f.aim.copy(group.position).addScaledVector(fwd, BORESIGHT);
        {
          let bestDot = Math.cos(AIM_ASSIST_CONE);
          for (const e of enemies) {
            if (e.hostile === false) continue;
            tmp2.copy(e.group.position).sub(group.position);
            const d = tmp2.length();
            if (d < 1e-9 || d > BORESIGHT * 3) continue;
            const dot = tmp2.divideScalar(d).dot(fwd);
            if (dot > bestDot) { bestDot = dot; f.aim.copy(e.group.position); }
          }
        }
        f.aim.sub(f.origin).normalize();
        energy = Math.max(0, energy - armory.update(f));
        odometerKm += vel.length() * dt * KM_PER_SCENE_UNIT;
      }

      speed = vel.length();

      // ── Nearest body: altitude readout, proximity warning, re-entry. ──
      let near: FlightBody | null = null;
      let nearD = Infinity;
      let nearScore = Infinity;
      let sunBody: FlightBody | null = null;
      let sunD = Infinity;
      let solD = NaN;
      let solPos: THREE.Vector3 | null = null;
      zoneOrbits.mars = zoneOrbits.jupiter = zoneOrbits.neptune = NaN;
      for (const b of world.bodies) {
        if (b.id === 'sun') solPos = b.position;
      }
      for (const b of world.bodies) {
        if (solPos) {
          if (b.id === 'mars') zoneOrbits.mars = b.position.distanceTo(solPos);
          else if (b.id === 'jupiter') zoneOrbits.jupiter = b.position.distanceTo(solPos);
          else if (b.id === 'neptune') zoneOrbits.neptune = b.position.distanceTo(solPos);
        }
        if (b.destroyed || b.kind === 'station') continue;
        const d = me.position.distanceTo(b.position);
        // Altitude in the body's own radii, so a small moon only takes the
        // readout when the ship is genuinely close to it.
        const score = (d - b.radius) / b.radius;
        if (score < nearScore) {
          nearScore = score;
          nearD = d - b.radius;
          near = b;
        }
        if (b.kind === 'star' && d < sunD) {
          sunD = d;
          sunBody = b;
        }
      }
      let heatTarget = 0;
      let atmo = 0;
      let alert: FlightAlert = '';
      let region = '';
      if (near && nearD < near.radius * NEAR_REACH && jumpPhase !== 'travel') {
        tel.nearId = near.id;
        tel.nearAltKm = Math.max(0, (nearD / near.radius) * near.radiusKm);
        region = near.id;
        if (jumpPhase === 'none') {
          const atmoTop = near.radius * (near.atmosphere - 1);
          if (atmoTop > 0 && nearD < atmoTop) {
            atmo = 1 - nearD / atmoTop;
            heatTarget = atmo * THREE.MathUtils.clamp(speed / (0.5 * U), 0, 1.4);
            heatTarget = Math.min(1, heatTarget);
            alert = near.kind === 'star' ? 'solar' : near.kind === 'blackhole' ? 'horizon' : 'entry';
          } else if (nearD < near.radius * 1.5) {
            tmp.copy(near.position).sub(me.position).normalize();
            if (vel.dot(tmp) > 0.3 * U) alert = 'proximity';
          } else if (near.kind === 'star' && nearD < near.radius * 2.5) {
            alert = 'solar';
          }
        }
      } else {
        tel.nearId = '';
        tel.nearAltKm = 0;
      }
      // ── The landing zone: in slowly over a world with ground, and the ship
      // goes down on its own (auto-land.ts) — the dive, then the cut to the
      // base. Too fast, and the deck says to slow down. ──
      {
        const altR = near ? nearD / near.radius : Infinity;
        stepLandArm(landArm, dt);
        const cue: LandCue = near ? landCue({
          site: near.id,
          altRadii: altR,
          speed,
          limit: landSpeedLimit(near.id, regimes.cruise.boost),
          closing: vel.dot(tmp.copy(near.position).sub(me.position)) > 0,
          armed: isArmed(landArm),
          // An arrival flying, or one that has ended and is waiting on the deck to hand over.
          blocked: !!arrival || tel.approachPhase === 'done' || pilot !== 'ship' || jumpPhase !== 'none' || crashT >= 0 || !!dockedTo || !!autodock || tel.swallow !== '',
        }) : '';
        tel.landCue = cue;
        if (cue === 'land' && near) {
          disarm(landArm);
          armApproach(world, near.id, 'dive');
        }
      }
      // The organ: nothing until a black hole is the nearest thing, then a
      // swell that grows with every radius closed and holds at the horizon.
      audio.drone(near && near.kind === 'blackhole' && jumpPhase === 'none'
        ? THREE.MathUtils.clamp(1 - nearD / (near.radius * 5), 0, 1) : 0);
      if (region !== lastRegion) {
        lastRegion = region;
        regionHold = region ? 3.5 : 0;
      }
      regionHold -= dt;
      tel.region = regionHold > 0 ? region : '';
      if (solPos) solD = me.position.distanceTo(solPos);
      tel.zone = alienZone(world.systemName, tel.nearId, solD, zoneOrbits);
      // The arrival's entry is scripted: the profile says how hot the hull
      // is, whatever the air under it happens to compute. Orbit insertion
      // stays out of the air altogether (the entry is flown in the surface
      // scene), so nothing the orrery's thick atmosphere shell computes counts.
      if (arrival && (arrivalProfile === 'orbit' || arrivalProfile === 'dive')) { heatTarget = arrivalHeat; atmo = 0; if (alert === 'entry' || alert === 'proximity') alert = ''; }
      else if (arrival) heatTarget = Math.max(heatTarget, arrivalHeat);
      heat += (heatTarget - heat) * (1 - Math.exp(-dt * (arrival ? 7 : 4)));
      if (heat > 0.05 && !arrival) {
        damage(18 * heat * dt, true);
        if (crashT >= 0) {
          tel.respawnIn = RESPAWN_DELAY;
          holdTelemetry(camera, dt);
          return;
        }
      }
      const live = parts();
      live.plasmaMat.opacity = Math.min(1, heat * 1.4);
      const plasmaBase = pilot === 'ship' ? H : E;
      live.plasma.scale.set((4 + 7 * heat) * plasmaBase, (3 + 2.5 * heat) * plasmaBase, 1);
      live.skinMat.emissive.setRGB(1.0, 0.35, 0.08).multiplyScalar(heat * 0.9);
      // The shock layer: ribbons of plasma off the nose, longer and brighter
      // as the heat comes up, flickering the way a real one does.
      if (live.streakMat) {
        const lit = heat > 0.02;
        live.streakMat.opacity = Math.min(1, heat * 0.95);
        for (let i = 0; i < live.streaks.length; i++) {
          const s = live.streaks[i];
          s.visible = lit;
          if (!lit) continue;
          const flick = 1 + 0.18 * Math.sin(timeSec * (31 + i * 3.7) + i);
          s.scale.set(0.6 + heat * 0.9, (0.15 + heat * 0.85) * flick, 0.6 + heat * 0.9);
        }
      }
      if (jumpPhase === 'charge') alert = 'charging';
      else if (jumpPhase === 'travel') alert = 'jump';
      else if (alertHold > 0) alert = heldAlert;

      // ── Wings: spread for a fight (firing, or contacts on the radar),
      // swept flat for speed. F overrides until the next regime change. ──
      const foilsAuto = jumpPhase === 'none' && !isDrive(mode) && ((input.fire && session.armed) || aliens.contactState === 'hostile');
      const foilsOpen = pilot === 'ship' && jumpPhase === 'none' && (foilsForced ?? foilsAuto);
      foilT += ((foilsOpen ? 1 : 0) - foilT) * (1 - Math.exp(-dt * 3.2));
      for (const w of shipParts.wings) {
        const a = THREE.MathUtils.lerp(w.closed, w.open, foilT);
        if (w.axis === 'z') w.pivot.rotation.z = a;
        else w.pivot.rotation.y = a;
      }

      // ── Engine visuals: the core answers the throttle with a ramp, the
      // plume stretches with thrust and boost, the bells soak heat under
      // sustained burn, RCS jets flash with the controls, and the hull
      // shivers under full power. ──
      // On the way down the profile has the throttle: the retro burn over an
      // airless world, the engines coming up for the last of a glide in air.
      const burn = arrival ? arrivalBurn : 0;
      const thrusting = jumpPhase === 'none' && (input.thrust > 0 || burn > 0.05);
      const chargeK = jumpPhase === 'charge' ? jumpT / JUMP_CHARGE : jumpPhase === 'travel' ? 1 : 0;
      const throttle = jumpPhase === 'none' ? Math.max(0, input.thrust, burn) : 1;
      heatSoak += ((thrusting ? (tel.boost ? 1 : 0.55) : 0) - heatSoak) * (1 - Math.exp(-dt * (thrusting ? 0.5 : 0.9)));
      // Boost lighting: a kick in the frame, a beat of pull-back and lens,
      // and a flare off the nozzles that settles into the boost's own glow.
      if (tel.boost && !wasBoost) {
        rig.kick(0.22);
        rig.surge(0.45);
        boostFlash = 1;
      }
      wasBoost = tel.boost;
      // A step up the drive throws the rig back and opens the lens for a
      // beat; a step down draws it in. The jump has its own choreography.
      if (mode !== lastMode) {
        const rank = (m: SpeedMode) => (m === 'cruise' ? 0 : m === 'fast' ? 1 : m === 'ultra' ? 2 : -1);
        const a = rank(lastMode);
        const b = rank(mode);
        if (a >= 0 && b >= 0 && pilot === 'ship') {
          rig.surge(b > a ? 0.9 : -0.45);
          if (b > a) rig.kick(0.18);
        }
        lastMode = mode;
      }
      boostFlash *= Math.exp(-dt * 5);
      const gk = (target: number, cur: number, up: number, down: number) =>
        cur + (target - cur) * (1 - Math.exp(-dt * (target > cur ? up : down)));
      thrustGlow = gk(thrusting ? 1 : 0, thrustGlow, 16, 6);
      boostGlow = gk(tel.boost ? 1 : 0, boostGlow, 14, 4);
      driveGlow = gk(mode === 'fast' ? 0.5 : mode === 'ultra' ? 1.1 : 0, driveGlow, 2.5, 2.5);
      const pulse = 0.8 + 0.08 * Math.sin(timeSec * 7)
        + thrustGlow * 0.55 + boostGlow * 1.0 + boostFlash * 0.9 + burn * 0.9
        + driveGlow + chargeK * 1.6;
      live.engineMat.emissiveIntensity = 1.5 * pulse;
      live.bellMat.emissive.setRGB(0.9, 0.22, 0.05).multiplyScalar(heatSoak * 0.6);
      const glowBase = pilot === 'ship' ? H : 0.45 * E;
      for (let i = 0; i < live.glowMats.length; i++) {
        live.glowMats[i].opacity = Math.min(1, 0.5 * pulse);
        const gs = (1.0 + 0.4 * (pulse - 0.8)) * glowBase;
        live.glowSprites[i].scale.set(gs, gs, 1);
      }
      PLUME_TIME.value = timeSec;
      if (live.plumeMat) {
        live.plumeMat.opacity = Math.min(0.85, 0.14 + 0.34 * (pulse - 0.8));
        const stretch = 0.35 + 0.85 * Math.min(1.6, pulse - 0.75);
        const flicker = 1 + 0.06 * Math.sin(timeSec * 43) * (thrusting ? 1 : 0.3);
        for (const pl of live.plumes) pl.scale.set(1, Math.max(0.12, stretch * flicker), 1);
        // The core runs longer than the haze and only really shows under
        // power: idling it is a short bright tongue at the nozzle.
        if (live.plumeCoreMat) {
          live.plumeCoreMat.opacity = Math.min(1, 0.22 + 0.5 * (pulse - 0.8));
          const coreFlicker = 1 + 0.09 * Math.sin(timeSec * 61 + 1) * (thrusting ? 1 : 0.3);
          const coreStretch = 0.22 + 0.95 * Math.min(1.6, pulse - 0.75);
          for (const pc of live.plumeCores) pc.scale.set(0.85 + 0.3 * Math.min(1, pulse - 0.8), Math.max(0.1, coreStretch * coreFlicker), 0.85 + 0.3 * Math.min(1, pulse - 0.8));
        }
      }
      // A retro burn is flown on the braking nozzles as well as the mains.
      if (burn > 0.05) rcsBrake = Math.max(rcsBrake, burn);
      for (const j of shipParts.rcs) {
        const k = Math.max(0, j.yaw * rcsYaw + j.pitch * rcsPitch + j.roll * rcsRoll + j.brake * rcsBrake);
        const target = Math.min(1, k) * (pilot === 'ship' && jumpPhase === 'none' ? 0.9 : 0);
        j.mat.opacity += (target - j.mat.opacity) * (1 - Math.exp(-dt * (target > j.mat.opacity ? 30 : 12)));
        // An invisible puff is still a transparent draw unless it is hidden.
        j.sprite.visible = j.mat.opacity > 0.01;
      }
      vibe = tel.boost ? 1 : thrusting ? 0.35 : 0;
      const shiver = vibe * 0.05 * H;
      shipParts.hull.position.set(
        Math.sin(timeSec * 71) * shiver,
        Math.sin(timeSec * 53 + 1) * shiver,
        0,
      );
      if (shipParts.spinner) shipParts.spinner.rotation.z += dt * 0.5;
      const beat = timeSec % 1.4;
      const flashing = beat < 0.07 || (beat > 0.18 && beat < 0.25);
      shipParts.strobeMat.color.setScalar(flashing ? 2.4 : 0.05);
      evaParts.strobeMat.color.setScalar(flashing ? 2.4 : 0.05);
      const beacon = 1.45 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 2.4));
      for (const m of shipParts.navMats) m.color.setHex(m.userData.base as number).multiplyScalar(beacon);
      group.visible = crashT < 0 && !(view === 'cockpit' && pilot === 'ship');
      shipFx.update(dt, {
        emitters: shipParts.glowSprites,
        hull: shipParts.hull,
        camera,
        throttle: thrusting ? throttle : 0,
        boost: tel.boost,
        color: driveColor,
        hullFrac: hull / MAX_HULL,
        visible: crashT < 0 && pilot === 'ship' && jumpPhase === 'none',
      });
      const speedFrac = eff.max > 0 ? speed / eff.max : 0;

      // ── Radio. ──
      commsCool -= dt;
      let hailing: FlightBody | null = null;
      for (const b of world.bodies) {
        if (b.hails && !b.destroyed && me.position.distanceTo(b.position) < b.radius * HAIL_RADII) {
          hailing = b;
          break;
        }
      }
      // A friendly world does more than talk: it tops the ship up while it
      // stays inside the hail.
      const supplying = !!hailing && pilot === 'ship' && crashT < 0 && !dockedTo && jumpPhase === 'none';
      if (supplying) {
        shield = Math.min(MAX_SHIELD, shield + SUPPLY_RATE * dt);
        hull = Math.min(MAX_HULL, hull + SUPPLY_RATE * dt);
        energy = Math.min(1, energy + 0.4 * dt);
        boostCharge = Math.min(1, boostCharge + 0.25 * dt);
        tel.shield = shield;
        tel.hp = hull;
      }
      tel.supply = supplying;
      if (commsLine < 0) {
        if (hailing && commsCool <= 0 && pilot === 'ship' && crashT < 0) {
          commsLine = 0;
          commsT = 0;
          commsFrom = hailing.id;
        }
      } else {
        commsT += dt;
        const gone = !hailing || hailing.id !== commsFrom;
        if (commsLine === 0 && commsT > 0.7) {
          commsLine = 1;
          commsT = 0;
        } else if (commsLine >= 1 && commsLine <= COMMS_LINES && commsT > COMMS_LINE_SEC + COMMS_GAP_SEC) {
          commsLine += 1;
          commsT = 0;
        } else if (commsLine > COMMS_LINES && commsT > 1.2) {
          commsLine = -1;
          commsCool = COMMS_COOLDOWN;
        }
        if (gone && commsLine >= 0) {
          commsLine = -1;
          commsCool = 20;
        }
      }
      tel.commsFrom = commsLine >= 0 ? commsFrom : '';
      tel.commsLine = commsLine >= 1 && commsLine <= COMMS_LINES ? commsLine : 0;
      tel.commsProgress = tel.commsLine ? Math.min(1, commsT / COMMS_LINE_SEC) : 0;

      // ── Bolts. ──
      for (const b of bolts) {
        if (b.life < 0) continue;
        b.life += dt;
        if (b.life > BOLT_LIFE) {
          b.life = -1;
          b.mesh.visible = false;
          continue;
        }
        prevPos.copy(b.mesh.position);
        b.mesh.position.addScaledVector(b.velocity, dt);
        seg.copy(b.mesh.position).sub(prevPos);
        const boltLen2 = seg.lengthSq();
        let spent = false;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const r = e.radius + 0.3 * U;
          tmp.copy(e.group.position).sub(prevPos);
          const along = boltLen2 > 0 ? THREE.MathUtils.clamp(tmp.dot(seg) / boltLen2, 0, 1) : 0;
          tmp2.copy(prevPos).addScaledVector(seg, along);
          if (tmp2.distanceToSquared(e.group.position) < r * r) {
            aliens.spawnSparks(b.mesh.position, 0.034);
            landed(e, aliens.damage(e, PLAYER_BOLT_DAMAGE), tmp2);
            spent = true;
            break;
          }
        }
        if (!spent) {
          seg.copy(b.mesh.position).sub(prevPos);
          const segLen2 = seg.lengthSq();
          for (const body of world.bodies) {
            if (body.destroyed) continue;
            const r = body.radius + (body.kind === 'station' ? 3 * H : 0);
            tmp.copy(body.position).sub(prevPos);
            const t = segLen2 > 0 ? THREE.MathUtils.clamp(tmp.dot(seg) / segLen2, 0, 1) : 0;
            tmp2.copy(prevPos).addScaledVector(seg, t);
            if (tmp2.distanceToSquared(body.position) < r * r) {
              aliens.spawnSparks(b.mesh.position, 0.02);
              weaponFx.impact(tmp2, IMPACT, 3 * H);
              if (body.kind === 'station') {
                body.hp = (body.hp ?? STATION_HP) - 1;
                if (body.hp <= 0) destroyStation(body, b.mesh.position);
              } else if (body.id === orderId) {
                orderHits -= 1;
                if (orderHits <= 0) destroyWorld(body, b.mesh.position);
              }
              spent = true;
              break;
            }
          }
        }
        if (spent) {
          b.life = -1;
          b.mesh.visible = false;
        }
      }

      // ── Alien contact state: a scan is a curiosity, a wave is a warning. ──
      const contactState = aliens.contactState ?? 'none';
      const contactPos = aliens.contactPos ?? null;
      if (contactState === 'hostile' && enemies.length > 0 && lastEnemies === 0) {
        setAlert('hostile', 2.5);
      }
      lastEnemies = enemies.length;
      // The scanning alert is for the scout; other visitors have their own callout.
      if (contactState === 'scan' && lastContact !== 'scan' && (aliens.encounter ?? 'scout') === 'scout') {
        setAlert('contact', 3);
      }
      lastContact = contactState;
      tel.contact = contactState;
      const seq = aliens.calloutSeq ?? 0;
      if (seq !== lastCalloutSeq) {
        lastCalloutSeq = seq;
        calloutKey = aliens.callout ?? '';
        calloutHold = CALLOUT_HOLD;
      }
      calloutHold -= dt;
      tel.encounter = calloutHold > 0 ? calloutKey : '';

      // ── Navigation target. ──
      candidates.length = 0;
      for (const b of world.bodies) {
        if (b.destroyed) continue;
        let c = bodyCandidates.get(b.id);
        if (!c) {
          c = { id: b.id, kind: b.kind, position: b.position };
          bodyCandidates.set(b.id, c);
        }
        c.position = b.position;
        candidates.push(c);
      }
      for (const p of world.pois) candidates.push(p);
      if (contactPos) {
        contactCandidate.position.copy(contactPos);
        candidates.push(contactCandidate);
      }
      jumpCandidate.position.copy(world.jump.position);
      candidates.push(jumpCandidate);
      tel.navList = candidates;
      if (input.targetClear) {
        input.targetClear = false;
        navId = '';
      }
      if (input.targetRequest) {
        navId = input.targetRequest;
        input.targetRequest = null;
      }
      if (input.targetKind) {
        const kinds = input.targetKind.split(',');
        input.targetKind = null;
        const pool = candidates.filter((c) => kinds.includes(c.kind));
        if (pool.length) navId = stepTarget(pool, navId, me.position, 1);
      }
      if (input.targetStep) {
        navId = stepTarget(candidates, navId, me.position, input.targetStep);
        input.targetStep = 0;
      }
      const navC = navId ? candidates.find((c) => c.id === navId) : undefined;
      if (navC) {
        navPos.copy(navC.position);
        tel.navId = navC.id;
        tel.navKind = navC.kind;
        tel.navKm = navPos.distanceTo(me.position) * KM_PER_SCENE_UNIT;
      } else {
        navId = '';
        tel.navId = '';
        tel.navKind = '';
        tel.navKm = 0;
        tel.nav.on = 0;
      }

      // ── Follow camera; the regime sets how far back it rides. ──
      fwd.set(0, 0, 1).applyQuaternion(me.quaternion);
      const camZoom = THREE.MathUtils.clamp(input.camZoom || 1, CAM_ZOOM_MIN, CAM_ZOOM_MAX);
      const jumpK = jumpPhase === 'none' ? 0 : Math.min(1, jumpT / (jumpPhase === 'charge' ? JUMP_CHARGE : JUMP_TRAVEL));
      const jumpBack = jumpPhase === 'charge'
        // Charging: the camera creeps in on the hull.
        ? THREE.MathUtils.lerp(regime.camBack, JUMP_CAM_BACK * 0.5, jumpK)
        // Running: thrown back, then easing in as the destination comes up.
        : JUMP_CAM_BACK * (1 - 0.2 * jumpK);
      const camBackTarget = Math.max(
        MIN_CAM_BACK,
        (jumpPhase !== 'none' ? jumpBack : regime.camBack) * camZoom,
      );
      camBack += (camBackTarget - camBack) * (1 - Math.exp(-dt * 2.5));
      const fovTarget = jumpPhase === 'charge'
        // The frame closes in with the charge, and blows open at entry.
        ? THREE.MathUtils.lerp(regime.fov, 38, jumpK)
        : jumpPhase === 'travel' ? JUMP_FOV + 14 * Math.sin(jumpK * Math.PI)
        : view === 'cockpit' && pilot === 'ship' ? COCKPIT_FOV : regime.fov;
      updateCamera(dt, camera, fovTarget, world.bodies);
      if (navC) projectTarget(navPos, camera, tel.nav);
      // The velocity vector: a point down the line of flight, on the glass.
      if (speed > 0.05 * U && jumpPhase === 'none') {
        tmp.copy(vel).divideScalar(speed);
        tmp2.copy(me.position).addScaledVector(tmp, 6 * U);
        projectTarget(tmp2, camera, tel.vv);
      } else {
        tel.vv.on = 0;
      }
      tel.bank = bank;
      tel.pitchRate = angVel.x;

      // The Sun in the lens: how much of the view it fills, and whether the
      // nose is on it. The canvas pulls the exposure down against it.
      let glare = 0;
      if (sunBody) {
        tmp.copy(sunBody.position).sub(camera.position);
        // The camera, not the ship: inside the star's centre the glare is simply full.
        const d = tmp.length();
        if (d > 1e-9) {
          camera.getWorldDirection(tmp2);
          const facing = THREE.MathUtils.smoothstep(tmp.divideScalar(d).dot(tmp2), 0.55, 0.96);
          const apparent = THREE.MathUtils.clamp(sunBody.radius / d / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), 0, 1);
          glare = THREE.MathUtils.clamp(facing * (0.25 + apparent * 2.2) + apparent * 0.6, 0, 1);
        } else glare = 1;
      }
      tel.sunGlare += (glare - tel.sunGlare) * (1 - Math.exp(-dt * 3));
      if (!Number.isFinite(tel.sunGlare)) tel.sunGlare = 0;

      if (jumpPhase === 'travel') {
        jumpGlow.visible = true;
        jumpGlow.position.copy(group.position).addScaledVector(jumpDir, 30 * U);
        const s = Math.min(1, jumpT / JUMP_TRAVEL);
        jumpGlow.scale.setScalar((6 + 26 * s) * U);
        jumpGlowMat.opacity = 0.9;
      } else {
        jumpGlow.visible = false;
      }
      updateDust(dt, speed);
      updateTunnel(dt, timeSec);

      // ── Standing order: one world in this system to take apart. ──
      orderDoneHold -= dt;
      if (orderId) {
        const target = world.bodies.find((b) => b.id === orderId);
        if (!target || target.destroyed || me.position.distanceTo(target.position) > SYSTEM_REACH) orderId = '';
      }
      if (!orderId && session.combat && orderDoneHold <= 0 && jumpPhase === 'none' && crashT < 0) pickOrder(world, me.position);
      tel.orderId = orderId;
      tel.orderIntegrity = orderId ? Math.max(0, orderHits / ORDER_HITS) : 0;
      tel.orderDone = orderDoneHold > 0;

      // ── Expedition log. ──
      missionCtx.nearId = tel.nearId;
      missionCtx.altRadii = near ? nearD / near.radius : 99;
      missionCtx.sunDist = me.position.length();
      missionCtx.speedFrac = speedFrac;
      missionCtx.mode = mode;
      missionCtx.systemName = tel.systemName;
      missionCtx.kills = tel.kills;
      missionCtx.scanned = !!aliens.scanned;
      missionCtx.targetId = navId;
      let probeDist = Infinity;
      for (const p of world.pois) {
        const d = p.position.distanceTo(me.position);
        if (d < probeDist) probeDist = d;
      }
      missionCtx.probeDist = probeDist;
      if (crashT < 0) {
        const unlocked = missions.tick(missionCtx, dt);
        if (unlocked) {
          tel.discovery = unlocked;
          tel.discoveryCount = missions.count();
          discoveryHold = DISCOVERY_HOLD;
          audio.discovery();
        }
      }
      discoveryHold -= dt;
      if (discoveryHold <= 0) tel.discovery = '';

      // ── Telemetry for the HUD (no allocations). ──
      const kmS = jumpPhase === 'travel' ? LIGHT_KM_S : (speed * KM_PER_SCENE_UNIT);
      tel.speed = speed / U;
      tel.speedKmS = kmS;
      tel.speedC = kmS / LIGHT_KM_S;
      tel.speedFrac = jumpPhase === 'travel' ? 1 : Math.min(1.2, speedFrac);
      tel.throttle = input.thrust;
      tel.maxKmS = (jumpPhase !== 'none' ? LIGHT_KM_S / KM_PER_SCENE_UNIT : eff.boost) * KM_PER_SCENE_UNIT;
      tel.mode = mode;
      tel.foilsOpen = foilT > 0.5;
      tel.heat = heat;
      tel.atmo = atmo;
      tel.odometerKm = odometerKm;
      tel.energy = energy;
      tel.boostCharge = boostCharge;
      tel.missiles = armory.missiles;
      tel.missileRegen = armory.missileRegen;
      tel.charge = armory.charge;
      tel.lock = armory.lock;
      const lockOn = armory.lockTarget;
      if (lockOn && tel.lock) projectTarget(lockOn.group.position, camera, tel.lockScreen);
      else tel.lockScreen.on = 0;
      if (session.armed && pilot === 'ship' && jumpPhase === 'none') {
        projectTarget(tmp.copy(group.position).addScaledVector(fwd, BORESIGHT), camera, tel.aim);
      } else tel.aim.on = 0;
      // The hit's direction on the glass, from the camera's own axes.
      if (hurtLive && tel.hurtT > 0) {
        camRight.setFromMatrixColumn(camera.matrixWorld, 0);
        camUp.setFromMatrixColumn(camera.matrixWorld, 1);
        tel.hurtAngle = Math.atan2(hurtFrom.dot(camRight), hurtFrom.dot(camUp));
      }
      tel.alert = alert;
      tel.jumpPhase = jumpPhase;
      tel.jumpT = jumpPhase === 'charge' ? jumpT / JUMP_CHARGE : jumpPhase === 'travel' ? Math.min(1, jumpT / JUMP_TRAVEL) : 0;
      tel.shake = rig.shake();
      if (pilot === 'ship' && jumpPhase === 'none' && !arrival) nearMisses(enemies);
      tel.respawnIn = 0;
      tel.canBoard = pilot === 'eva' && evaG.position.distanceTo(group.position) < BOARD_RANGE;
      tel.docked = !!dockedTo;
      tel.dockedTo = dockedTo ? dockedTo.id : '';
      tel.docking = !!autodock;
      let stationNear = false;
      if (pilot === 'ship' && !dockedTo && jumpPhase === 'none' && crashT < 0) {
        for (const b of world.bodies) {
          if (!b.destroyed && b.kind === 'station' && me.position.distanceTo(b.position) < dockReach(b)) { stationNear = true; break; }
        }
      }
      tel.canDock = stationNear;
      invQ.copy(me.quaternion).invert();
      let n = 0;
      const blip = (p: THREE.Vector3) => {
        tmp.copy(p).sub(me.position).applyQuaternion(invQ);
        let x = -tmp.x / RADAR_RANGE;
        let y = tmp.z / RADAR_RANGE;
        const len = Math.hypot(x, y);
        if (len > 1) {
          x /= len;
          y /= len;
        }
        tel.radar[n * 2] = x;
        tel.radar[n * 2 + 1] = y;
        n += 1;
      };
      for (let i = 0; i < enemies.length && n < RADAR_MAX; i++) blip(enemies[i].group.position);
      if (enemies.length === 0 && contactPos && n < RADAR_MAX) blip(contactPos);
      tel.radarCount = n;
      if (navC) {
        tmp.copy(navPos).sub(me.position).applyQuaternion(invQ);
        const len = Math.hypot(tmp.x, tmp.z) || 1;
        tel.navRadarX = -tmp.x / len;
        tel.navRadarY = tmp.z / len;
      }
    },
    dispose() {
      shipParts.release?.();
      audio.dispose();
      crash.dispose();
      blast.dispose();
      shipFx.dispose();
      boltGeom.dispose();
      boltMat.dispose();
      weaponFx.dispose();
      dustGeom.dispose();
      dustMat.dispose();
      tunnelGeom.dispose();
      tunnelMat.dispose();
      jumpGlowMat.dispose();
      warpGeom.dispose();
      warpMat.dispose();
      ringGeom.dispose();
      ringMat.dispose();
      const geoms = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      for (const root of [group, evaG]) {
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) geoms.add(o.geometry);
          else if (o instanceof THREE.Sprite) mats.add(o.material as THREE.SpriteMaterial);
        });
      }
      for (const g of geoms) g.dispose();
      for (const m of shipParts.owned) mats.add(m);
      for (const m of evaParts.owned) mats.add(m);
      for (const m of mats) m.dispose();
    },
  };
  return handle;
}
