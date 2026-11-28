// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { photo, photoActive, photoFileName, savePicture, type PhotoHost } from '@/game/photo-mode';
import { applyPhotoFx, dofFor, lookFor, NEUTRAL_FX, photoCaptureFilter } from '@/game/photo-fx';
import { serviceStill } from '@/game/frame-tap';
import { attachDesktopControls } from '@/lib/solar-system/flight-input';
import { createFlightSession } from '@/lib/solar-system/player-ship';

function makeHost(over: Partial<PhotoHost> = {}) {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 0.01, 100);
  camera.position.set(0, 1, 6);
  camera.up.set(0.1, 1, 0).normalize();
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const subject = new THREE.Vector3(0, 0, 0);
  const state = { available: true, frozen: [] as boolean[] };
  const host: PhotoHost = {
    kind: 'flight',
    camera,
    canvas: document.createElement('canvas'),
    available: () => state.available,
    subject: () => subject,
    scale: () => 2,
    freeze: (on) => { state.frozen.push(on); },
    ...over,
  };
  return { host, camera, subject, state };
}

const pose = (c: THREE.PerspectiveCamera) => ({ p: c.position.clone(), q: c.quaternion.clone(), up: c.up.clone(), fov: c.fov });

beforeEach(() => photo.reset());
afterEach(() => { photo.reset(); vi.restoreAllMocks(); });

describe('photo mode state machine', () => {
  it('waits for a scene that can take it, then enters on that scene\'s frame', () => {
    const { host, state } = makeHost();
    photo.register(host);
    state.available = false;
    photo.request();
    expect(photo.frame(host)).toBe(false);
    expect(photoActive()).toBe(false);
    state.available = true;
    expect(photo.frame(host)).toBe(true);
    expect(photoActive()).toBe(true);
    expect(state.frozen).toEqual([true]);
    expect(photo.get().kind).toBe('flight');
  });

  it('a request that no scene takes lapses', () => {
    const { host, state } = makeHost();
    photo.register(host);
    state.available = false;
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    photo.request();
    expect(photo.pending()).toBe(true);
    t += 6500;
    photo.frame(host);
    state.available = true;
    photo.frame(host);
    expect(photoActive()).toBe(false);
  });

  it('opens on exactly the view on screen, and leaving puts the camera back exactly', () => {
    const { host, camera } = makeHost();
    photo.register(host);
    const before = pose(camera);
    expect(photo.enter(host)).toBe(true);
    // The first placed frame is the camera as it was.
    expect(camera.position.distanceTo(before.p)).toBeLessThan(1e-9);
    const fa = new THREE.Vector3(); const fb = new THREE.Vector3(0, 0, -1).applyQuaternion(before.q);
    camera.getWorldDirection(fa);
    expect(fa.dot(fb)).toBeGreaterThan(0.99999);
    photo.orbit(120, -40);
    photo.zoom(1.5);
    photo.set({ fov: 30, roll: 20, filter: 'noir', exposure: 1 });
    photo.frame(host);
    expect(camera.position.distanceTo(before.p)).toBeGreaterThan(0.5);
    expect(camera.fov).toBe(30);
    expect(host.canvas!.style.filter).toContain('grayscale');
    photo.exit();
    expect(photoActive()).toBe(false);
    expect(camera.position.equals(before.p)).toBe(true);
    expect(camera.quaternion.equals(before.q)).toBe(true);
    expect(camera.up.equals(before.up)).toBe(true);
    expect(camera.fov).toBe(before.fov);
    expect(host.canvas!.style.filter).toBe('');
  });

  it('freezes on the way in and lets go on the way out', () => {
    const { host, state } = makeHost();
    photo.register(host);
    photo.enter(host);
    photo.exit();
    expect(state.frozen).toEqual([true, false]);
    // Out again does nothing.
    photo.exit();
    expect(state.frozen).toEqual([true, false]);
  });

  it('keeps the camera within its range: distance, pan, lens and roll', () => {
    const { host, camera, subject } = makeHost();
    photo.register(host);
    photo.enter(host);
    for (let i = 0; i < 50; i++) photo.zoom(2);
    photo.frame(host);
    const d = photo.debug();
    expect(d.distance).toBe(d.maxDistance);
    expect(camera.position.distanceTo(subject)).toBeCloseTo(d.maxDistance, 6);
    for (let i = 0; i < 50; i++) photo.zoom(0.5);
    expect(photo.debug().distance).toBe(photo.debug().minDistance);
    for (let i = 0; i < 50; i++) photo.pan(5, 5, 5);
    expect(photo.debug().pan).toBeLessThanOrEqual(photo.debug().maxPan + 1e-9);
    photo.orbit(0, 1e5);
    expect(photo.debug().pitch).toBeLessThanOrEqual(1.45);
    photo.set({ fov: 500, roll: -500 });
    expect(photo.get().fov).toBe(100);
    expect(photo.get().roll).toBe(-45);
  });

  it('steps back off the subject when the camera was on top of it (the cockpit)', () => {
    const { host, camera, subject } = makeHost();
    camera.position.copy(subject);
    photo.register(host);
    photo.enter(host);
    expect(camera.position.distanceTo(subject)).toBeCloseTo(2, 6);
    photo.exit();
    expect(camera.position.distanceTo(subject)).toBe(0);
  });

  it('refuses a scene that cannot take it, and a scene going away leaves photo mode', () => {
    const { host, state } = makeHost();
    const off = photo.register(host);
    state.available = false;
    expect(photo.enter(host)).toBe(false);
    state.available = true;
    expect(photo.enter(host)).toBe(true);
    off();
    expect(photoActive()).toBe(false);
    expect(state.frozen).toEqual([true, false]);
  });

  it('only the scene that has it is placed', () => {
    const a = makeHost();
    const b = makeHost({ kind: 'surface' });
    photo.register(a.host);
    photo.register(b.host);
    photo.enter(a.host);
    const bBefore = b.camera.position.clone();
    expect(photo.frame(b.host)).toBe(false);
    expect(b.camera.position.equals(bBefore)).toBe(true);
    expect(photo.enter(b.host)).toBe(false);
  });
});

