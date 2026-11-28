// Landing by flying in: no key to press.
//
// Every world with ground to stand on has a landing zone a little way over
// its surface. Come into it slowly and the ship lands by itself — a short
// dive at the world and a cut to the crew standing at the base. Come into
// it fast and the deck says to slow down; hit the ground fast and it is a
// wreck, as it always was.
//
// "Slowly" is the cruise gear: anything the cruise drive can do, boost
// included, lands. The fast and ultra gears are for crossing the system;
// slowed down to cruise pace in them, the ship lands too. The giants are big
// and pull hard, so a little more is allowed over them.
//
// The rules are here, pure; player-ship.ts reads the zone off the flight
// each frame and flies the dive (flight-approach.ts `dive`).

import { isLandable } from '@/lib/solar-system/flight-approach';

/** The landing zone: this far over the ground, as a fraction of the world's
 *  radius (1.4 radii from its centre). Well inside where the Land card comes
 *  up (world-profiles LANDING_SITES), and above every drawn atmosphere. */
export const LAND_ZONE_RADII = 0.4;
/** After a take-off (or any new start: the game's, a respawn) the zone does
 *  not land the ship for this many seconds. The climb back from a surface
 *  also puts the ship well outside the zone (2.4 radii out, moving away), so
 *  leaving the surface never lands it again at once; flying back in slowly
 *  afterwards does, as it should. */
export const LAND_COOLDOWN_S = 2;
/** Closer than this over the ground (radii) a slow ship lands even inside
 *  the cooldown: coming in slowly is never a wreck. */
export const LAND_LAST_RADII = 0.12;
/** How fast the ship may come in and still land, as a multiple of the cruise
 *  drive's top speed on boost. */
export const LAND_SPEED_MULT: Record<string, number> = {
  moon: 1.1, mercury: 1.1,
  mars: 1.25, earth: 1.25, venus: 1.25, proximaB: 1.25,
  jupiter: 2, saturn: 2, uranus: 1.6, neptune: 1.6,
};

/** The fastest the ship may come into `site`'s zone and land, in the flight's units. */
export function landSpeedLimit(site: string, cruiseBoost: number): number {
  return cruiseBoost * (LAND_SPEED_MULT[site] ?? 1.1);
}

/** What the zone says this frame: '' nothing (out of it, not a world to land
 *  on, or not now), `land` go down, `slow` in it but too fast to land. */
export type LandCue = '' | 'land' | 'slow';

export interface LandCheck {
  /** The world nearest the ship. */
  site: string;
  /** Height over its ground, in its radii. */
  altRadii: number;
  /** The ship's speed and the limit for this world (same units). */
  speed: number;
  limit: number;
  /** The ship is coming in, not climbing away: only then is "slow down" worth saying. */
  closing: boolean;
  /** The zone may land the ship: the cooldown since the last start is over. */
  armed: boolean;
  /** Something else has the ship: a jump, a dock, a black hole, a wreck, the suit, a dive already flying. */
  blocked: boolean;
}

export function landCue(c: LandCheck): LandCue {
  if (c.blocked || !isLandable(c.site) || !(c.altRadii < LAND_ZONE_RADII)) return '';
  if (c.speed > c.limit) return c.closing ? 'slow' : '';
  return c.armed || c.altRadii < LAND_LAST_RADII ? 'land' : '';
}

/** The zone's memory between frames: the cooldown since the last start. */
export interface LandArm {
  cooldown: number;
}

export function makeLandArm(): LandArm {
  return { cooldown: LAND_COOLDOWN_S };
}

/** A new start (spawn, relaunch from a surface, respawn, a dive handed to a surface). */
export function disarm(arm: LandArm): void {
  arm.cooldown = LAND_COOLDOWN_S;
}

export function stepLandArm(arm: LandArm, dt: number): void {
  arm.cooldown = Math.max(0, arm.cooldown - dt);
}

export const isArmed = (arm: LandArm): boolean => arm.cooldown <= 0;

// ── The surface's side of the quick landing (world-surface, moon-surface) ──

/** The quick take-off: seconds of the ship's own climb off the pad before the
 *  game goes back up to the ship in orbit — no flight through the air to orbit. */
export const QUICK_ASCENT_S = 2.5;
/** The arrival's camera settle: how long, and how far back and how much
 *  higher (rad) the chase starts before it eases in behind the crew. */
export const ARRIVE_SETTLE_S = 1;
export const ARRIVE_SETTLE_DIST = 1.9;
export const ARRIVE_SETTLE_PITCH = 0.32;
