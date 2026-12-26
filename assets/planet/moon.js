// The lost moon's ground, from Taste Lab's world (TasteLab/WORLD.md: its dust, seas, craters, boulders and seed) and the
// way Motor's canvas draws it (Motor/bend/CANVAS.bend: `crater`, `crater_look`, `ground_at.moon`), written again for
// three.js. The small craters are painted where they are seen, their slopes turned to the light; the large ones are
// really dug, so what stands on the moon stands in them.
import * as THREE from './three.module.js?v=3feb33f3bc';

export const MOON = { dust: '#cfcac0', seas: '#96918a', rock: '#b4aea4', craters: 0.62, cell: 3.4, cover: 0.35, seed: 7, plaza: 3.35, pave: '#dedad2', curb: '#a9a49b' };

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The large craters: where (a direction), how wide and how deep, in metres on a moon of radius R; none near the site. */
export function dig(R, random) {
  const pits = [];
  for (let tries = 0; tries < 400 && pits.length < 15; tries++) {
    const y = random() * 2 - 1, a = random() * Math.PI * 2, s = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s), r = 1.5 + 3.1 * random() ** 1.8;
    if (Math.acos(y) * R < 7.5 + r * 1.6) continue;
    if (pits.some((p) => p.d.angleTo(d) * R < (p.r + r) * 1.25)) continue;
    pits.push({ d, r, deep: r * 0.17 });
  }
  return pits;
}
/** What a pit does to the ground's height at q radii from its middle: a bowl, a rim, and what it threw out. */
const bowl = (q) => (q < 1 ? q * q * 1.28 - 1 : 0.28 * Math.exp(-(((q - 1) / 0.36) ** 2)));
export function heightAt(pits, R, d) {
  const calm = smooth(0.34, 0.6, Math.acos(Math.min(1, Math.max(-1, d.y))));
  let h = calm * 0.32 * (Math.sin(d.x * 5.1 + 1.3) * Math.sin(d.y * 4.3 + 0.7) * Math.sin(d.z * 4.7 + 2.1) + 0.35 * Math.sin(d.x * 11 + d.z * 9 + 0.4) * Math.sin(d.y * 7 - 0.6));
  for (const p of pits) {
    const c = d.dot(p.d);
    if (c < 0.8) continue;
    const q = (Math.acos(Math.min(1, c)) * R) / p.r;
    if (q < 2.2) h += bowl(q) * p.deep;
  }
  return h;
}

