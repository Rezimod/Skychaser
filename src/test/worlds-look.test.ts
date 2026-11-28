import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { qualityProfile, QUALITY_LEVELS } from '@/game/quality';
import { paintSpaceSky, spaceSkyFeatures, spaceSkySize } from '@/lib/solar-system/space-sky-paint';
import { makeSpaceSky, spaceSkyPaintCount, spaceSkyPixels } from '@/lib/solar-system/space-sky';
import { MOTES, makeAirMotes, moteCount } from '@/lib/solar-system/world-air-motes';
import { cometWait, makeSkyComet } from '@/lib/solar-system/sky-comet';
import { streetSheen } from '@/lib/solar-system/world-earth-streets';
import { galacticBasis, skyFrame } from '@/lib/solar-system/moon-sky';

describe('the painted deep sky', () => {
  it('is never drawn on performance, and never over 1024 wide', () => {
    expect(spaceSkySize('performance', false)).toBeNull();
    expect(spaceSkySize('ultra', true)).toBeNull();
    expect(spaceSkySize('balanced', false)).toEqual([512, 256]);
    for (const level of QUALITY_LEVELS) {
      const size = spaceSkySize(level, qualityProfile(level).lite);
      if (size) expect(size[0]).toBeLessThanOrEqual(1024);
    }
  });

  it('paints the size asked, the same for the same seed, the core brighter than the poles', () => {
    const a = paintSpaceSky({ width: 128, height: 64, seed: 7 });
    const b = paintSpaceSky({ width: 128, height: 64, seed: 7 });
    expect(a.length).toBe(128 * 64 * 4);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
    const at = (i: number, j: number) => a[(j * 128 + i) * 4] + a[(j * 128 + i) * 4 + 1] + a[(j * 128 + i) * 4 + 2];
    expect(at(64, 32)).toBeGreaterThan(at(64, 2) + 100);
    // Opaque and finite everywhere.
    for (let i = 3; i < a.length; i += 4) expect(a[i]).toBe(255);
  });

  it('keeps its galaxies off the plane, where the dust lets them through', () => {
    for (const g of spaceSkyFeatures(7).galaxies) expect(Math.abs(g.dir[1])).toBeGreaterThan(0.25);
  });

  it('is painted once per page per size, however often the scene is rebuilt', async () => {
    const before = spaceSkyPaintCount();
    const p1 = spaceSkyPixels(64, 32);
    const p2 = spaceSkyPixels(64, 32);
    expect(p1).toBe(p2);
    expect(spaceSkyPaintCount()).toBe(before + 1);
    for (let i = 0; i < 3; i++) {
      const sky = makeSpaceSky([64, 32]);
      await sky.ready;
      expect(sky.mesh.visible).toBe(true);
      sky.setFade(0);
      expect(sky.mesh.visible).toBe(false);
      sky.dispose();
    }
    expect(spaceSkyPaintCount()).toBe(before + 1);
  });
});

describe('the air motes', () => {
  it('are none on performance and scale with prop density above it', () => {
    expect(moteCount(MOTES.mars, true, 1)).toBe(0);
    expect(moteCount(undefined, false, 1)).toBe(0);
    const p = qualityProfile;
    expect(moteCount(MOTES.mars, p('balanced').lite, p('balanced').propDensity)).toBe(1600);
    expect(moteCount(MOTES.mars, p('ultra').lite, p('ultra').propDensity)).toBe(2560);
    expect(MOTES.earth).toBeUndefined();
  });

  it('build one points draw and allocate nothing per frame', () => {
    const m = makeAirMotes(MOTES.proximaB!, 200, new THREE.Vector3(0, 1, 0));
    const pos = m.points.geometry.getAttribute('position');
    expect(pos.count).toBe(200);
    m.update(0.016, 2);
    expect(m.points.geometry.getAttribute('position')).toBe(pos);
    m.dispose();
  });
});

describe('the comet', () => {
  it('comes soon on a first visit, then minutes apart', () => {
    expect(cometWait(true, 1)).toBeLessThanOrEqual(45);
    expect(cometWait(false, 0)).toBeGreaterThanOrEqual(150);
  });

  it('points its tail away from the star', () => {
    const c = makeSkyComet(1000, 3);
    const star = new THREE.Vector3(1, 0.2, 0).normalize();
    for (let i = 0; i < 60 * 50 && !c.mesh.visible; i++) c.update(1 / 60, star, 1);
    for (let i = 0; i < 60 * 10; i++) c.update(1 / 60, star, 1);
    expect(c.mesh.visible).toBe(true);
    const tail = new THREE.Vector3(1, 0, 0).applyQuaternion(c.mesh.quaternion);
    const head = c.mesh.position.clone().normalize();
    // Away from the star, as seen on the sky at the head.
    const toStar = star.clone().addScaledVector(head, -star.dot(head));
    expect(tail.dot(toStar)).toBeLessThan(0);
    c.dispose();
  });
});

describe('the streets', () => {
  it('only vary their roughness above performance, and only hold puddles on ultra', () => {
    expect(streetSheen(qualityProfile('performance'))).toBe(0);
    expect(streetSheen(qualityProfile('balanced'))).toBe(1);
    expect(streetSheen(qualityProfile('high'))).toBe(1);
    expect(streetSheen(qualityProfile('ultra'))).toBe(2);
  });
});

describe('the Moon sky', () => {
  it('turns the painted sky by a proper rotation, so its sphere is not turned inside out', () => {
    const m = galacticBasis(skyFrame(new Date('2026-06-01T00:00:00Z')));
    expect(m.determinant()).toBeCloseTo(1, 4);
    const x = new THREE.Vector3(); const y = new THREE.Vector3(); const z = new THREE.Vector3();
    m.extractBasis(x, y, z);
    expect(x.dot(y)).toBeCloseTo(0, 5);
    expect(y.dot(z)).toBeCloseTo(0, 5);
  });
});
