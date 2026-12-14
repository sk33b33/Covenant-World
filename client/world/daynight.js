import * as THREE from "three";

// A day that passes in real time, the same for everyone: it is read from the
// wall clock (or fixed with ?time=0.5), not simulated, so two players looking
// at the same zone always see the same hour.

export const DAY_MS = 8 * 60 * 1000;

// phase: 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk.
// sun / amb: colour and strength of the directional and ambient light, as
// multiples of a zone's own base. tint multiplies every unlit sprite so
// characters and scenery darken and warm with the light. sky multiplies the
// background and fog. night (0..1) drives lamps, fireflies and what flies.
const KEYS = [
  { t: 0.0, sun: [0x8a9ce0, 0.3], amb: [0x6a7ab8, 0.62], tint: [0.58, 0.64, 0.9], sky: 0.5, night: 1 },
  { t: 0.2, sun: [0x8a9ce0, 0.3], amb: [0x6a7ab8, 0.62], tint: [0.58, 0.64, 0.9], sky: 0.5, night: 1 },
  { t: 0.27, sun: [0xff9a60, 0.65], amb: [0xe0b090, 0.8], tint: [1.0, 0.84, 0.72], sky: 0.85, night: 0.45 },
  { t: 0.34, sun: [0xffe0b0, 0.92], amb: [0xfff0e0, 0.92], tint: [1.0, 0.95, 0.88], sky: 1.0, night: 0.08 },
  { t: 0.5, sun: [0xfff4e0, 1.0], amb: [0xffffff, 1.0], tint: [1, 1, 1], sky: 1.0, night: 0 },
  { t: 0.68, sun: [0xffe0a8, 1.0], amb: [0xfff0dc, 0.95], tint: [1.0, 0.97, 0.9], sky: 1.0, night: 0 },
  { t: 0.76, sun: [0xff9a50, 0.9], amb: [0xe8b898, 0.86], tint: [1.0, 0.84, 0.68], sky: 0.9, night: 0.35 },
  { t: 0.83, sun: [0x9a88d0, 0.45], amb: [0x8a88c8, 0.72], tint: [0.74, 0.74, 0.92], sky: 0.68, night: 0.8 },
  { t: 0.9, sun: [0x8a9ce0, 0.3], amb: [0x6a7ab8, 0.62], tint: [0.58, 0.64, 0.9], sky: 0.5, night: 1 },
  { t: 1.0, sun: [0x8a9ce0, 0.3], amb: [0x6a7ab8, 0.62], tint: [0.58, 0.64, 0.9], sky: 0.5, night: 1 },
];

/** What a room looks like when it isn't lit by the sky at all. */
export const INTERIOR_ENV = {
  phase: 0.5,
  night: 0.6,
  glow: 0.8,
  sky: 1,
  ambK: 1,
  sunK: 1,
  ambColor: new THREE.Color(1, 1, 1),
  sunColor: new THREE.Color(1, 1, 1),
  tint: new THREE.Color(1, 1, 1),
  sunDir: new THREE.Vector3(-0.4, 0.8, -0.4).normalize(),
};

const A = new THREE.Color();
const B = new THREE.Color();

function blend(t) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)));
  const s = k * k * (3 - 2 * k);
  return { a, b, s };
}

const env = {
  phase: 0,
  night: 0,
  glow: 0,
  sky: 1,
  ambK: 1,
  sunK: 1,
  ambColor: new THREE.Color(),
  sunColor: new THREE.Color(),
  tint: new THREE.Color(),
  sunDir: new THREE.Vector3(),
};

/**
 * The light at a moment. `when` is a wall-clock time in ms, or a fixed phase
 * (0..1) if it is below 1 — which is how ?time= pins the hour for testing.
 * `theme` bends it: the ruined world of Revelation never sees a bright noon.
 * Returns one shared object; read it, don't keep it.
 */
export function sampleEnvironment(when, theme) {
  let phase = when < 1 ? when : ((when % DAY_MS) / DAY_MS + 0.34) % 1; // start each cycle in the morning
  if (theme === "shadow") phase = 0.74 + 0.16 * Math.sin(phase * Math.PI * 2);

  const { a, b, s } = blend(phase);
  env.phase = phase;
  env.night = a.night + (b.night - a.night) * s;
  env.sky = a.sky + (b.sky - a.sky) * s;
  env.ambColor.set(a.amb[0]).lerp(B.set(b.amb[0]), s);
  env.ambK = a.amb[1] + (b.amb[1] - a.amb[1]) * s;
  env.sunColor.set(a.sun[0]).lerp(B.set(b.sun[0]), s);
  env.sunK = a.sun[1] + (b.sun[1] - a.sun[1]) * s;
  env.tint.setRGB(
    a.tint[0] + (b.tint[0] - a.tint[0]) * s,
    a.tint[1] + (b.tint[1] - a.tint[1]) * s,
    a.tint[2] + (b.tint[2] - a.tint[2]) * s,
  );
  // Lamps and windows glow most when it is dark, a little even at noon.
  env.glow = Math.min(1, 0.25 + env.night * 0.9);

  // The sun crosses the sky east to west; at night a low moon takes over.
  const angle = (phase - 0.25) * Math.PI * 2;
  const elevation = Math.sin(angle);
  if (elevation > 0.02) env.sunDir.set(-Math.cos(angle), 0.25 + 0.75 * elevation, -0.35).normalize();
  else env.sunDir.set(-0.5, 0.7, -0.4).normalize();

  void A;
  return env;
}

/** "14:30" for a phase. */
export function clockText(phase) {
  const minutes = Math.floor(phase * 24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