const GROUND = /* glsl */ `
  varying vec3 vMoon;
  uniform vec3 uDust, uSeas, uPave, uCurb;
  uniform float uCraters, uCell, uCover, uPlaza, uSeed, uRadius;
  float unit(uint h, uint shift) { return float((h >> shift) & 255u) / 255.0; }
  uint hash(uint h) { h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; return h ^ (h >> 15); }
  // Space cut in cubes, at most one crater in each: where p is from its centre, in radii.
  vec3 crater(vec3 p, float size, uint seed, float density) {
    vec3 i = floor(p / size);
    uvec3 u = uvec3(i + 4096.0);
    uint h = hash(u.x * 73856093u ^ u.y * 19349663u ^ u.z * 83492791u ^ seed), h2 = hash(h + 2654435761u);
    if (unit(h, 0u) >= density) return vec3(99.0);
    float r = size * (0.08 + 0.12 * unit(h, 24u));
    vec3 c = (i + 0.3 + 0.4 * vec3(unit(h, 8u), unit(h, 16u), unit(h2, 0u))) * size;
    return (p - c) / r;
  }
  // Its floor's share of the seas' colour, of white, and the slope its wall gives the light.
  vec3 look(float q) {
    bool inside = q < 1.0;
    float rim = clamp(1.0 - abs(q - 1.05) / 0.2, 0.0, 1.0) * 0.2 + (inside ? 0.0 : clamp(2.0 - q, 0.0, 1.0) * 0.05);
    float slope = inside ? 1.6 * q : q < 1.45 ? -1.2 * clamp((1.45 - q) / 0.45, 0.0, 1.0) : 0.0;
    return vec3(inside ? (1.0 - q * q * 0.75) * 0.55 : 0.0, rim, slope);
  }
  vec3 flatten(vec3 v, vec3 n) { return normalize(v - n * dot(v, n) + vec3(0.00001, 0.0, 0.0)); }
  float speck(vec3 p) { uvec3 u = uvec3(floor(p) + 4096.0); return unit(hash(u.x * 73856093u ^ u.y * 19349663u ^ u.z * 83492791u), 8u); }
  float grain(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec4 a = vec4(speck(i), speck(i + vec3(1, 0, 0)), speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)));
    vec4 b = vec4(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)));
    vec4 k = mix(a, b, f.z); vec2 l = mix(k.xy, k.zw, f.y);
    return mix(l.x, l.y, f.x);
  }
  vec3 ground(vec3 p, vec3 n, out vec3 tilt) {
    float wob = sin(p.z * 0.37);
    float k = clamp(0.5 + 0.42 * sin(p.x * 0.45 + 0.6 * wob) * sin(p.z * 0.41 + p.y * 0.33) + 0.08 * sin(p.x * 1.7 + p.z * 1.3), 0.0, 1.0);
    vec3 dust = mix(uDust, uSeas, smoothstep(0.0, 1.0, clamp(k + uCover - 0.5, 0.0, 1.0)));
    uint seed = uint(uSeed);
    vec3 o1 = crater(p, uCell, seed, uCraters), o2 = crater(p, uCell * 0.34, seed + 977u, min(uCraters * 1.3, 1.0));
    vec3 l1 = look(length(o1)), l2 = look(length(o2));
    // Far away the small ones would only shimmer.
    float near = 1.0 - smoothstep(0.35, 1.0, length(fwidth(p)) / (uCell * 0.05));
    l2 *= near;
    vec3 soil = mix(mix(dust, uSeas, clamp(l1.x + l2.x * 0.8, 0.0, 1.0)), vec3(1.0), clamp(l1.y + l2.y * 0.7, 0.0, 1.0));
    soil = mix(soil, uSeas, (grain(p * 2.0) * 0.6 + grain(p * 7.0) * 0.4 * near - 0.5) * 0.3);
    tilt = (flatten(o1, n) * l1.z + flatten(o2, n) * l2.z * 0.7) * 0.42;
    float rho = length(p.xz), soft = fwidth(rho) + 0.01;
    if (p.y > 0.0 && rho < uPlaza + 0.2) {
      float away = abs(rho - uPlaza), in_ = 1.0 - smoothstep(uPlaza - soft, uPlaza + soft, rho);
      vec2 at = abs(fract(p.xz / 0.84) - 0.5), line = smoothstep(vec2(0.47), vec2(0.5), at);
      soil = mix(soil, mix(uPave, uCurb, max(line.x, line.y) * 0.45), in_);
      soil = mix(soil, uCurb, 1.0 - smoothstep(0.09, 0.09 + soft, away));
      tilt *= 1.0 - in_;
    }
    return soil;
  }
`;

/** The ball itself, and `paint(dust, seas)`. */
export function createMoon(R, pits) {
  const geo = new THREE.SphereGeometry(1, 384, 256), p = geo.attributes.position, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    d.multiplyScalar(R + heightAt(pits, R, d));
    p.setXYZ(i, d.x, d.y, d.z);
  }
  geo.computeVertexNormals();
  const uniforms = {
    uDust: { value: new THREE.Color(MOON.dust) }, uSeas: { value: new THREE.Color(MOON.seas) }, uPave: { value: new THREE.Color(MOON.pave) }, uCurb: { value: new THREE.Color(MOON.curb) },
    uCraters: { value: MOON.craters }, uCell: { value: MOON.cell }, uCover: { value: MOON.cover }, uPlaza: { value: MOON.plaza }, uSeed: { value: MOON.seed }, uRadius: { value: R },
  };
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMoon;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMoon = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 tilt;\ndiffuseColor.rgb = ground(vMoon, normalize(vMoon), tilt);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - (viewMatrix * vec4(tilt, 0.0)).xyz);');
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return { mesh, paint(dust, seas) { uniforms.uDust.value.set(dust); uniforms.uSeas.value.set(seas); } };
}

/** A boulder: a ball of flat faces pushed in here and there, a little sunk. */
export function boulder(size, material, random) {
  const geo = new THREE.IcosahedronGeometry(size, 1), p = geo.attributes.position, v = new THREE.Vector3(), pushes = [];
  for (let i = 0; i < 5; i++) pushes.push(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const n of pushes) { const over = v.dot(n) - size * 0.66; if (over > 0) v.addScaledVector(n, -over); }
    p.setXYZ(i, v.x, v.y * 0.86, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
