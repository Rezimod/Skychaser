// Photo mode: the game holds still, the HUD goes, and a free camera walks
// around the ship or the cosmonaut. Plain TypeScript, like the settings: a
// scene registers a host (its camera, its canvas, how to freeze it), its
// frame loop calls `photoFrame` once a frame, and React subscribes for the
// panel. Entering keeps the camera exactly as it was; leaving puts it back.
//
// A request is served by the next frame of a scene that can take it, so a
// press from the pause menu waits the frame or two the scene needs to come
// back from its pause.

import * as THREE from 'three';
import { requestStill } from './frame-tap';
import { applyPhotoFx, NEUTRAL_FX, photoCaptureFilter, type PhotoFilter, type PhotoFxState } from './photo-fx';

export interface PhotoHost {
  kind: 'flight' | 'surface';
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement | null;
  /** The scene's post chain, passed through to the look adapter. */
  post?: unknown;
  /** Photo mode can start here now (the scene is up, flown, not mid-landing). */
  available: () => boolean;
  /** The point the camera walks around, world space. */
  subject: () => THREE.Vector3 | null;
  /** A framing distance for the subject: the range is a multiple of it. */
  scale: () => number;
  /** Hold the simulation (true) or let it run on (false). */
  freeze: (on: boolean) => void;
}

export interface PhotoSnapshot {
  active: boolean;
  kind: PhotoHost['kind'] | null;
  fov: number;
  /** Degrees. */
  roll: number;
  filter: PhotoFilter;
  exposure: number;
  focus: number;
  aperture: number;
  /** A capture is being saved. */
  saving: boolean;
}

export const PHOTO_FOV: [number, number] = [15, 100];
export const PHOTO_ROLL = 45;
export const PHOTO_EXPOSURE: [number, number] = [-2, 2];
export const PHOTO_FOCUS: [number, number] = [0.2, 4];
const PITCH_MAX = 1.45;
/** Radians of orbit per pixel of drag. */
const ORBIT_PER_PX = 0.006;
/** How long a request waits for a scene to take it, ms. */
const REQUEST_MS = 6000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

const hosts = new Set<PhotoHost>();
const listeners = new Set<() => void>();
let host: PhotoHost | null = null;
let pendingUntil = 0;

/** The camera as it was, put back on the way out. */
const saved = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), up: new THREE.Vector3(), fov: 50, zoom: 1 };
/** The orbit: around `pivot` (the subject plus a pan), in a frame fixed at entry. */
const orbit = {
  subject: new THREE.Vector3(),
  pan: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  fwd: new THREE.Vector3(0, 0, 1),
  yaw: 0,
  pitch: 0,
  distance: 1,
  minDistance: 0.1,
  maxDistance: 10,
  maxPan: 1,
};

const IDLE: PhotoSnapshot = { active: false, kind: null, fov: 50, roll: 0, filter: 'natural', exposure: 0, focus: 1, aperture: 0, saving: false };
let snap: PhotoSnapshot = IDLE;

function set(patch: Partial<PhotoSnapshot>) {
  snap = { ...snap, ...patch };
  fx();
  for (const fn of listeners) fn();
}

function fxState(): PhotoFxState {
  if (!snap.active) return NEUTRAL_FX;
  return { active: true, filter: snap.filter, exposure: snap.exposure, focus: snap.focus, aperture: snap.aperture, subjectDistance: orbit.distance };
}

function fx() {
  if (host) applyPhotoFx(fxState(), host);
}

/** Where the orbit puts the camera: `dist` from `pivot`, `yaw` round `up` from `fwd`, `pitch` up off the plane. */
export function orbitPosition(pivot: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3, yaw: number, pitch: number, dist: number, out: THREE.Vector3): THREE.Vector3 {
  const right = _r.crossVectors(up, fwd);
  const c = Math.cos(pitch);
  return out.copy(fwd).multiplyScalar(c * Math.cos(yaw))
    .addScaledVector(right, c * Math.sin(yaw))
    .addScaledVector(up, Math.sin(pitch))
    .multiplyScalar(dist)
    .add(pivot);
}
const _r = new THREE.Vector3();
const _v = new THREE.Vector3();
const _p = new THREE.Vector3();

function pivot(out: THREE.Vector3) {
  return out.copy(orbit.subject).add(orbit.pan);
}

