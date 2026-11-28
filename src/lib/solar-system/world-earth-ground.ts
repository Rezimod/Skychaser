// The ground's own look, past what the vertex colours can carry: the hills
// round Tbilisi and the Caucasus behind them, shaded per pixel from the baked
// grids instead of per vertex. Each terrain grid gets one small texture —
// its normal, its height and how much of it is wild ground and how much of
// that is wood — so a ring drawn 70 m or 3 km a vertex still lights at the
// grid's own resolution. The fragment then decides what it is: dry steppe on
// the sunny low slopes, green on the shaded ones, woods with a canopy you can
// see the crowns in, bare rock where it is too steep for soil, alpine grass
// above the tree line, and snow above the season's snowline except on faces
// too steep to hold it. Cloud shadows drift over it when the forecast has
// cloud.
//
// The rules (`groundTier`, `forestFor`, `natureCode`) are pure and tested.
// `performance` takes none of the shader: its programs are the ones it had.

import * as THREE from 'three';
import { COVER, type HeightGrid } from '@/lib/solar-system/world-earth-data';
import type { QualityLevel } from '@/game/quality';

/** What the ground does on a preset. */
export interface GroundTier {
  /** 0: the vertex colours only. 1: per-pixel classification and normals. 2: adds the fine canopy, rock strata and cloud shadows. */
  detail: 0 | 1 | 2;
  /** Vertex step for the city, valley and Caucasus rings (1 = every grid point). */
  ringStep: { city: number; valley: number; caucasus: number };
  /** Forest impostors on the hills past the walk area's own trees; 0 for none. */
  forestTrees: number;
  /** How far the impostors are drawn, m. */
  forestFar: number;
  /** Detail texture edge, px. */
  noiseSize: number;
}

const TIERS: Record<QualityLevel, GroundTier> = {
  // A phone's frame is already spent: exactly what it drew before.
  performance: { detail: 0, ringStep: { city: 4, valley: 3, caucasus: 3 }, forestTrees: 0, forestFar: 0, noiseSize: 0 },
  balanced: { detail: 1, ringStep: { city: 3, valley: 3, caucasus: 3 }, forestTrees: 24000, forestFar: 4500, noiseSize: 256 },
  high: { detail: 2, ringStep: { city: 2, valley: 2, caucasus: 2 }, forestTrees: 90000, forestFar: 6500, noiseSize: 256 },
  ultra: { detail: 2, ringStep: { city: 2, valley: 2, caucasus: 2 }, forestTrees: 150000, forestFar: 8000, noiseSize: 512 },
};

export function groundTier(level: QualityLevel): GroundTier {
  return TIERS[level];
}

/** Tree line and wood rules for the wild ground with no land cover mapped, 0…1.
 *  Woods from the foothills (~600 m) to the tree line (~2200 m), thicker on
 *  slopes facing north (`north` is the normal's northward part, −nz) where
 *  the soil keeps its water; the low dry plains and gentle sunny slopes are
 *  steppe; cliffs carry none. `noise` (0…1) breaks the edges into patches. */
export function forestFor(h: number, slope: number, north: number, noise: number): number {
  const band = THREE.MathUtils.smoothstep(h, 560, 760) * (1 - THREE.MathUtils.smoothstep(h, 1900, 2300));
  const wet = THREE.MathUtils.clamp(0.35 + north * 1.6 + (slope - 0.12) * 1.2, 0, 1);
  const cliff = 1 - THREE.MathUtils.smoothstep(slope, 0.9, 1.3);
  const v = band * wet * cliff;
  return THREE.MathUtils.clamp((v - 0.35 + (noise - 0.5) * 0.7) * 2.2, 0, 1);
}

/** The texture's alpha: 0 for ground the city covers (keep the land cover's
 *  colour), else 0.2 + 0.8 × the wood's share. */
export function natureCode(cover: number, forest: number): number {
  // Lawns and parks are watered and mown: they keep the land cover's green too.
  if (cover === COVER.building || cover === COVER.road || cover === COVER.plaza || cover === COVER.water || cover === COVER.farmland || cover === COVER.grass) return 0;
  return 0.2 + 0.8 * THREE.MathUtils.clamp(forest, 0, 1);
}