describe('photo mode blocks the flight controls', () => {
  it('keys do nothing, and Esc does not pause, while the ship is held for a photo', () => {
    const session = createFlightSession();
    session.active = true;
    const target = document.createElement('div');
    document.body.appendChild(target);
    const onExit = vi.fn();
    const detach = attachDesktopControls(session, target, onExit);
    const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    const up = (code: string) => window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    key('KeyC');
    expect(session.input.viewToggle).toBe(true);
    session.input.viewToggle = false;
    up('KeyC');
    session.photo = true;
    key('KeyC');
    key('KeyW');
    key('Escape');
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    expect(session.input.viewToggle).toBe(false);
    expect(session.input.thrust).toBe(0);
    expect(session.input.camZoom).toBe(1);
    expect(onExit).not.toHaveBeenCalled();
    detach();
    target.remove();
  });
});

describe('photo look adapter', () => {
  it('maps the state to a filter, a grade and a depth of field', () => {
    expect(photoCaptureFilter(NEUTRAL_FX)).toBe('none');
    const s = { active: true, filter: 'natural' as const, exposure: 0, focus: 1, aperture: 0, subjectDistance: 4 };
    expect(photoCaptureFilter(s)).toBe('none');
    expect(photoCaptureFilter({ ...s, filter: 'noir' })).toContain('grayscale(1)');
    expect(photoCaptureFilter({ ...s, exposure: 1 })).toMatch(/^brightness\(1\.5/);
    expect(dofFor({ ...s, focus: 0.5, aperture: 0.6 })).toMatchObject({ enabled: true, focus: 2, aperture: expect.closeTo(0.012 * 0.6 / 1, 6) });
    expect(dofFor(s).enabled).toBe(false);
    expect(lookFor({ ...s, exposure: 1 }).exposure).toBe(2);
    expect(lookFor(NEUTRAL_FX).exposure).toBe(1);
  });

  it('puts the filter on the scene canvas and takes it off again', () => {
    const canvas = document.createElement('canvas');
    applyPhotoFx({ active: true, filter: 'dream', exposure: 0, focus: 1, aperture: 0, subjectDistance: 1 }, { canvas });
    expect(canvas.style.filter).toContain('hue-rotate');
    applyPhotoFx(NEUTRAL_FX, { canvas });
    expect(canvas.style.filter).toBe('');
    expect(() => applyPhotoFx(NEUTRAL_FX, null)).not.toThrow();
  });
});

describe('capture', () => {
  const fakeCanvas = (blob: Blob | null) => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 32;
    c.toBlob = ((cb: BlobCallback) => cb(blob)) as HTMLCanvasElement['toBlob'];
    return c;
  };

  it('names the file by the time it was taken', () => {
    expect(photoFileName(new Date(2026, 10, 28, 9, 5, 7))).toBe('stellar-20261128-090507.png');
  });

  it('saves the frame as it is when there is no look', async () => {
    const png = new Blob(['x'], { type: 'image/png' });
    const source = fakeCanvas(png);
    const download = vi.fn();
    const out = await savePicture(source, 'none', 'a.png', { download });
    expect(out).toBe(png);
    expect(download).toHaveBeenCalledWith(png, 'a.png');
  });

  it('draws the frame through the look first, at full size', async () => {
    const png = new Blob(['y'], { type: 'image/png' });
    const source = fakeCanvas(null);
    const drawn: { filter: string; w: number; h: number }[] = [];
    const ctx = { filter: 'none', drawImage(this: { filter: string }, _src: unknown) { drawn.push({ filter: this.filter, w: target.width, h: target.height }); } };
    const target = fakeCanvas(png);
    target.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    const download = vi.fn();
    const out = await savePicture(source, 'grayscale(1)', 'b.png', { createCanvas: () => target, download });
    expect(out).toBe(png);
    expect(drawn).toEqual([{ filter: 'grayscale(1)', w: 64, h: 32 }]);
    expect(download).toHaveBeenCalledWith(png, 'b.png');
  });

  it('reports a frame that could not be encoded', async () => {
    const download = vi.fn();
    expect(await savePicture(fakeCanvas(null), 'none', 'c.png', { download })).toBeNull();
    expect(download).not.toHaveBeenCalled();
  });

  it('photo mode captures the next drawn frame', async () => {
    const png = new Blob(['z'], { type: 'image/png' });
    // jsdom has no 2D context or encoder: stand-ins that draw nothing and encode a fixed blob.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ drawImage: () => undefined, filter: 'none' })) as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb: BlobCallback) { cb(png); });
    const created = vi.fn(() => 'blob:x');
    URL.createObjectURL = created;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { host } = makeHost();
    photo.register(host);
    photo.enter(host);
    const done = photo.capture();
    expect(photo.get().saving).toBe(true);
    serviceStill(fakeCanvas(png));
    expect(await done).toBe(true);
    expect(created).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(photo.get().saving).toBe(false);
  });
});
