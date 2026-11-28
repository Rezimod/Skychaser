// The chase camera for Explore Mode. It is a rig on a spring behind the
// ship rather than a point pinned to it: acceleration pulls it back, braking
// pushes it in, a turn swings it to the outside, the lens opens with speed
// and boost, and a smooth noise field shakes it under thrust, in air and on
// impact. Every response is written as an exponential approach in dt, so the
// feel is the same at 30 and 144 fps. The cockpit eye reuses the same
// acceleration cue as a small head lag.
//
// The cinematic views (C) share the rig: a low chase under the hull, a
// tracking shot off the wing, and a fly-by that parks the camera ahead on the
// line of flight and lets the ship go past, the way a film would. A change
// of view blends from where the camera was rather than cutting, and the
// landing's establishing shot (`cine`) is laid over whichever view is up.

import * as THREE from 'three';
import { fovOffset } from '@/game/settings';

/** The views the pilot picks with C, in the order C walks them. */
export const FLIGHT_VIEWS = ['chase', 'cockpit', 'low', 'side', 'flyby'] as const;
export type FlightView = (typeof FLIGHT_VIEWS)[number];
export type CameraView = FlightView | 'crash';

/** The view after `v` on the C key. */
export function nextFlightView(v: FlightView): FlightView {
  const i = FLIGHT_VIEWS.indexOf(v);
  return FLIGHT_VIEWS[(i + 1) % FLIGHT_VIEWS.length];
}

/** Where each outside view sits, as multiples of the rest distance and
 *  height: back along the tail, up, out to the side; how far ahead it looks;
 *  how much of the bank it takes; and what it does to the lens (degrees). */
interface ViewProfile { back: number; up: number; side: number; look: number; lift: number; bankShare: number; fov: number }
const PROFILES: Record<'chase' | 'low' | 'side', ViewProfile> = {
  chase: { back: 1, up: 1, side: 0, look: 1, lift: 0, bankShare: 0.35, fov: 0 },
  // Down under the line of the hull, looking up past it: the ship looms.
  low: { back: 0.72, up: -0.18, side: 0, look: 0.8, lift: 0.45, bankShare: 0.6, fov: 4 },
  // Off the starboard wing, a little ahead of the tail, tracking.
  side: { back: 0.2, up: 0.45, side: 1.1, look: 0.35, lift: 0, bankShare: 0.2, fov: -2 },
};
/** How long a change of view takes to blend, s. */
export const VIEW_BLEND = 0.9;

/** Slow at both ends: the blend leaves and arrives without a jolt. */
export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** A camera pose between two, relative to the actor: the place lerped, the turn slerped. */
export function blendPose(
  fromRel: THREE.Vector3, fromQ: THREE.Quaternion, toRel: THREE.Vector3, toQ: THREE.Quaternion, k: number,
  outRel: THREE.Vector3, outQ: THREE.Quaternion,
): void {
  const e = easeInOut(k);
  outRel.copy(fromRel).lerp(toRel, e);
  outQ.copy(fromQ).slerp(toQ, e);
}

/** The fly-by's next spot: ahead on the line of flight, off to one side,
 *  far enough that the pass takes about `leadSeconds` at the speed flown. */
export function flybyPark(
  position: THREE.Vector3, velocity: THREE.Vector3, fwd: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3,
  camBack: number, side: number, out: THREE.Vector3, leadSeconds = 2.4,
): THREE.Vector3 {
  const v = velocity.length();
  const lead = Math.max(camBack * 5, v * leadSeconds);
  if (v > 1e-9) out.copy(velocity).divideScalar(v);
  else out.copy(fwd);
  return out.multiplyScalar(lead).add(position)
    .addScaledVector(right, camBack * 1.3 * side)
    .addScaledVector(up, camBack * 0.45);
}