/** A lattice hash, 0…1. */
export function hash2i(ix: number, iy: number, seed = 0): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Tileable value noise on a `period`-cell lattice at (x, y) in cells. */
function vnoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy);
  const m = (v: number) => ((v % period) + period) % period;
  const a = hash2i(m(ix), m(iy), seed); const b = hash2i(m(ix + 1), m(iy), seed);
  const c = hash2i(m(ix), m(iy + 1), seed); const d = hash2i(m(ix + 1), m(iy + 1), seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Four tileable channels, `size`² RGBA bytes: R broad fbm, G mid fbm, B tree
 *  crowns (a cellular field, bright in a crown's middle, dark between), A ridged
 *  fbm for rock. Pure (no DOM), so it is tested. */
export function bakeGroundNoise(size: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const fbm = (x: number, y: number, base: number, oct: number, seed: number, ridged: boolean) => {
    let v = 0; let amp = 0.5; let p = base; let norm = 0;
    for (let o = 0; o < oct; o++) {
      let n = vnoise((x / size) * p, (y / size) * p, p, seed + o * 17);
      if (ridged) n = 1 - Math.abs(n * 2 - 1);
      v += n * amp; norm += amp; amp *= 0.5; p *= 2;
    }
    return v / norm;
  };
  // Crowns: jittered points on a grid of `cells` (whatever the size, so a scale reads the same), distance to the nearest.
  const cells = CROWN_CELLS;
  const cs = size / cells;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4;
    const cx = Math.floor(x / cs); const cy = Math.floor(y / cs);
    let best = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = ((cx + ox) % cells + cells) % cells; const gy = ((cy + oy) % cells + cells) % cells;
      const px = (cx + ox + 0.15 + hash2i(gx, gy, 91) * 0.7) * cs;
      const py = (cy + oy + 0.15 + hash2i(gx, gy, 92) * 0.7) * cs;
      const r = (0.55 + hash2i(gx, gy, 93) * 0.45) * cs;
      const d = Math.hypot(x - px, y - py) / r;
      if (d < best) best = d;
    }
    const crown = Math.max(0, 1 - best * best);
    out[k] = Math.round(fbm(x, y, 4, 5, 1, false) * 255);
    out[k + 1] = Math.round(fbm(x, y, 16, 4, 7, false) * 255);
    out[k + 2] = Math.round(Math.min(1, crown * 1.15) * 255);
    out[k + 3] = Math.round(fbm(x, y, 8, 4, 13, true) * 255);
  }
  return out;
}

/** Crowns across one tile of the noise. */
export const CROWN_CELLS = 32;

export interface GroundBake {
  /** RGBA bytes, n²: normal x and z (×0.5+0.5), height / HEIGHT_SCALE, nature code. */
  data: Uint8Array;
  n: number;
}

export const HEIGHT_SCALE = 6000;

/** One grid's ground texture. `coverOf(i, j)` is the land cover there (−1 for
 *  none mapped). Pure, so it is tested. */
export function bakeGround(g: HeightGrid, coverOf: (i: number, j: number) => number, urbanRadius = 0): GroundBake {
  const n = g.n;
  // Bare ground in among the buildings and streets is the city's, not the hills'.
  const builtUp = (i: number, j: number) => {
    if (urbanRadius <= 0) return false;
    let hits = 0;
    for (let b = -urbanRadius; b <= urbanRadius; b++) for (let a = -urbanRadius; a <= urbanRadius; a++) {
      const c = coverOf(Math.min(n - 1, Math.max(0, i + a)), Math.min(n - 1, Math.max(0, j + b)));
      if (c === COVER.building || c === COVER.road || c === COVER.plaza || c === COVER.water) hits++;
    }
    return hits >= 3;
  };
  const H = g.heights;
  const data = new Uint8Array(n * n * 4);
  const at = (i: number, j: number) => H[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const wild = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * g.cell);
    const dz = (at(i, j + 1) - at(i, j - 1)) / (2 * g.cell);
    const len = Math.hypot(dx, 1, dz);
    const nx = -dx / len; const nz = -dz / len;
    const k = (j * n + i) * 4;
    data[k] = Math.round((nx * 0.5 + 0.5) * 255);
    data[k + 1] = Math.round((nz * 0.5 + 0.5) * 255);
    data[k + 2] = Math.round(THREE.MathUtils.clamp(at(i, j) / HEIGHT_SCALE, 0, 1) * 255);
    const c = coverOf(i, j);
    const h = at(i, j);
    const slope = Math.hypot(dx, dz);
    // Patches a few hundred metres across, whatever the grid's cell.
    const x = -g.size / 2 + i * g.cell; const z = -g.size / 2 + j * g.cell;
    const noise = vnoise(x / 420, z / 420, 1 << 20, 5) * 0.65 + vnoise(x / 130, z / 130, 1 << 20, 6) * 0.35;
    const f = c === COVER.forest ? 1 : c === COVER.scrub ? forestFor(h, slope, -nz, noise) * 0.4 : c < 0 || c === COVER.ground ? forestFor(h, slope, -nz, noise) : 0;
    wild[j * n + i] = c === COVER.ground && builtUp(i, j) ? 0 : c >= 0 ? natureCode(c, f) : natureCode(COVER.ground, f);
  }
  // A 3×3 blur on the code, so the wood's edge is soft — but never across the
  // line between wild and city ground (the 0 stays 0).
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const w = wild[j * n + i];
    let v = 0;
    if (w > 0) {
      let s = 0; let m = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const ii = Math.min(n - 1, Math.max(0, i + a)); const jj = Math.min(n - 1, Math.max(0, j + b));
        const q = wild[jj * n + ii];
        if (q > 0) { s += q; m++; }
      }
      v = Math.max(0.2, s / m);
    }
    data[(j * n + i) * 4 + 3] = Math.round(v * 255);
  }
  return { data, n };
}

