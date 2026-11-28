// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  blendPose, easeInOut, FLIGHT_VIEWS, flybyPark, flybyPassed, makeCameraRig, nextFlightView, VIEW_BLEND, type CameraFrame, type FlightView,
} from '@/lib/solar-system/flight-camera';
import { makeSlowMo, SLOW_MO, SLOW_MO_COOLDOWN, slowMoLength, slowMoScaleAt } from '@/game/slow-mo';

describe('camera views', () => {
  it('C walks every view once and comes back to the chase', () => {
    let v: FlightView = 'chase';
    const seen: FlightView[] = [];
    for (let i = 0; i < FLIGHT_VIEWS.length; i++) { seen.push(v); v = nextFlightView(v); }
    expect(v).toBe('chase');
    expect(new Set(seen)).toEqual(new Set(['chase', 'cockpit', 'low', 'side', 'flyby']));
    // The old habit holds: the first press is the cockpit.
    expect(nextFlightView('chase')).toBe('cockpit');
  });

  it('eases in and out, and blends a pose end to end', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 9);
    expect(easeInOut(-3)).toBe(0);
    expect(easeInOut(7)).toBe(1);
    // Slow at the ends: a tenth of the way in is well under a tenth done.
    expect(easeInOut(0.1)).toBeLessThan(0.05);
    for (let t = 0; t < 1; t += 0.05) expect(easeInOut(t + 0.05)).toBeGreaterThanOrEqual(easeInOut(t));
    const a = new THREE.Vector3(0, 1, -5);
    const b = new THREE.Vector3(4, 0.5, -1);
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.2);
    const r = new THREE.Vector3(); const q = new THREE.Quaternion();
    blendPose(a, qa, b, qb, 0, r, q);
    expect(r.equals(a)).toBe(true);
    expect(q.angleTo(qa)).toBeLessThan(1e-9);
    blendPose(a, qa, b, qb, 1, r, q);
    expect(r.distanceTo(b)).toBeLessThan(1e-12);
    expect(q.angleTo(qb)).toBeLessThan(1e-6);
    blendPose(a, qa, b, qb, 0.5, r, q);
    expect(r.distanceTo(a.clone().lerp(b, 0.5))).toBeLessThan(1e-12);
    expect(q.angleTo(qa)).toBeCloseTo(0.6, 5);
  });

  it('parks the fly-by ahead on the line of flight, and knows when the ship has gone by', () => {
    const pos = new THREE.Vector3(0, 0, 0);
    const vel = new THREE.Vector3(0, 0, 10);
    const fwd = new THREE.Vector3(0, 0, 1);
    const right = new THREE.Vector3(-1, 0, 0);
    const up = new THREE.Vector3(0, 1, 0);
    const park = flybyPark(pos, vel, fwd, right, up, 1, 1, new THREE.Vector3());
    // 2.4 s of flight ahead, off to the side and a little up.
    expect(park.z).toBeCloseTo(24, 6);
    expect(park.x).toBeCloseTo(-1.3, 6);
    expect(park.y).toBeGreaterThan(0);
    expect(flybyPassed(park, pos, vel, 1)).toBe(false);
    expect(flybyPassed(park, new THREE.Vector3(0, 0, 30), vel, 1)).toBe(false);
    expect(flybyPassed(park, new THREE.Vector3(0, 0, 60), vel, 1)).toBe(true);
    // Turned right away from it: far off, park again.
    expect(flybyPassed(park, new THREE.Vector3(200, 0, 0), vel, 1)).toBe(true);
    // Stood still, it is parked a few rest distances ahead.
    const still = flybyPark(pos, new THREE.Vector3(), fwd, right, up, 1, -1, new THREE.Vector3());
    expect(still.z).toBeCloseTo(5, 6);
  });

  const frame = (view: CameraFrame['view']): CameraFrame => ({
    view,
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(0, 0, 0.2),
    angular: new THREE.Vector3(),
    speedFrac: 0.4,
    accelRef: 1,
    boost: false,
    bank: 0,
    camBack: 1,
    camUp: 0.3,
    lookAhead: 4,
    fov: 60,
    cockpitEye: new THREE.Vector3(0, 0.05, 0.2),
    orbitYaw: 0,
    orbitPitch: 0,
    heat: 0,
    entry: 0,
    crashLook: new THREE.Vector3(),
  });

  it('blends from the chase to the low chase over the blend time instead of cutting', () => {
    const rig = makeCameraRig();
    const cam = new THREE.PerspectiveCamera(60, 1.5, 0.001, 1000);
    const f = frame('chase');
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) rig.update(dt, f, cam);
    const chase = cam.position.clone();
    f.view = 'low';
    rig.update(dt, f, cam);
    // One frame in: still almost where the chase had it.
    expect(cam.position.distanceTo(chase)).toBeLessThan(0.02);
    for (let i = 0; i < Math.ceil(VIEW_BLEND / dt) + 60; i++) rig.update(dt, f, cam);
    const low = cam.position.clone();
    // Settled lower and closer than the chase.
    expect(low.y).toBeLessThan(chase.y);
    expect(low.length()).toBeLessThan(chase.length());
    // And the blend is a smooth path: no frame jumps more than a small step.
    f.view = 'chase';
    let prev = cam.position.clone();
    let worst = 0;
    for (let i = 0; i < Math.ceil(VIEW_BLEND / dt); i++) {
      rig.update(dt, f, cam);
      worst = Math.max(worst, cam.position.distanceTo(prev));
      prev = cam.position.clone();
    }
    expect(worst).toBeLessThan(chase.distanceTo(low) * 0.08);
  });

  it('carries a hard turn a touch past the outside and settles back', () => {
    const rig = makeCameraRig();
    const cam = new THREE.PerspectiveCamera(60, 1.5, 0.001, 1000);
    const f = frame('chase');
    f.velocity.set(0, 0, 0);
    f.speedFrac = 0;
    const dt = 1 / 120;
    for (let i = 0; i < 120; i++) rig.update(dt, f, cam);
    const rest = cam.position.x;
    f.angular.set(0, 1.5, 0);
    let peak = -Infinity;
    for (let i = 0; i < 400; i++) { rig.update(dt, f, cam); peak = Math.max(peak, Math.abs(cam.position.x - rest)); }
    const settled = Math.abs(cam.position.x - rest);
    expect(settled).toBeGreaterThan(0);
    expect(peak).toBeGreaterThan(settled * 1.005);
    expect(peak).toBeLessThan(settled * 1.25);
  });

  it('lays the landing\'s establishing shot over the view, and lets it go', () => {
    const rig = makeCameraRig();
    const cam = new THREE.PerspectiveCamera(60, 1.5, 0.001, 1000);
    const f = frame('chase');
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) rig.update(dt, f, cam);
    const spot = new THREE.Vector3(30, 5, 10);
    f.cine = { position: spot, look: new THREE.Vector3(), fov: 62, weight: 1 };
    rig.update(dt, f, cam);
    expect(cam.position.distanceTo(spot)).toBeLessThan(1e-6);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    expect(dir.dot(spot.clone().negate().normalize())).toBeGreaterThan(0.999);
    f.cine = null;
    rig.update(dt, f, cam);
    expect(cam.position.distanceTo(spot)).toBeGreaterThan(10);
  });
});