/** The ship has gone by (or turned away): time to park again. */
export function flybyPassed(park: THREE.Vector3, position: THREE.Vector3, velocity: THREE.Vector3, camBack: number, leadSeconds = 2.4): boolean {
  const v = velocity.length();
  const lead = Math.max(camBack * 5, v * leadSeconds);
  const dx = park.x - position.x, dy = park.y - position.y, dz = park.z - position.z;
  const d = Math.hypot(dx, dy, dz);
  if (d > lead * 3) return true;
  if (v < 1e-9) return false;
  // How far the spot is still ahead along the line of flight; well behind is passed.
  return (dx * velocity.x + dy * velocity.y + dz * velocity.z) / v < -lead * 0.9;
}

/** A shot laid over the view (the landing's establishing shot): where the
 *  camera stands, what it looks at, its lens, and how much of it is used. */
export interface CineShot {
  position: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  weight: number;
}

export interface CameraFrame {
  view: CameraView;
  /** Physics frame of whatever is being flown. */
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  velocity: THREE.Vector3;
  /** Angular rates (rad/s) in the body frame: x pitch, y yaw, z roll. */
  angular: THREE.Vector3;
  /** Speed as a fraction of the regime's ceiling, 0..1+. */
  speedFrac: number;
  /** Full-throttle acceleration of the regime — normalises the pullback. */
  accelRef: number;
  boost: boolean;
  /** Airframe bank (rad) the hull is showing. */
  bank: number;
  /** Rest distance behind and above the actor, in scene units. */
  camBack: number;
  camUp: number;
  lookAhead: number;
  fov: number;
  /** Local-space eye for the cockpit view. */
  cockpitEye: THREE.Vector3;
  /** Right-drag free look: the chase rig walks this far around the hull
   *  (rad). Both zero puts it back on the tail. */
  orbitYaw: number;
  orbitPitch: number;
  /** 0..1 — atmospheric heating; buffets the rig. */
  heat: number;
  /** 0..1 — the arrival's entry (or retro burn): a harder buffet than the
   *  heat alone, and the lens pushed a little wider as the air takes hold. */
  entry: number;
  /** Where the camera looks while the wreck burns. */
  crashLook: THREE.Vector3;
  /** A shot to lay over the view, or null. */
  cine?: CineShot | null;
}

export interface CameraRig {
  update: (dt: number, frame: CameraFrame, camera: THREE.PerspectiveCamera) => void;
  /** Next update lands the camera instantly — spawn, respawn, view change. */
  snap: () => void;
  /** Add impulse shake (0..~1.5): hits, collisions, the jump. */
  kick: (amount: number) => void;
  /** Current shake amplitude for the HUD. */
  shake: () => number;
  /** A short pull-back and lens punch (signed, ~-1..1): a regime change
   *  up the drive, the boost lighting. Negative draws the rig in. */
  surge: (amount: number) => void;
}

/** prefers-reduced-motion: the shake and the lens punches are cut to a
 *  trace; the rig still follows and still opens with speed. */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Smooth, deterministic noise: three incommensurate sines — no random
 *  jitter, so the shake reads as a structure vibrating, not as static. */
function wobble(t: number, phase: number): number {
  return Math.sin(t * 37.1 + phase) * 0.5 + Math.sin(t * 23.7 + phase * 1.7 + 1.0) * 0.32 + Math.sin(t * 61.3 + phase * 0.6 + 2.0) * 0.18;
}