/** The forest share in a bake at grid point (i, j), 0…1 (0 also on city ground). */
export function forestShare(b: GroundBake, i: number, j: number): number {
  const a = b.data[(j * b.n + i) * 4 + 3] / 255;
  return a < 0.1 ? 0 : Math.max(0, (a - 0.2) / 0.8);
}

export function groundTexture(b: GroundBake, anisotropy: number): THREE.DataTexture {
  const t = new THREE.DataTexture(b.data, b.n, b.n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

export function noiseTexture(size: number, anisotropy: number): THREE.DataTexture {
  const t = new THREE.DataTexture(bakeGroundNoise(size), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** Shared by every terrain material: the snowline, the season, the drifting cloud. */
export const groundUniforms = {
  uSnowline: { value: 3000 },
  /** 0 summer green … 1 autumn and winter's browns. */
  uSeason: { value: 0 },
  uGroundNoise: { value: null as THREE.Texture | null },
  uCloudCover: { value: 0 },
  uCloudTime: { value: 0 },
  /** The sun's height for the snow's cold shadow side. */
  uGroundSunDir: { value: new THREE.Vector3(0, 1, 0) },
};

const FRAG_HEAD = `
uniform sampler2D uGroundTex;
uniform vec3 uGroundGrid;
uniform sampler2D uGroundNoise;
uniform float uSnowline;
uniform float uSeason;
uniform float uCloudCover;
uniform float uCloudTime;
vec3 gNw; float gNat; float gCloud; float gSnowR;
`;

/** After the vertex colour: read the grid, decide the ground, write its colour and its normal. */
const COLOUR = (detail: number) => `
  {
    vec2 gUv = ( vEarthPos.xz / uGroundGrid.x + uGroundGrid.y + 0.5 ) / uGroundGrid.z;
    vec4 gT = texture2D( uGroundTex, gUv );
    vec2 gXZ = gT.rg * 2.0 - 1.0;
    gNw = vec3( gXZ.x, sqrt( max( 0.02, 1.0 - dot( gXZ, gXZ ) ) ), gXZ.y );
    float gH = gT.b * ${HEIGHT_SCALE.toFixed(1)};
    gNat = smoothstep( 0.08, 0.18, gT.a );
    float gForest = clamp( ( gT.a - 0.2 ) / 0.8, 0.0, 1.0 );
    float gDist = length( vEarthPos - cameraPosition );
    vec4 gN2 = texture2D( uGroundNoise, vEarthPos.xz / 410.0 + 0.37 );
    ${detail >= 2 ? `
    vec4 gN1 = texture2D( uGroundNoise, vEarthPos.xz / 2900.0 );
    vec4 gN3 = texture2D( uGroundNoise, vEarthPos.xz / 330.0 + 0.71 );` : `
    // Balanced (a flagship phone): one noise read, its channels standing in for the other scales.
    vec4 gN1 = gN2.gbar;
    vec4 gN3 = gN2.argb;`}
    float gSlope = length( gNw.xz ) / max( gNw.y, 0.05 );
    float gNorth = -gNw.z;
    // ── Wild ground ──
    // Steppe: dry grass on the sunny slopes and the plain, greener where the slope faces north;
    // the hills round Tbilisi are mostly shiblyak, a low scrub of hawthorn and jasmine, in dark patches.
    float gWet = clamp( 0.45 + gNorth * 0.9 + ( gN1.r - 0.5 ) * 0.9, 0.0, 1.0 );
    vec3 gDry = mix( vec3( 0.19, 0.155, 0.09 ), vec3( 0.235, 0.19, 0.11 ), gN2.g );
    vec3 gGreen = mix( vec3( 0.1, 0.125, 0.055 ), vec3( 0.14, 0.15, 0.07 ), gN2.g );
    vec3 gGrass = mix( gDry, mix( gGreen, gDry * 0.9, uSeason * 0.5 ), gWet );
    float gScrubbed = clamp( 0.25 + gSlope * 0.9 + ( gN1.g - 0.5 ) * 1.2, 0.0, 0.85 ) * ( 1.0 - smoothstep( 1500.0, 2100.0, gH ) );
    // Up close, bushes; far off, only their share of the ground, or the threshold paints blotches.
    float gBush = mix( smoothstep( 1.0 - gScrubbed, 1.15 - gScrubbed, gN3.b * 0.7 + gN2.r * 0.45 ), gScrubbed * ( 0.5 + 0.5 * gN2.r ), smoothstep( 900.0, 3500.0, gDist ) );
    gGrass = mix( gGrass, mix( vec3( 0.075, 0.08, 0.042 ), vec3( 0.11, 0.08, 0.05 ), uSeason * 0.6 ), gBush * 0.85 );
    // Gullies and spurs: the ridged noise darkens the folds.
    gGrass *= 0.8 + 0.32 * gN2.a;
    // Woods: oak, hornbeam and beech, rust and grey-brown in autumn, with darker pines.
    vec3 gLeaf = mix( vec3( 0.06, 0.085, 0.04 ), mix( vec3( 0.13, 0.085, 0.05 ), vec3( 0.1, 0.085, 0.07 ), gN3.g ), uSeason * smoothstep( 0.25, 0.7, gN2.r ) );
    gLeaf = mix( gLeaf, vec3( 0.04, 0.06, 0.037 ), smoothstep( 0.6, 0.8, gN1.g ) * 0.8 );
    float gCrown = 1.0;
    ${detail >= 2 ? `
    // The crowns, fading to their average before they shimmer.
    float gFine = mix( gN3.b, 0.45, smoothstep( 1500.0, 5000.0, gDist ) );
    gCrown = 0.55 + 0.9 * gFine;` : ''}
    vec3 gWood = gLeaf * gCrown * ( 0.85 + 0.3 * gN2.b );
    vec3 gWild = mix( gGrass, gWood, smoothstep( 0.15, 0.55, gForest + ( gN2.a - 0.5 ) * 0.35 ) );
    // Above the tree line: tawny alpine meadow.
    gWild = mix( gWild, mix( vec3( 0.25, 0.22, 0.12 ), vec3( 0.2, 0.2, 0.1 ), gN2.g ), smoothstep( 2050.0, 2400.0, gH + ( gN1.a - 0.5 ) * 300.0 ) );
    // Rock where it is too steep for soil, and high up where nothing grows.
    float gRock = smoothstep( 0.75, 1.15, gSlope + ( gN2.a - 0.5 ) * 0.4 ) + smoothstep( 3000.0, 3400.0, gH + ( gN1.r - 0.5 ) * 500.0 );
    vec3 gStone = mix( vec3( 0.21, 0.2, 0.19 ), vec3( 0.34, 0.31, 0.28 ), gN2.a );
    ${detail >= 2 ? `gStone *= 0.82 + 0.3 * fract( gH / 37.0 + gN2.r * 2.0 ) * ( 1.0 - smoothstep( 800.0, 3000.0, gDist ) );` : ''}
    gWild = mix( gWild, gStone, clamp( gRock, 0.0, 1.0 ) );
    // Snow: above the snowline, wind-patchy at its edge, gone from faces too steep to hold it.
    float gSnow = smoothstep( uSnowline - 120.0, uSnowline + 160.0, gH + ( gN1.a - 0.5 ) * 520.0 + ( gN2.r - 0.5 ) * 180.0 + gNorth * 140.0 );
    gSnow *= 1.0 - smoothstep( 1.0, 1.55, gSlope + ( gN2.a - 0.5 ) * 0.5 );
    gWild = mix( gWild, vec3( 0.86, 0.89, 0.94 ), gSnow );
    #ifdef USE_MAP
      // The walk area's grain, on the wild ground too.
      gWild *= clamp( diffuseColor.rgb / max( vColor.rgb, vec3( 1e-3 ) ), 0.5, 1.5 ) * 1.12;
    #endif
    // ── The city's ground keeps its land cover, broken up a little. ──
    vec3 gCity = diffuseColor.rgb * ( 0.9 + 0.2 * gN2.g );
    diffuseColor.rgb = mix( gCity, gWild, gNat );
    gSnowR = gSnow * gNat;
    ${detail >= 2 ? `
    // Cloud shadows, drifting from the west, only when there is cloud to throw them.
    vec4 gC = texture2D( uGroundNoise, ( vEarthPos.xz + vec2( uCloudTime * 9.0, uCloudTime * 2.5 ) ) / 5200.0 + 0.13 );
    gCloud = 1.0 - smoothstep( 1.0 - uCloudCover, 1.18 - uCloudCover, gC.r * 0.7 + gC.g * 0.3 ) * clamp( uCloudCover * 1.6, 0.0, 0.85 );` : 'gCloud = 1.0;'}
  }
`;

/** After three's normal: the grid's own, wherever it is wild ground (the walk area's mesh has its own already). */
const NORMAL = (useGridNormal: boolean) => useGridNormal ? `
  normal = normalize( mix( normal, ( viewMatrix * vec4( gNw, 0.0 ) ).xyz, 0.85 ) );
` : '';

const LIGHT = `
  reflectedLight.directDiffuse *= gCloud;
  reflectedLight.directSpecular *= gCloud;
`;

/** Patch a terrain shader (after the haze, whose vEarthPos it reads). */
export function injectGround(shader: THREE.WebGLProgramParametersWithUniforms, tex: THREE.Texture, grid: HeightGrid, detail: number, useGridNormal: boolean) {
  Object.assign(shader.uniforms, groundUniforms);
  shader.uniforms.uGroundTex = { value: tex };
  shader.uniforms.uGroundGrid = { value: new THREE.Vector3(grid.cell, (grid.n - 1) / 2, grid.n) };
  shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR(detail)}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 0.62, gSnowR );')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL(useGridNormal)}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
}

/** Linear 0…1: how far into autumn and winter the vegetation is, for a date. */
export function seasonFor(date: Date): number {
  const m = date.getUTCMonth() + date.getUTCDate() / 31;
  // Green May–July, turning in September, brown November–March.
  return 0.5 - 0.5 * Math.cos(((m - 6) / 12) * Math.PI * 2);
}

/** Leaf clumps on the walk area's trees: the crown noise projected three ways
 *  onto the crown, fading to its mean before it can shimmer. Balanced and up. */
export function injectFoliage(shader: THREE.WebGLProgramParametersWithUniforms, triplanar: boolean) {
  shader.uniforms.uGroundNoise = groundUniforms.uGroundNoise;
  shader.fragmentShader = (triplanar ? '#define FOLIAGE_TRIPLANAR\n' : '') + 'uniform sampler2D uGroundNoise;\n' + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
    {
      vec3 fW = abs( normalize( ( vec4( vNormal, 0.0 ) * viewMatrix ).xyz ) );
      vec3 fP = vEarthPos * 0.11;
      #ifdef FOLIAGE_TRIPLANAR
        float fLeaf = ( texture2D( uGroundNoise, fP.xz ).b * fW.y + texture2D( uGroundNoise, fP.xy + 0.31 ).b * fW.z + texture2D( uGroundNoise, fP.zy + 0.67 ).b * fW.x ) / ( fW.x + fW.y + fW.z );
      #else
        float fLeaf = texture2D( uGroundNoise, fP.xz + fP.y * 0.7 ).b;
      #endif
      fLeaf = mix( fLeaf, 0.5, smoothstep( 60.0, 260.0, length( vEarthPos - cameraPosition ) ) );
      diffuseColor.rgb *= 0.6 + 0.8 * fLeaf;
    }`);
}
