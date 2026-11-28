// The ground round Tbilisi and the woods on its hills: what each preset
// builds, the wood and snow rules, the ground bake from the real grids, the
// trees standing on the ring's own triangles.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { COVER, parseTerrain, type HeightGrid } from '@/lib/solar-system/world-earth-data';
import {
  bakeGround, bakeGroundNoise, forestFor, forestShare, groundTier, natureCode, seasonFor, HEIGHT_SCALE,
} from '@/lib/solar-system/world-earth-ground';
import { ATLAS_H, ATLAS_W, bakeTreeAtlas, scatterForest } from '@/lib/solar-system/world-earth-forest';
import { latticeHeight, snowline } from '@/lib/solar-system/world-earth-terrain';
import { QUALITY_LEVELS } from '@/game/quality';

describe('the ground per preset', () => {
  it('performance builds exactly what it did: no shader detail, no woods, the old ring steps', () => {
    const t = groundTier('performance');
    expect(t.detail).toBe(0);
    expect(t.forestTrees).toBe(0);
    expect(t.ringStep).toEqual({ city: 4, valley: 3, caucasus: 3 });
  });

  it('spends more as the preset climbs, and never more than a desktop can draw', () => {
    let last = groundTier('performance');
    for (const level of QUALITY_LEVELS.slice(1)) {
      const t = groundTier(level);
      expect(t.detail).toBeGreaterThanOrEqual(last.detail);
      expect(t.forestTrees).toBeGreaterThan(last.forestTrees);
      expect(t.ringStep.city).toBeLessThanOrEqual(last.ringStep.city);
      // Two triangles a card: the woods stay under a third of a million triangles even on ultra.
      expect(t.forestTrees * 2).toBeLessThanOrEqual(320000);
      last = t;
    }
    // A flagship phone runs balanced: nothing finer than the rings it had.
    expect(groundTier('balanced').ringStep).toEqual({ city: 3, valley: 3, caucasus: 3 });
  });
});

describe('the wood and snow rules', () => {
  it('woods grow in the foothills, not on the plain, above the tree line or on cliffs', () => {
    expect(forestFor(900, 0.35, 0.5, 0.5)).toBeGreaterThan(0.6);
    expect(forestFor(420, 0.35, 0.5, 0.5)).toBe(0);
    expect(forestFor(2600, 0.35, 0.5, 0.5)).toBe(0);
    expect(forestFor(900, 1.6, 0.5, 0.5)).toBe(0);
  });

  it('the shaded north face of a hill is wooded more than the sunny south face', () => {
    expect(forestFor(800, 0.3, 0.4, 0.5)).toBeGreaterThan(forestFor(800, 0.3, -0.4, 0.5));
  });

  it('the city keeps its own ground; wild ground carries its wood share', () => {
    expect(natureCode(COVER.building, 1)).toBe(0);
    expect(natureCode(COVER.road, 1)).toBe(0);
    expect(natureCode(COVER.water, 0)).toBe(0);
    expect(natureCode(COVER.grass, 0)).toBe(0);
    expect(natureCode(COVER.scrub, 0)).toBeCloseTo(0.2);
    expect(natureCode(COVER.forest, 1)).toBeCloseTo(1);
  });

  it('the season turns brown in autumn and green in early summer', () => {
    expect(seasonFor(new Date('2026-06-20T12:00:00Z'))).toBeLessThan(0.1);
    expect(seasonFor(new Date('2026-11-28T12:00:00Z'))).toBeGreaterThan(0.8);
    expect(snowline(new Date('2026-02-01T00:00:00Z'))).toBeLessThan(snowline(new Date('2026-08-25T00:00:00Z')));
    // Late November: the first winter snow down to about 1800 m; August's firn line near 3700 m.
    expect(snowline(new Date('2026-11-28T00:00:00Z'))).toBeGreaterThan(1600);
    expect(snowline(new Date('2026-11-28T00:00:00Z'))).toBeLessThan(2100);
    expect(snowline(new Date('2026-08-15T00:00:00Z'))).toBeGreaterThan(3500);
    // Continuous across the new year.
    expect(Math.abs(snowline(new Date('2026-12-31T23:00:00Z')) - snowline(new Date('2027-01-01T01:00:00Z')))).toBeLessThan(10);
  });
});

