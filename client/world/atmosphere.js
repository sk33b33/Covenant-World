import * as THREE from "three";
import { BILLBOARD_QUATERNION, windUniforms } from "./billboards.js";
import { mulberry32 } from "./noise.js";

// Things in the air and on the water: the water's own animation, cloud shadows
// drifting over the ground, floating motes (pollen, dust, embers…) and the soft
// glow around lamps, embers and cave mouths. Each builder returns scene objects
// plus an `update(now, dt, focus)` the zone calls every frame.

function radialTexture(stops) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const GLOW_TEXTURE = radialTexture([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,0.55)"], [1, "rgba(255,255,255,0)"]]);
const DOT_TEXTURE = radialTexture([[0, "rgba(255,255,255,1)"], [0.5, "rgba(255,255,255,0.6)"], [1, "rgba(255,255,255,0)"]]);

const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

// ---------------------------------------------------------------- glow

/**
 * Soft additive halos. Each item: { position: Vector3, color, size, phase? }.
 * They flicker a little so lamps and embers read as alive rather than painted.
 */
export function createGlowLayer(items) {
  if (!items.length) return null;

  const material = new THREE.MeshBasicMaterial({
    map: GLOW_TEXTURE,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    opacity: 0.75,
  });
  const mesh = new THREE.InstancedMesh(UNIT_PLANE, material, items.length);
  mesh.frustumCulled = false;

  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const colour = new THREE.Color();
  // Nudge each halo toward the camera so it isn't swallowed by the sprite it lights.
  const toward = new THREE.Vector3(0, 0, 1).applyQuaternion(BILLBOARD_QUATERNION).multiplyScalar(4);
  const placed = items.map((item) => ({ ...item, at: item.position.clone().add(toward), phase: item.phase ?? Math.random() * 6.28 }));
  placed.forEach((item, i) => mesh.setColorAt(i, colour.set(item.color)));
  mesh.instanceColor.needsUpdate = true;

  return {
    object: mesh,
    /** `env.glow` (0..1) is how dark it is: lamps and windows barely show at noon and blaze at night. */
    update(now, env) {
      const t = now / 1000;
      const glow = env?.glow ?? 0.75;
      material.opacity = 0.3 + 0.55 * glow;
      placed.forEach((item, i) => {
        const flicker = 0.92 + 0.08 * Math.sin(t * 6.3 + item.phase) + 0.05 * Math.sin(t * 13.1 + item.phase * 2.3);
        const s = item.size * flicker * (0.7 + 0.5 * glow);
        scale.set(s, s, 1);
        matrix.compose(item.at, BILLBOARD_QUATERNION, scale);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- water

const WATER_FRAGMENT = `
  uniform sampler2D uMask;
  uniform float uTime;
  uniform vec3 uTint;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec2 vPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    if (texture2D(uMask, vUv).r < 0.5) discard;
    vec2 p = vPos / 26.0;
    float t = uTime;
    float a = noise(p * 1.1 + vec2(t * 0.25, t * 0.11));
    float b = noise(p * 2.3 - vec2(t * 0.17, -t * 0.23));
    float bands = smoothstep(0.52, 0.9, a * 0.6 + b * 0.6);
    float spark = smoothstep(0.86, 0.97, noise(p * 5.5 + vec2(t * 0.9, t * 0.6)));
    float alpha = uStrength * (0.06 + bands * 0.2 + spark * 0.55);
    gl_FragColor = vec4(mix(uTint, vec3(1.0), spark), alpha);
  }
`;

const FLAT_VERTEX = `
  varying vec2 vUv;
  varying vec2 vPos;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPos = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Drifting highlights and sparkle over every water tile, on the GPU — no per-frame canvas work. */
export function createWaterOverlay({ mask, width, height, tint = 0xbfe8ff, strength = 1 }) {
  const texture = new THREE.CanvasTexture(mask);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMask: { value: texture },
      uTime: windUniforms.uTime,
      uTint: { value: new THREE.Color(tint) },
      uStrength: { value: strength },
    },
    vertexShader: FLAT_VERTEX,
    fragmentShader: WATER_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(width / 2, 0.35, height / 2);
  return {
    object: new THREE.Mesh(geometry, material),
    // Less glitter under the moon.
    update(env) {
      material.uniforms.uStrength.value = strength * (1 - 0.5 * (env?.night ?? 0));
    },
  };
}

// ---------------------------------------------------------------- clouds

const CLOUD_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    return 0.5 * noise(p) + 0.3 * noise(p * 2.1 + 3.7) + 0.2 * noise(p * 4.3 + 9.1);
  }

  void main() {
    vec2 p = vPos * 0.0034 + vec2(uTime * 0.011, uTime * 0.005);
    float cloud = smoothstep(0.5, 0.76, fbm(p));
    gl_FragColor = vec4(uColor, cloud * uOpacity);
  }
`;

/** Slow cloud shadows crossing the ground — a cheap, very readable sense of scale and height. */
export function createClouds({ width, height, color = 0x10181c, opacity = 0.2 }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: windUniforms.uTime,
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: FLAT_VERTEX,
    fragmentShader: CLOUD_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(width / 2, 1.2, height / 2);
  return {
    object: new THREE.Mesh(geometry, material),
    // Cloud shadows fade as the sun goes down — there's nothing to cast them.
    update(env) {
      material.uniforms.uOpacity.value = opacity * (1 - 0.7 * (env?.night ?? 0));
    },
  };
}

// ---------------------------------------------------------------- motes

/**
 * Per theme: what drifts through the air. `vel` is world px/second; `wobble` a
 * sideways meander; `twinkle` pulses brightness (for additive, glowing motes).
 */
export const PARTICLES = {
  light: { count: 90, color: 0xfff2a0, additive: true, size: 9, opacity: 0.9, vel: [6, 2, 3], wobble: 14, twinkle: true, y: [6, 90], night: "day" },
  fire: { count: 110, color: 0xe8cf9a, additive: false, size: 7, opacity: 0.5, vel: [40, 0, 10], wobble: 5, twinkle: false, y: [2, 60], night: "day" },
  earth: { count: 60, color: 0xf6eeda, additive: false, size: 6, opacity: 0.4, vel: [5, 1, 2], wobble: 8, twinkle: false, y: [5, 100], night: "day" },
  spirit: { count: 80, color: 0xdfe4e6, additive: false, size: 7, opacity: 0.55, vel: [48, -2, 14], wobble: 6, twinkle: false, y: [4, 80] },
  water: { count: 80, color: 0xc4f6ff, additive: true, size: 9, opacity: 0.85, vel: [4, 3, 2], wobble: 12, twinkle: true, y: [4, 70] },
  shadow: { count: 100, color: 0xff7a40, additive: true, size: 9, opacity: 0.95, vel: [6, 24, 4], wobble: 10, twinkle: true, y: [0, 150] },
};

/**
 * After dark the pollen and dust give way to fireflies — slow, warm, blinking
 * specks near the ground. Not in the desert or the ruins, which have their own.
 */
export const FIREFLIES = { count: 46, color: 0xd8ff70, additive: true, size: 11, opacity: 1, vel: [3, 0, 2], wobble: 30, twinkle: true, y: [6, 46], night: "only" };
const FIREFLY_THEMES = new Set(["light", "earth", "spirit", "water"]);
export const hasFireflies = (themeKey) => FIREFLY_THEMES.has(themeKey);

const BOX = { x: 460, z: 360 };

/** A volume of motes that follows the player, wrapping at its edges, so the air is always populated. */
export function createParticles(themeKey, override) {
  const spec = override ?? PARTICLES[themeKey] ?? PARTICLES.light;
  const rng = mulberry32(7);
  const n = spec.count;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const phase = new Float32Array(n);
  const base = new THREE.Color(spec.color);

  // Positions are stored relative to the focus box so wrapping is a modulo.
  const local = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    local[i * 3] = rng() * BOX.x * 2;
    local[i * 3 + 1] = spec.y[0] + rng() * (spec.y[1] - spec.y[0]);
    local[i * 3 + 2] = rng() * BOX.z * 2;
    phase[i] = rng() * 6.28;
    colors[i * 3] = base.r;
    colors[i * 3 + 1] = base.g;
    colors[i * 3 + 2] = base.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    map: DOT_TEXTURE,
    size: spec.size,
    sizeAttenuation: true,
    transparent: true,
    opacity: spec.opacity,
    depthWrite: false,
    vertexColors: true,
    blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const yRange = spec.y[1] - spec.y[0];
  const object = points;
  return {
    object: points,
    update(now, dt, focus, env) {
      const t = now / 1000;
      const night = env?.night ?? 0;
      // Daytime motes thin out after dark; fireflies only come out then.
      material.opacity = spec.opacity * (spec.night === "only" ? Math.max(0, (night - 0.3) / 0.7) : spec.night === "day" ? 1 - 0.8 * night : 1);
      object.visible = material.opacity > 0.01;
      for (let i = 0; i < n; i++) {
        const ix = i * 3;
        local[ix] += spec.vel[0] * dt + Math.sin(t * 0.7 + phase[i]) * spec.wobble * dt;
        local[ix + 1] += spec.vel[1] * dt + Math.sin(t * 1.1 + phase[i] * 2) * spec.wobble * 0.25 * dt;
        local[ix + 2] += spec.vel[2] * dt + Math.cos(t * 0.6 + phase[i]) * spec.wobble * dt;

        local[ix] = ((local[ix] % (BOX.x * 2)) + BOX.x * 2) % (BOX.x * 2);
        local[ix + 2] = ((local[ix + 2] % (BOX.z * 2)) + BOX.z * 2) % (BOX.z * 2);
        const rel = local[ix + 1] - spec.y[0];
        local[ix + 1] = spec.y[0] + (((rel % yRange) + yRange) % yRange);

        positions[ix] = focus.x - BOX.x + local[ix];
        positions[ix + 1] = local[ix + 1];
        positions[ix + 2] = focus.z - BOX.z + local[ix + 2];

        if (spec.twinkle) {
          const b = 0.55 + 0.45 * Math.sin(t * 2.3 + phase[i] * 3);
          colors[ix] = base.r * b;
          colors[ix + 1] = base.g * b;
          colors[ix + 2] = base.b * b;
        }
      }
      geometry.attributes.position.needsUpdate = true;
      if (spec.twinkle) geometry.attributes.color.needsUpdate = true;
    },
  };
}