export function makeCameraRig(): CameraRig {
  const camPos = new THREE.Vector3();
  const camUp = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const headLag = new THREE.Vector3();
  const bankedUp = new THREE.Vector3();
  const rollQ = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  const orbitRight = new THREE.Vector3();
  const yawQ = new THREE.Quaternion();
  const pitchQ = new THREE.Quaternion();
  /** The rig's place relative to the actor. It is smoothed in the actor's
   *  frame, not in the world: chasing an absolute point lags by v/rate,
   *  which at ultra put the camera five times its rest distance back and
   *  let every uneven frame time shove the hull around the screen. */
  const rel = new THREE.Vector3();
  const slip = new THREE.Vector3();
  const reduced = prefersReducedMotion();
  const motionK = reduced ? 0.2 : 1;
  let surgeK = 0;
  let buffetS = 0;
  let orbitYaw = 0;
  let orbitPitch = 0;
  let snap = true;
  let prevVFwd = 0;
  let accel = 0;
  let impulse = 0;
  let fov = 0;
  let back = 0;
  let clock = 0;
  let lastView: CameraView = 'chase';
  // The turn swing rides a soft spring, so a hard turn carries the rig a
  // touch past the outside and lets it settle back.
  let swingYaw = 0;
  let swingYawV = 0;
  let swingPitch = 0;
  let swingPitchV = 0;
  // The blend from the last view's pose to the new one.
  let blendT = 1;
  const blendRel = new THREE.Vector3();
  const blendQ = new THREE.Quaternion();
  const toRel = new THREE.Vector3();
  const toQ = new THREE.Quaternion();
  let relJump = false;
  // The fly-by's parked spot, and which side the next one goes.
  const park = new THREE.Vector3();
  let parked = false;
  let parkSide = 1;
  const lookM = new THREE.Matrix4();
  const cineQ = new THREE.Quaternion();
  const spring = (x: number, v: number, target: number, dt: number): [number, number] => {
    // Under-damped (ζ≈0.6): the overshoot is a few percent, never a wobble.
    const w = 7;
    const z = 0.6;
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      v += (w * w * (target - x) - 2 * z * w * v) * h;
      x += v * h;
    }
    return [x, v];
  };

  /** Shortest way round to the commanded orbit angle. */
  const toward = (from: number, to: number, k: number) => {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return from + d * k;
  };

  return {
    update(dt, f, camera) {
      clock += dt;
      if (f.view !== lastView) {
        // Between two of the following views the camera blends across; into
        // or out of the cockpit (the hull appears or goes), the fly-by (a
        // blend would pass through the hull) and the wreck it cuts.
        const outside = (v: CameraView) => v === 'chase' || v === 'low' || v === 'side';
        if (outside(f.view) && outside(lastView) && !snap) {
          blendRel.copy(camera.position).sub(f.position);
          blendQ.copy(camera.quaternion);
          blendT = 0;
          relJump = true;
        } else {
          snap = true;
        }
        parked = false;
        lastView = f.view;
      }
      fwd.set(0, 0, 1).applyQuaternion(f.quaternion);
      up.set(0, 1, 0).applyQuaternion(f.quaternion);
      right.crossVectors(fwd, up);

      // Longitudinal acceleration, normalised to the drive's own push, and
      // low-passed so a single frame's thrust step cannot snap the rig.
      const vFwd = f.velocity.dot(fwd);
      const raw = !snap && dt > 0 ? (vFwd - prevVFwd) / dt : 0;
      prevVFwd = vFwd;
      const norm = f.accelRef > 0 ? THREE.MathUtils.clamp(raw / f.accelRef, -1.5, 1.5) : 0;
      accel += (norm - accel) * (1 - Math.exp(-dt * 5));

      if (snap) {
        swingYaw = f.angular.y; swingYawV = 0;
        swingPitch = f.angular.x; swingPitchV = 0;
      } else {
        [swingYaw, swingYawV] = spring(swingYaw, swingYawV, f.angular.y, dt);
        [swingPitch, swingPitchV] = spring(swingPitch, swingPitchV, f.angular.x, dt);
      }

      impulse *= Math.exp(-dt * 2.4);
      // A landing frame (spawn, respawn, view change) starts clean.
      surgeK = snap ? 0 : surgeK * Math.exp(-dt * 2.2);
      // The entry buffets in earnest: the heat's own shake, and the frame
      // shuddering under the air (or the burn) on top of it. The boost and
      // top-speed hum swell in and out rather than switching on a frame.
      const hum = (f.boost ? 0.09 : 0) + 0.05 * THREE.MathUtils.smoothstep(f.speedFrac, 0.85, 1);
      buffetS = snap ? hum : buffetS + (hum - buffetS) * (1 - Math.exp(-dt * 6));
      const buffet = buffetS + f.heat * 0.5 + f.entry * 0.55;
      const amp = (impulse + buffet) * motionK;

      if (f.view === 'crash') {
        if (snap) camPos.copy(camera.position);
        camera.position.copy(camPos);
        camera.up.copy(camUp);
        camera.lookAt(f.crashLook);
      } else if (f.view === 'cockpit') {
        // The head is pushed back into the seat under thrust and forward
        // under braking, and sags a little into a turn.
        headLag.set(
          f.angular.y * 0.00025,
          -f.angular.x * 0.00012,
          -accel * 0.00035,
        );
        eye.copy(f.cockpitEye).add(headLag).applyQuaternion(f.quaternion).add(f.position);
        camera.position.copy(eye);
        camUp.copy(up);
        camera.up.copy(camUp);
        look.copy(eye).addScaledVector(fwd, f.lookAhead).addScaledVector(right, -f.angular.y * f.lookAhead * 0.05);
        camera.lookAt(look);
      } else if (f.view === 'flyby') {
        // Parked ahead on the line of flight: the ship comes at the lens and
        // goes by, then the camera cuts to the next spot ahead.
        if (snap || !parked || flybyPassed(park, f.position, f.velocity, f.camBack)) {
          flybyPark(f.position, f.velocity, fwd, right, up, f.camBack, parkSide, park);
          parkSide = -parkSide;
          parked = true;
          camUp.copy(up);
        } else {
          camUp.lerp(up, 1 - Math.exp(-dt * 2));
          if (camUp.lengthSq() < 1e-12) camUp.copy(up);
          camUp.normalize();
        }
        rel.copy(park).sub(f.position);
        camPos.copy(park);
        camera.position.copy(camPos);
        camera.up.copy(camUp);
        camera.lookAt(f.position);
      } else {
        const P = PROFILES[f.view === 'low' || f.view === 'side' ? f.view : 'chase'];
        // Rest distance grows with speed; thrust pulls the rig back, braking
        // pushes it in on the tail.
        // A surge (regime change, boost lighting) throws it back for a beat.
        const backTarget = f.camBack * (1 + 0.2 * Math.min(1, f.speedFrac) + (f.boost ? 0.08 : 0)
          + 0.22 * Math.max(0, accel) - 0.14 * Math.max(0, -accel) + 0.22 * surgeK * motionK);
        if (snap) back = backTarget;
        back += (backTarget - back) * (1 - Math.exp(-dt * 3.5));
        // Turning swings the rig to the outside and lets it fall on a climb.
        const swing = f.camBack * 0.35;
        offset.copy(fwd).multiplyScalar(-back * P.back)
          .addScaledVector(up, f.camUp * P.up - swingPitch * swing * 0.5)
          .addScaledVector(right, f.camBack * P.side + swingYaw * swing);
        // Sideslip: with the nose off the line of flight (assist off, or a
        // hard turn at speed) the rig hangs back along the old line, so the
        // drift is seen. Dimensionless — the slip angle, not the speed —
        // so it means the same at cruise and at a tenth of c.
        const v = f.velocity.length();
        if (v > 1e-9) {
          slip.copy(f.velocity).addScaledVector(fwd, -f.velocity.dot(fwd)).divideScalar(v);
          offset.addScaledVector(slip, -f.camBack * 0.3 * Math.min(1, f.speedFrac));
        }
        // Free look: walk the rig around the hull and pin the gaze on it, so
        // the ship can be inspected from any angle and released back to the tail.
        const ok = snap ? 1 : 1 - Math.exp(-dt * 9);
        orbitYaw = toward(orbitYaw, f.orbitYaw, ok);
        orbitPitch += (f.orbitPitch - orbitPitch) * ok;
        const orbiting = Math.min(1, Math.hypot(orbitYaw, orbitPitch) / 0.35);
        if (orbiting > 0.001) {
          yawQ.setFromAxisAngle(up, orbitYaw);
          orbitRight.copy(right).applyQuaternion(yawQ);
          pitchQ.setFromAxisAngle(orbitRight, orbitPitch);
          offset.applyQuaternion(yawQ).applyQuaternion(pitchQ);
        }
        if (snap || relJump) {
          rel.copy(offset);
          if (snap) camUp.copy(up);
          relJump = false;
        } else {
          // Smoothed in the actor's frame: translation is followed exactly
          // (speed reads through the pull-back and the lens, not through
          // lag), while turns, climbs and the pull-back swing in with
          // weight. Tighter with speed, where the drive turns slowly anyway.
          const rate = 6 + 5 * Math.min(1, f.speedFrac);
          rel.lerp(offset, 1 - Math.exp(-dt * rate));
          // The camera takes a share of the airframe's bank.
          rollQ.setFromAxisAngle(fwd, f.bank * P.bankShare);
          bankedUp.copy(up).applyQuaternion(rollQ);
          camUp.lerp(bankedUp, 1 - Math.exp(-dt * 5));
          // Antiparallel ups can meet at zero mid-roll; the camera keeps its last good one.
          if (camUp.lengthSq() < 1e-12) camUp.copy(bankedUp);
          camUp.normalize();
        }
        camPos.copy(f.position).add(rel);
        camera.position.copy(camPos);
        camera.up.copy(camUp);
        look.copy(f.position)
          .addScaledVector(fwd, f.lookAhead * P.look * (1 - orbiting))
          .addScaledVector(up, f.camUp * P.lift * (1 - orbiting))
          .addScaledVector(right, -swingYaw * f.lookAhead * 0.12 * (1 - orbiting));
        camera.lookAt(look);
      }

      // A change of view: from the pose the last one left, across to this one.
      if (blendT < 1 && !snap && (f.view === 'chase' || f.view === 'low' || f.view === 'side')) {
        blendT = Math.min(1, blendT + dt / VIEW_BLEND);
        toRel.copy(camera.position).sub(f.position);
        toQ.copy(camera.quaternion);
        blendPose(blendRel, blendQ, toRel, toQ, blendT, toRel, toQ);
        camera.position.copy(f.position).add(toRel);
        camera.quaternion.copy(toQ);
      } else if (snap) {
        blendT = 1;
      }

      // The landing's establishing shot, laid over the view.
      const shot = f.cine;
      if (shot && shot.weight > 0.001 && f.view !== 'crash') {
        const w = Math.min(1, shot.weight);
        lookM.lookAt(shot.position, shot.look, camUp);
        cineQ.setFromRotationMatrix(lookM);
        camera.position.lerp(shot.position, easeInOut(w));
        camera.quaternion.slerp(cineQ, easeInOut(w));
      }

      if (amp > 0.002) {
        const s = amp * (f.view === 'cockpit' ? 0.003 : f.camBack) * 0.045;
        camera.position
          .addScaledVector(right, wobble(clock, 0) * s)
          .addScaledVector(up, wobble(clock, 3.3) * s)
          .addScaledVector(fwd, wobble(clock, 6.1) * s * 0.4);
      }

      // The lens opens with speed and boost; a surge punches it wider for
      // a beat (a regime change reads as the drive taking hold).
      const viewFov = f.view === 'flyby' ? -14 : f.view === 'low' || f.view === 'side' ? PROFILES[f.view].fov : 0;
      let fovTarget = f.fov + fovOffset() + viewFov + (f.boost ? 9 : 0) * (reduced ? 0.5 : 1)
        + 7 * Math.min(1, f.speedFrac) ** 2 + 4 * f.entry + 7 * surgeK * motionK;
      if (shot && shot.weight > 0.001) fovTarget += (shot.fov - fovTarget) * easeInOut(Math.min(1, shot.weight));
      if (snap || fov === 0) fov = fovTarget;
      fov += (fovTarget - fov) * (1 - Math.exp(-dt * 3.2));
      if (Math.abs(fov - camera.fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld(true);
      snap = false;
    },
    snap() {
      snap = true;
    },
    kick(amount) {
      impulse = Math.max(impulse, amount);
    },
    shake() {
      return impulse;
    },
    surge(amount) {
      surgeK = THREE.MathUtils.clamp(surgeK + amount, -1, 1.2);
    },
  };
}