describe('the bakes', () => {
  let grids: HeightGrid[];
  beforeAll(() => {
    const b = readFileSync(path.resolve(__dirname, '../../public/explore/tbilisi/terrain.bin'));
    grids = parseTerrain(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  });

  it('the noise tiles: its first and last columns meet', () => {
    const s = 64;
    const d = bakeGroundNoise(s);
    expect(d.length).toBe(s * s * 4);
    let seam = 0; let inner = 0;
    for (let y = 0; y < s; y++) {
      seam += Math.abs(d[(y * s) * 4] - d[(y * s + s - 1) * 4]);
      inner += Math.abs(d[(y * s + 20) * 4] - d[(y * s + 40) * 4]);
    }
    expect(seam).toBeLessThan(inner);
  });

  it('the city grid bakes Mtatsminda wooded and the river city not', () => {
    const city = grids[1];
    const b = bakeGround(city, (i, j) => city.cover[j * city.n + i], 1);
    const at = (x: number, z: number) => {
      const i = Math.round((x + city.size / 2) / city.cell); const j = Math.round((z + city.size / 2) / city.cell);
      return { i, j, k: (j * city.n + i) * 4 };
    };
    // The east face of Mtatsminda, under the TV tower.
    let wood = 0; let n = 0;
    for (let dx = -300; dx <= 300; dx += 60) for (let dz = -300; dz <= 300; dz += 60) {
      const { i, j } = at(-1750 + dx, -150 + dz);
      wood += forestShare(b, i, j); n++;
    }
    expect(wood / n).toBeGreaterThan(0.25);
    // The pad, in a park in the middle of town: not a forest.
    const pad = at(0, 0);
    expect(forestShare(b, pad.i, pad.j)).toBeLessThan(0.5);
    // Heights and normals decode.
    expect(Math.abs(b.data[pad.k + 2] / 255 * HEIGHT_SCALE - city.heights[pad.j * city.n + pad.i])).toBeLessThan(HEIGHT_SCALE / 255);
    const nx = b.data[pad.k] / 255 * 2 - 1; const nz = b.data[pad.k + 1] / 255 * 2 - 1;
    expect(Math.hypot(nx, nz)).toBeLessThan(0.5);
  });

  it('the Caucasus bake holds the high peaks and woods only below the tree line', () => {
    const g = grids[3];
    const b = bakeGround(g, (i, j) => (g.cover[j * g.n + i] === COVER.water ? COVER.water : -1));
    let highWood = 0; let high = 0;
    for (let k = 0; k < g.n * g.n; k++) {
      if (g.heights[k] > 3000) { high++; if (b.data[k * 4 + 3] / 255 > 0.5) highWood++; }
    }
    expect(high).toBeGreaterThan(100);
    expect(highWood / high).toBeLessThan(0.05);
  });

  it('a ring\'s height is its own triangles: exact at its vertices, linear between', () => {
    const g = grids[1];
    for (const step of [1, 3, 4]) {
      const x = -g.size / 2 + 40 * step * g.cell; const z = -g.size / 2 + 57 * step * g.cell;
      expect(latticeHeight(g, step, x, z)).toBeCloseTo(g.heights[57 * step * g.n + 40 * step], 3);
      const mid = latticeHeight(g, step, x + step * g.cell * 0.5, z);
      const a = g.heights[57 * step * g.n + 40 * step]; const c = g.heights[57 * step * g.n + 41 * step];
      expect(mid).toBeCloseTo((a + c) / 2, 3);
    }
  });

  it('scatters the wood\'s trees to the budget, deterministically, out of the excluded square', () => {
    const city = grids[1];
    const b = bakeGround(city, (i, j) => city.cover[j * city.n + i], 1);
    const opts = { count: 20000, exclude: (x: number, z: number) => Math.abs(x) < 1800 && Math.abs(z) < 1800, groundAt: (x: number, z: number) => latticeHeight(city, 3, x, z), season: 0.9 };
    const s = scatterForest(city, b, opts);
    expect(s.count).toBeGreaterThan(15000);
    expect(s.count).toBeLessThanOrEqual(20000);
    for (let k = 0; k < s.count; k += 97) {
      const x = s.trees[k * 4]; const z = s.trees[k * 4 + 2];
      expect(Math.abs(x) >= 1800 || Math.abs(z) >= 1800).toBe(true);
      expect(Math.abs(s.trees[k * 4 + 1] - (latticeHeight(city, 3, x, z) - 1.2))).toBeLessThan(1e-3);
      expect(s.trees[k * 4 + 3]).toBeGreaterThan(8);
      expect([0, 1, 2, 3]).toContain(s.variants[k]);
    }
    const again = scatterForest(city, b, opts);
    expect(Array.from(again.trees.subarray(0, 400))).toEqual(Array.from(s.trees.subarray(0, 400)));
  });

  it('the tree cards have a solid crown and clear air round it', () => {
    const a = bakeTreeAtlas();
    const alpha = (x: number, y: number) => a[(y * ATLAS_W + x) * 4 + 3];
    const cw = ATLAS_W / 4;
    for (let card = 0; card < 4; card++) {
      expect(alpha(card * cw + cw / 2, Math.round(ATLAS_H * 0.55))).toBe(255);
      expect(alpha(card * cw + 1, ATLAS_H - 1)).toBe(0);
    }
  });
});
