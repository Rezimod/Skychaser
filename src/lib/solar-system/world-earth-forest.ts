// The woods on the hills round Tbilisi — Mtatsminda, the ridges over Vake
// and Sololaki, the slopes across the river — past where the walk area plants
// its own trees: one draw of camera-facing cards, a crown each, scattered
// over the city grid where the ground bake says there is wood. They stand on
// the ring's own triangles, fade out with distance in the vertex shader (a
// card past the far edge collapses to nothing and costs no pixels), and take
// the air like everything else.
//
// `scatterForest` is pure and tested. Balanced and up only: `performance`
// builds none of it.

import * as THREE from 'three';
import type { HeightGrid } from '@/lib/solar-system/world-earth-data';
import { forestShare, hash2i, type GroundBake } from '@/lib/solar-system/world-earth-ground';
import { withHaze } from '@/lib/solar-system/world-earth-haze';

export interface ForestHandle {
  mesh: THREE.Mesh;
  count: number;
  dispose: () => void;
}

export interface ForestScatter {
  /** x, y, z of the foot, height — four floats a tree. */
  trees: Float32Array;
  /** Linear RGB, three a tree. */
  colours: Float32Array;
  /** Card in the atlas, 0…3 (0, 1 broadleaf; 2, 3 pine). */
  variants: Float32Array;
  count: number;
}

export interface ScatterOptions {
  count: number;
  /** True where the walk area plants its own trees (no card there). */
  exclude: (x: number, z: number) => boolean;
  /** The ground a tree stands on. */
  groundAt: (x: number, z: number) => number;
  /** 0 summer … 1 late autumn. */
  season: number;
}

/** Up to `count` trees over a grid's wood, as many to a cell as its share of
 *  the whole. Deterministic. */
export function scatterForest(g: HeightGrid, bake: GroundBake, o: ScatterOptions): ForestScatter {
  const n = g.n;
  let total = 0;
  const share = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -g.size / 2 + i * g.cell; const z = -g.size / 2 + j * g.cell;
    const s = forestShare(bake, i, j);
    if (s < 0.05 || o.exclude(x, z)) continue;
    share[j * n + i] = s;
    total += s;
  }
  const per = total > 0 ? o.count / total : 0;
  const trees = new Float32Array(o.count * 4);
  const colours = new Float32Array(o.count * 3);
  const variants = new Float32Array(o.count);
  let k = 0;
  for (let j = 0; j < n && k < o.count; j++) for (let i = 0; i < n && k < o.count; i++) {
    const s = share[j * n + i];
    if (!s) continue;
    const e = s * per;
    const m = Math.floor(e) + (hash2i(i, j, 31) < e - Math.floor(e) ? 1 : 0);
    for (let t = 0; t < m && k < o.count; t++) {
      const x = -g.size / 2 + (i + hash2i(i * 8 + t, j, 32) - 0.5) * g.cell;
      const z = -g.size / 2 + (j + hash2i(i, j * 8 + t, 33) - 0.5) * g.cell;
      if (o.exclude(x, z)) continue;
      const r = hash2i(i * 8 + t, j * 8 + t, 34);
      const pine = hash2i(i >> 2, j >> 2, 35) < 0.3 ? r < 0.65 : r < 0.12;
      const h = pine ? 13 + hash2i(i, j * 8 + t, 36) * 11 : 11 + hash2i(i, j * 8 + t, 36) * 10;
      trees[k * 4] = x; trees[k * 4 + 1] = o.groundAt(x, z) - 1.2; trees[k * 4 + 2] = z; trees[k * 4 + 3] = h;
      const c = hash2i(i * 8 + t, j, 37);
      let rr: number; let gg: number; let bb: number;
      if (pine) { rr = 0.05 + c * 0.02; gg = 0.075 + c * 0.02; bb = 0.045; } else {
        // Summer's olive greens; in autumn, rust, gold and the bare grey-brown of oaks that have dropped.
        const turn = o.season * (0.6 + 0.4 * hash2i(i >> 1, j >> 1, 38));
        const pick = hash2i(i, j * 8 + t, 39);
        const autumn = pick < 0.4 ? [0.2, 0.1, 0.045] : pick < 0.65 ? [0.22, 0.15, 0.05] : [0.12, 0.1, 0.075];
        rr = 0.075 + c * 0.03; gg = 0.1 + c * 0.025; bb = 0.045;
        rr += (autumn[0] - rr) * turn; gg += (autumn[1] - gg) * turn; bb += (autumn[2] - bb) * turn;
      }
      colours[k * 3] = rr; colours[k * 3 + 1] = gg; colours[k * 3 + 2] = bb;
      variants[k] = pine ? 2 + (c < 0.5 ? 0 : 1) : (c < 0.5 ? 0 : 1);
      k++;
    }
  }
  return { trees: trees.subarray(0, k * 4), colours: colours.subarray(0, k * 3), variants: variants.subarray(0, k), count: k };
}

export const ATLAS_W = 512;
export const ATLAS_H = 256;
/** Cards nearer than this, m, shrink away: up close the walk area's own trees do the job. */
export const FOREST_NEAR = 260;