function placeCamera() {
  if (!host) return;
  const cam = host.camera;
  orbitPosition(pivot(_p), orbit.up, orbit.fwd, orbit.yaw, orbit.pitch, orbit.distance, cam.position);
  cam.up.copy(orbit.up);
  cam.lookAt(_p);
  if (snap.roll) cam.rotateZ(THREE.MathUtils.degToRad(snap.roll));
  if (Math.abs(cam.fov - snap.fov) > 1e-3) {
    cam.fov = snap.fov;
    cam.updateProjectionMatrix();
  }
  cam.updateMatrixWorld(true);
}

export const photo = {
  get: (): PhotoSnapshot => snap,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
  /** A scene that can take photo mode. The returned function lets it go (leaving photo mode if it had it). */
  register(h: PhotoHost): () => void {
    hosts.add(h);
    return () => {
      if (host === h) photo.exit();
      hosts.delete(h);
    };
  },
  /** Ask for photo mode: the next frame of a scene that can take it enters. */
  request() {
    if (snap.active) return;
    pendingUntil = now() + REQUEST_MS;
  },
  pending: () => pendingUntil > now(),
  /** Into photo mode on this scene now. False when it cannot take it. */
  enter(h: PhotoHost): boolean {
    pendingUntil = 0;
    if (snap.active || !hosts.has(h) || !h.available()) return false;
    const subject = h.subject();
    if (!subject) return false;
    const cam = h.camera;
    host = h;
    saved.position.copy(cam.position);
    saved.quaternion.copy(cam.quaternion);
    saved.up.copy(cam.up);
    saved.fov = cam.fov;
    saved.zoom = cam.zoom;
    orbit.subject.copy(subject);
    orbit.pan.set(0, 0, 0);
    orbit.up.copy(cam.up);
    if (orbit.up.lengthSq() < 1e-12) orbit.up.set(0, 1, 0);
    orbit.up.normalize();
    // The orbit starts where the camera is: its offset, split into a
    // heading in the plane and a climb off it.
    const off = _v.copy(cam.position).sub(subject);
    const scale = Math.max(1e-9, h.scale());
    let dist = off.length();
    if (dist < scale * 0.5) {
      // Inside the hull (the cockpit) or on top of the subject: step back behind it.
      cam.getWorldDirection(off).multiplyScalar(-1);
      dist = scale;
    } else off.divideScalar(dist);
    orbit.pitch = clamp(Math.asin(clamp(off.dot(orbit.up), -1, 1)), -PITCH_MAX, PITCH_MAX);
    orbit.fwd.copy(off).addScaledVector(orbit.up, -off.dot(orbit.up));
    if (orbit.fwd.lengthSq() < 1e-10) orbit.fwd.set(1, 0, 0).addScaledVector(orbit.up, -orbit.up.x);
    if (orbit.fwd.lengthSq() < 1e-10) orbit.fwd.set(0, 0, 1);
    orbit.fwd.normalize();
    orbit.yaw = 0;
    orbit.distance = dist;
    orbit.minDistance = scale * 0.35;
    orbit.maxDistance = Math.max(dist, scale) * 4;
    orbit.maxPan = Math.max(dist, scale) * 1.5;
    h.freeze(true);
    snap = { ...IDLE, active: true, kind: h.kind, fov: clamp(cam.fov, PHOTO_FOV[0], PHOTO_FOV[1]) };
    set({});
    placeCamera();
    return true;
  },
  /** Out of photo mode: the camera exactly as it was, the scene running on. */
  exit() {
    pendingUntil = 0;
    const h = host;
    if (!snap.active || !h) return;
    const cam = h.camera;
    snap = { ...IDLE };
    applyPhotoFx(NEUTRAL_FX, h);
    host = null;
    cam.position.copy(saved.position);
    cam.quaternion.copy(saved.quaternion);
    cam.up.copy(saved.up);
    cam.zoom = saved.zoom;
    cam.fov = saved.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    h.freeze(false);
    for (const fn of listeners) fn();
  },
  toggle() {
    if (snap.active) photo.exit();
    else photo.request();
  },
  /** Called by a scene's frame loop: takes a waiting request, and places the camera while photo mode is on here. True while it is. */
  frame(h: PhotoHost): boolean {
    if (!snap.active && pendingUntil > 0) {
      if (pendingUntil < now()) pendingUntil = 0;
      else if (h.available()) photo.enter(h);
    }
    if (!snap.active || host !== h) return false;
    placeCamera();
    return true;
  },
  /** Drag: pixels across and down. */
  orbit(dx: number, dy: number) {
    if (!snap.active) return;
    orbit.yaw -= dx * ORBIT_PER_PX;
    orbit.pitch = clamp(orbit.pitch + dy * ORBIT_PER_PX, -PITCH_MAX, PITCH_MAX);
  },
  /** Wheel or pinch: below 1 closer, above 1 further. */
  zoom(factor: number) {
    if (!snap.active || !(factor > 0)) return;
    orbit.distance = clamp(orbit.distance * factor, orbit.minDistance, orbit.maxDistance);
    fx();
  },
  /** Fly the pivot: right, up and forward as fractions of the framing distance, in the camera's frame. */
  pan(right: number, up: number, forward: number) {
    if (!snap.active || !host) return;
    const cam = host.camera;
    const step = orbit.distance;
    _v.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(right * step);
    _p.setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(up * step);
    orbit.pan.add(_v).add(_p);
    cam.getWorldDirection(_v);
    orbit.pan.addScaledVector(_v, forward * step);
    if (orbit.pan.length() > orbit.maxPan) orbit.pan.setLength(orbit.maxPan);
  },
  /** The lens and the look. */
  set(patch: Partial<Pick<PhotoSnapshot, 'fov' | 'roll' | 'filter' | 'exposure' | 'focus' | 'aperture'>>) {
    if (!snap.active) return;
    const next = { ...patch };
    if (next.fov !== undefined) next.fov = clamp(next.fov, PHOTO_FOV[0], PHOTO_FOV[1]);
    if (next.roll !== undefined) next.roll = clamp(next.roll, -PHOTO_ROLL, PHOTO_ROLL);
    if (next.exposure !== undefined) next.exposure = clamp(next.exposure, PHOTO_EXPOSURE[0], PHOTO_EXPOSURE[1]);
    if (next.focus !== undefined) next.focus = clamp(next.focus, PHOTO_FOCUS[0], PHOTO_FOCUS[1]);
    if (next.aperture !== undefined) next.aperture = clamp(next.aperture, 0, 1);
    set(next);
  },
  /** Back to the view photo mode opened on, keeping the look. */
  resetView() {
    if (!snap.active || !host) return;
    orbit.yaw = 0;
    orbit.pan.set(0, 0, 0);
    const off = _v.copy(saved.position).sub(orbit.subject);
    const d = off.length();
    if (d > orbit.minDistance) {
      orbit.distance = d;
      orbit.pitch = clamp(Math.asin(clamp(off.dot(orbit.up) / d, -1, 1)), -PITCH_MAX, PITCH_MAX);
    }
    set({ fov: clamp(saved.fov, PHOTO_FOV[0], PHOTO_FOV[1]), roll: 0 });
  },
  /** Save the next drawn frame as a PNG, in the look on screen. */
  async capture(): Promise<boolean> {
    if (!snap.active || snap.saving) return false;
    set({ saving: true });
    try {
      const still = await requestStill(1, 1500);
      if (!still) return false;
      const blob = await savePicture(still, photoCaptureFilter(fxState()), photoFileName(new Date()));
      return blob !== null;
    } finally {
      if (snap.active) set({ saving: false });
    }
  },
  /** Tests only: forget every host and request. */
  reset() {
    if (snap.active) photo.exit();
    hosts.clear();
    pendingUntil = 0;
    snap = IDLE;
  },
  /** Tests and the QA harness: where the orbit stands. */
  debug: () => ({ yaw: orbit.yaw, pitch: orbit.pitch, distance: orbit.distance, minDistance: orbit.minDistance, maxDistance: orbit.maxDistance, pan: orbit.pan.length(), maxPan: orbit.maxPan }),
};

/** Photo mode is up: the flight and the surfaces take no input. */
export const photoActive = (): boolean => snap.active;

export function photoFileName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `stellar-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
}

export interface SaveDeps {
  createCanvas?: () => HTMLCanvasElement;
  download?: (blob: Blob, name: string) => void;
}

/** Whether a 2D context draws through `ctx.filter` (Safari before 18 does not). */
function hasCanvasFilter(ctx: CanvasRenderingContext2D): boolean {
  return typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype && 'filter' in ctx;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** The picture, drawn through `filter`, as a PNG handed to the browser to save. Null if it could not be made. */
export async function savePicture(source: HTMLCanvasElement, filter: string, name: string, deps: SaveDeps = {}): Promise<Blob | null> {
  let canvas = source;
  if (filter && filter !== 'none') {
    const c = deps.createCanvas ? deps.createCanvas() : document.createElement('canvas');
    c.width = source.width;
    c.height = source.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Where the context cannot filter, the picture is saved ungraded rather than not at all.
      if (hasCanvasFilter(ctx) || deps.createCanvas) ctx.filter = filter;
      ctx.drawImage(source, 0, 0);
      canvas = c;
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });
  if (blob) (deps.download ?? download)(blob, name);
  return blob;
}