describe('slow motion', () => {
  it('eases down, holds, and eases back, over the shape\'s length', () => {
    const k = SLOW_MO.kill;
    expect(slowMoScaleAt(k, 0)).toBe(1);
    expect(slowMoScaleAt(k, k.ease)).toBeCloseTo(k.scale, 9);
    expect(slowMoScaleAt(k, k.ease + k.hold * 0.5)).toBe(k.scale);
    expect(slowMoScaleAt(k, slowMoLength(k))).toBe(1);
    expect(slowMoScaleAt(k, -1)).toBe(1);
    expect(slowMoLength(k)).toBeCloseTo(0.6, 9);
    let last = 1;
    for (let t = 0; t <= k.ease; t += 0.01) { const s = slowMoScaleAt(k, t); expect(s).toBeLessThanOrEqual(last + 1e-12); last = s; }
  });

  it('scales the step through the moment, in real time, then runs at speed', () => {
    const clock = makeSlowMo(() => true);
    expect(clock.trigger('kill')).toBe(true);
    const dt = 1 / 60;
    let real = 0;
    let sim = 0;
    let lowest = 1;
    while (real < slowMoLength(SLOW_MO.kill) + 0.05) {
      sim += clock.step(dt);
      real += dt;
      lowest = Math.min(lowest, clock.scale());
    }
    expect(lowest).toBeCloseTo(0.3, 2);
    expect(sim).toBeLessThan(real * 0.7);
    expect(clock.step(dt)).toBeCloseTo(dt, 12);
    expect(clock.muffle()).toBe(0);
  });

  it('is the same moment at 30 and at 144 frames a second', () => {
    const run = (fps: number) => {
      const c = makeSlowMo(() => true);
      c.trigger('boss');
      let sim = 0;
      for (let i = 0; i < fps * 2; i++) sim += c.step(1 / fps);
      return sim;
    };
    expect(Math.abs(run(30) - run(144))).toBeLessThan(0.03);
  });

  it('does nothing with the setting off', () => {
    let on = false;
    const clock = makeSlowMo(() => on);
    expect(clock.trigger('kill')).toBe(false);
    expect(clock.step(0.1)).toBe(0.1);
    on = true;
    expect(clock.trigger('kill')).toBe(true);
    clock.step(0.1);
    // Turned off mid-moment: back to speed at once.
    on = false;
    expect(clock.step(0.1)).toBe(0.1);
  });

  it('never runs in a room or through the landing, and a block ends a moment already running', () => {
    const clock = makeSlowMo(() => true);
    clock.block(true);
    expect(clock.trigger('boss')).toBe(false);
    expect(clock.step(0.05)).toBe(0.05);
    clock.block(false);
    expect(clock.trigger('nearMiss')).toBe(true);
    clock.step(0.1);
    expect(clock.scale()).toBeLessThan(1);
    clock.block(true);
    expect(clock.scale()).toBe(1);
    expect(clock.step(0.05)).toBe(0.05);
  });

  it('cools down between moments, but a boss outranks a moment running', () => {
    const clock = makeSlowMo(() => true);
    expect(clock.trigger('kill')).toBe(true);
    expect(clock.trigger('kill')).toBe(false);
    expect(clock.trigger('boss')).toBe(true);
    for (let i = 0; i < 120; i++) clock.step(1 / 60);
    expect(clock.trigger('kill')).toBe(false);
    for (let i = 0; i < Math.ceil(SLOW_MO_COOLDOWN * 60) + 2; i++) clock.step(1 / 60);
    expect(clock.trigger('kill')).toBe(true);
  });

  it('muffles the audio in step with the dip', () => {
    const clock = makeSlowMo(() => true);
    clock.trigger('kill');
    for (let i = 0; i < 12; i++) clock.step(1 / 60);
    expect(clock.muffle()).toBeGreaterThan(0.95);
    expect(clock.muffle()).toBeLessThanOrEqual(1);
  });
});