/** Four 128×256 cards side by side, grey crowns with alpha, the foot at the bottom row. Pure. */
export function bakeTreeAtlas(): Uint8Array {
  const W = ATLAS_W; const H = ATLAS_H; const CW = ATLAS_W / 4;
  const S = CW / 64;
  const out = new Uint8Array(W * H * 4);
  const put = (x: number, y: number, v: number, a: number) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const k = (y * W + x) * 4;
    if (a <= out[k + 3]) return;
    const b = Math.round(Math.max(0, Math.min(1, v)) * 255);
    out[k] = b; out[k + 1] = b; out[k + 2] = b; out[k + 3] = Math.round(a * 255);
  };
  for (let card = 0; card < 4; card++) {
    const ox = card * CW;
    const pine = card >= 2;
    // A short trunk.
    for (let y = 0; y < 20 * S; y++) for (let x = -2 * S; x <= 2 * S; x++) put(ox + 32 * S + x, y, 0.35, 1);
    if (!pine) {
      // A broadleaf crown: lumps of foliage, lit from above, darker inside and underneath.
      const lumps = 16;
      for (let l = 0; l < lumps; l++) {
        const ang = hash2i(l, card, 1) * Math.PI * 2; const rad = Math.sqrt(hash2i(l, card, 2));
        const cx = (32 + Math.cos(ang) * rad * (card === 0 ? 17 : 14)) * S;
        const cy = (74 + Math.sin(ang) * rad * (card === 0 ? 30 : 38)) * S;
        const r = (9 + hash2i(l, card, 3) * 8) * S;
        for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const dx = (x - cx) / r; const dy = (y - cy) / r;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          const nz = Math.sqrt(1 - d2);
          const lit = 0.45 + 0.35 * (dy * 0.7 + nz * 0.5) + 0.2 * (y / H);
          const speck = hash2i(x >> 1, y >> 1, card + 7) * 0.25;
          put(ox + x, y, lit - speck, 1);
        }
      }
    } else {
      // A pine: tiers of drooping branches, narrowing to the top.
      for (let y = 10 * S; y < 126 * S; y++) {
        const t = (y - 10 * S) / (116 * S);
        const tier = ((y - 10 * S) % (13 * S)) / (13 * S);
        const half = ((1 - t) * (card === 2 ? 22 : 17) * (0.55 + 0.45 * tier) + 1.5) * S;
        for (let x = Math.floor(-half); x <= half; x++) {
          const edge = Math.abs(x) / half;
          if (hash2i(x + 40, y, card) < edge * edge * 0.6) continue;
          put(ox + 32 * S + x, y, 0.4 + 0.35 * tier - edge * 0.15 + hash2i(x, y, 9) * 0.1, 1);
        }
      }
    }
  }
  return out;
}

export function makeForest(scatter: ForestScatter, far: number, anisotropy: number): ForestHandle {
  const atlas = new THREE.DataTexture(bakeTreeAtlas(), ATLAS_W, ATLAS_H, THREE.RGBAFormat, THREE.UnsignedByteType);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = anisotropy;
  atlas.needsUpdate = true;

  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geom = new THREE.InstancedBufferGeometry();
  geom.index = card.index;
  geom.setAttribute('position', card.attributes.position);
  geom.setAttribute('uv', card.attributes.uv);
  geom.setAttribute('normal', card.attributes.normal);
  geom.setAttribute('aTree', new THREE.InstancedBufferAttribute(scatter.trees, 4));
  geom.setAttribute('color', new THREE.InstancedBufferAttribute(scatter.colours, 3));
  geom.setAttribute('aVariant', new THREE.InstancedBufferAttribute(scatter.variants, 1));
  geom.instanceCount = scatter.count;
  card.dispose();

  const uFar = { value: far };
  const material = withHaze(new THREE.MeshStandardMaterial({
    map: atlas, vertexColors: true, alphaTest: 0.5, roughness: 0.95, metalness: 0,
  }), 'forest-cards', false, (shader) => {
    shader.uniforms.uForestFar = uFar;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTree;\nattribute float aVariant;\nuniform float uForestFar;\nvarying float vTreeFar;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2( ( aVariant + 0.04 + uv.x * 0.92 ) / 4.0, uv.y );')
      .replace('#include <beginnormal_vertex>', `
        vec3 tCam = cameraPosition - aTree.xyz;
        vec2 tD = normalize( tCam.xz + vec2( 1e-4, 0.0 ) );
        float tDist = length( tCam );
        vec3 objectNormal = normalize( vec3( tD.x * 0.55, 0.8, tD.y * 0.55 ) );
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
      .replace('#include <begin_vertex>', `
        float tFade = ( 1.0 - smoothstep( uForestFar * 0.75, uForestFar, tDist ) ) * smoothstep( ${(FOREST_NEAR * 0.6).toFixed(1)}, ${FOREST_NEAR.toFixed(1)}, tDist );
        vTreeFar = smoothstep( 600.0, uForestFar, tDist );
        vec3 transformed = aTree.xyz + ( vec3( tD.y, 0.0, -tD.x ) * position.x * aTree.w * 0.55 + vec3( 0.0, position.y * aTree.w, 0.0 ) ) * tFade;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTreeFar;')
      // Coverage kept through the mips: far cards would otherwise thin to nothing.
      .replace('#include <alphatest_fragment>', `
        diffuseColor.a = clamp( ( diffuseColor.a * ( 1.0 + vTreeFar * 0.6 ) - 0.5 ) / max( fwidth( diffuseColor.a ), 1e-4 ) + 0.5, 0.0, 1.0 );
        #include <alphatest_fragment>`);
  });
  const mesh = new THREE.Mesh(geom, material);
  mesh.name = 'earth-forest';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {
    mesh, count: scatter.count,
    dispose() { geom.dispose(); material.dispose(); atlas.dispose(); },
  };
}
