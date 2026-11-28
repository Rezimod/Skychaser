// The deep sky behind the flight scene, painted once into a small
// equirectangular image: the Milky Way's diffuse light (a warm core, bluer
// star clouds along the disc), the dust that cuts it (a long rift down the
// middle and smaller lanes off it, reddening what they do not hide),
// emission and reflection nebulae in their own colours, and a handful of
// distant galaxies. The resolved stars stay points (SolarSystemCanvas); this
// is only what a long exposure adds behind them.
//
// Pure and free of three and of the DOM, so it runs in a worker
// (space-sky.worker.ts) and is tested. Every field is sampled on the unit
// sphere, so nothing seams at the wrap or pinches at the poles. The frame is
// the band's own: latitude 0 is the galactic plane, the core is toward +x.

export interface SpaceSkyRequest { width: number; height: number; seed: number }

/** Edge sizes by preset: `null` keeps the old textured ribbon. */
export function spaceSkySize(level: 'performance' | 'balanced' | 'high' | 'ultra', lite: boolean): [number, number] | null {
  if (lite || level === 'performance') return null;
  return level === 'balanced' ? [512, 256] : [1024, 512];
}

const hash3 = (x: number, y: number, z: number, s: number) => {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(s, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

function noise3(x: number, y: number, z: number, s: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
  let fx = x - ix; let fy = y - iy; let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = hash3(ix, iy, iz, s); const b = hash3(ix + 1, iy, iz, s);
  const c = hash3(ix, iy + 1, iz, s); const d = hash3(ix + 1, iy + 1, iz, s);
  const e = hash3(ix, iy, iz + 1, s); const f = hash3(ix + 1, iy, iz + 1, s);
  const g = hash3(ix, iy + 1, iz + 1, s); const h = hash3(ix + 1, iy + 1, iz + 1, s);
  const x1 = a + (b - a) * fx; const x2 = c + (d - c) * fx;
  const x3 = e + (f - e) * fx; const x4 = g + (h - g) * fx;
  const y1 = x1 + (x2 - x1) * fy; const y2 = x3 + (x4 - x3) * fy;
  return y1 + (y2 - y1) * fz;
}

function fbm3(x: number, y: number, z: number, oct: number, s: number): number {
  let sum = 0; let amp = 0.5; let f = 1; let norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += amp * noise3(x * f, y * f, z * f, s + o * 17);
    norm += amp; f *= 2.07; amp *= 0.5;
  }
  return sum / norm;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A seeded generator, so the same seed is the same sky on every visit. */
function rng(seed: number) {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

type V3 = [number, number, number];
const fromLonLat = (lon: number, lat: number): V3 => [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];

interface Blob { dir: V3; radius: number; color: V3; gain: number; seed: number }
interface Galaxy { dir: V3; size: number; axis: number; tilt: number; gain: number; warm: number }

/** The sky's fixed features for a seed: nebulae and galaxies, where and how big. */
export function spaceSkyFeatures(seed: number): { nebulae: Blob[]; galaxies: Galaxy[] } {
  const r = rng(seed);
  // Emission (Hα pink-red), oxygen teal, reflection blue, and one big faint
  // magenta loop far off the plane: the colours a long exposure finds.
  const palette: V3[] = [[1, 0.32, 0.42], [1, 0.42, 0.5], [0.3, 0.85, 0.82], [0.42, 0.6, 1], [0.85, 0.35, 0.9], [1, 0.55, 0.35]];
  const nebulae: Blob[] = [];
  for (let i = 0; i < 9; i++) {
    const near = i < 6;
    const lon = r() * Math.PI * 2;
    const lat = near ? (r() - 0.5) * 0.22 : (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.6);
    nebulae.push({
      dir: fromLonLat(lon, lat),
      radius: near ? 0.07 + r() * 0.1 : 0.2 + r() * 0.2,
      color: palette[i % palette.length],
      gain: near ? 0.7 + r() * 0.5 : 0.22 + r() * 0.15,
      seed: 100 + i * 31,
    });
  }
  const galaxies: Galaxy[] = [];
  for (let i = 0; i < 7; i++) {
    const lon = r() * Math.PI * 2;
    // Off the plane, where the dust lets the eye out of our own galaxy.
    const lat = (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.9);
    galaxies.push({
      dir: fromLonLat(lon, lat),
      size: i === 0 ? 0.05 : 0.008 + r() * 0.016,
      axis: 0.2 + r() * 0.6,
      tilt: r() * Math.PI,
      gain: i === 0 ? 0.9 : 0.6 + r() * 0.5,
      warm: r(),
    });
  }
  return { nebulae, galaxies };
}

/** RGBA, sRGB-ish 8 bit, row 0 at the north (+y) pole, longitude 0 (the core) at u = 0.5. */
export function paintSpaceSky({ width: W, height: H, seed }: SpaceSkyRequest): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  const { nebulae, galaxies } = spaceSkyFeatures(seed);
  const detail = W >= 1024 ? 6 : 5;
  const dither = rng(seed ^ 0x5bd1e995);
  // Galaxy frames: two tangents per galaxy, to measure the ellipse in.
  const gFrames = galaxies.map((g) => {
    const [x, y, z] = g.dir;
    let t1: V3 = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y];
    const l1 = Math.hypot(...t1); t1 = [t1[0] / l1, t1[1] / l1, t1[2] / l1];
    const t2: V3 = [y * t1[2] - z * t1[1], z * t1[0] - x * t1[2], x * t1[1] - y * t1[0]];
    const c = Math.cos(g.tilt); const s = Math.sin(g.tilt);
    const a: V3 = [t1[0] * c + t2[0] * s, t1[1] * c + t2[1] * s, t1[2] * c + t2[2] * s];
    const b: V3 = [t2[0] * c - t1[0] * s, t2[1] * c - t1[1] * s, t2[2] * c - t1[2] * s];
    return { a, b };
  });
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI;
    const cl = Math.cos(lat); const y = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const lon = ((i + 0.5) / W - 0.5) * Math.PI * 2;
      const x = cl * Math.cos(lon); const z = cl * Math.sin(lon);
      // Angle from the core along the plane, −π…π.
      const dl = Math.abs(lon);
      // The disc thickens toward the core (the bulge) and thins outward.
      const width = 0.07 + 0.11 * Math.exp(-dl * dl * 1.4);
      const band = Math.exp(-(lat * lat) / (width * width));
      const halo = Math.exp(-(lat * lat) / (0.3 * 0.3)) * 0.035;
      const core = Math.exp(-(dl * dl) / 0.09 - (lat * lat) / 0.012);
      const along = 0.5 + 0.5 * Math.exp(-dl * dl * 0.55);
      // Star clouds: the band is lumpy at every scale.
      const big = fbm3(x * 1.6, y * 1.6, z * 1.6, 3, seed + 2);
      const clouds = fbm3(x * 7, y * 7, z * 7, detail, seed);
      const lumps = (0.25 + 1.5 * smooth(0.3, 0.8, clouds)) * (0.45 + 1.1 * smooth(0.35, 0.7, big));
      let light = (band * along * lumps + halo) * 0.42 + core * 0.8;
      // Dust: the great rift a little off the plane, and lanes off it.
      const wx = x + 0.25 * fbm3(x * 3 + 7, y * 3, z * 3, 3, seed + 5);
      // Ridged: dust lies in filaments, not blobs.
      const lanes = 1 - Math.abs(2 * fbm3(wx * 10, y * 10 + 3, z * 10, detail, seed + 11) - 1);
      const wob = fbm3(x * 4, y * 4, z * 4 + 9, 3, seed + 13) - 0.5;
      const rift = Math.exp(-((lat - 0.01 - 0.05 * wob) ** 2) / 0.0009) * smooth(2.4, 0.3, dl);
      const dust = Math.min(1, smooth(0.8, 0.95, lanes) * Math.min(1, band * 1.6) + rift * (0.35 + 0.65 * smooth(0.5, 0.85, lanes)));
      light *= 1 - 0.88 * dust;
      // Colour: the core and the dust edges warm, the far disc blue-white.
      const warm = Math.min(1, core * 1.6 + dust * 0.5 + Math.exp(-dl * dl * 1.2) * 0.35);
      let r = light * (0.78 + 0.27 * warm);
      let g = light * (0.82 + 0.02 * warm);
      let b = light * (1.0 - 0.38 * warm);
      // Nebulae: a domain-warped cloud inside a soft circle, its own colour.
      for (const n of nebulae) {
        const d = x * n.dir[0] + y * n.dir[1] + z * n.dir[2];
        if (d < Math.cos(n.radius * 1.3)) continue;
        const k = 2.5 / n.radius;
        const q = fbm3(x * k + 1.3, y * k, z * k - 2.1, detail - 1, n.seed);
        // The edge is torn by the same warp, so no nebula is a disc.
        const ang = Math.acos(Math.min(1, d)) / n.radius + (q - 0.5) * 0.9;
        const fall = smooth(1.0, 0.1, ang);
        const fil = smooth(0.35, 0.8, fbm3(x * k * 1.4 + q * 2.6, y * k * 1.4 - q * 1.9, z * k * 1.4, detail - 1, n.seed + 3));
        const a = fil * fall * n.gain * (1 - 0.7 * dust);
        r += n.color[0] * a * 0.5; g += n.color[1] * a * 0.5; b += n.color[2] * a * 0.5;
      }
      // Galaxies: a bright core and a fainter disc, as an ellipse on the sky.
      for (let gi = 0; gi < galaxies.length; gi++) {
        const gal = galaxies[gi];
        const d = x * gal.dir[0] + y * gal.dir[1] + z * gal.dir[2];
        if (d < Math.cos(gal.size * 3)) continue;
        const { a, b: bb } = gFrames[gi];
        const u = (x * a[0] + y * a[1] + z * a[2]) / gal.size;
        const v = (x * bb[0] + y * bb[1] + z * bb[2]) / (gal.size * gal.axis);
        const rr = u * u + v * v;
        const lum = (Math.exp(-rr * 2.2) * 0.55 + Math.exp(-rr * 30) * 0.9) * gal.gain;
        r += lum * (0.95 + 0.1 * gal.warm); g += lum * (0.88 + 0.04 * gal.warm); b += lum * (0.95 - 0.3 * gal.warm);
      }
      // Linear to a gamma-ish 8 bit, with a little dither so the faint glow never bands.
      const o = (j * W + i) * 4;
      const n = (dither() - 0.5) * 1.5;
      out[o] = Math.sqrt(Math.min(1, r)) * 255 + n;
      out[o + 1] = Math.sqrt(Math.min(1, g)) * 255 + n;
      out[o + 2] = Math.sqrt(Math.min(1, b)) * 255 + n;
      out[o + 3] = 255;
    }
  }
  return out;
}
