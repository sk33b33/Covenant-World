import * as THREE from "three";
import { frameTexture, registerTinted } from "./billboards.js";
import { hashString, mulberry32 } from "./noise.js";

// Things that fly or swim. Unlike the walking animals (server state, solid —
// see server/src/animals.ts) these are scenery: nothing collides with them, so
// every client simply flies its own, deterministically from the zone. Their
// ground shadows do the 2.5D work — a shadow slides further from its creature
// and fades as it gains height, which is what makes the height readable.

/**
 * Per theme: what flies. `frames` are the two wing-beat frames; `h` is the
 * cruising height range in px; `speed` how quickly it loops its patch; `radius`
 * how big that patch is; `flap` wing-beats per second; `scale` sprite scale.
 */
const FLIERS = {
  light: [
    { frames: ["butterfly_y_1", "butterfly_y_2"], count: 8, h: [14, 42], speed: 0.5, radius: 150, flap: 9, scale: 1 },
    { frames: ["butterfly_b_1", "butterfly_b_2"], count: 8, h: [14, 42], speed: 0.45, radius: 150, flap: 9, scale: 1 },
    { frames: ["butterfly_p_1", "butterfly_p_2"], count: 6, h: [14, 42], speed: 0.5, radius: 150, flap: 9, scale: 1 },
    { frames: ["dove_1", "dove_2"], count: 4, h: [80, 130], speed: 0.14, radius: 380, flap: 4.5, scale: 1, glide: true },
  ],
  fire: [
    { frames: ["raven_1", "raven_2"], count: 5, h: [100, 160], speed: 0.1, radius: 420, flap: 2, scale: 1.5, glide: true },
    { frames: ["dragonfly_1", "dragonfly_2"], count: 8, h: [10, 30], speed: 0.7, radius: 110, flap: 22, scale: 1 },
  ],
  earth: [
    { frames: ["dove_1", "dove_2"], count: 9, h: [60, 120], speed: 0.18, radius: 300, flap: 5, scale: 1, glide: true },
    { frames: ["butterfly_y_1", "butterfly_y_2"], count: 5, h: [14, 40], speed: 0.5, radius: 130, flap: 9, scale: 1 },
    { frames: ["butterfly_p_1", "butterfly_p_2"], count: 5, h: [14, 40], speed: 0.5, radius: 130, flap: 9, scale: 1 },
  ],
  spirit: [
    { frames: ["raven_1", "raven_2"], count: 6, h: [110, 170], speed: 0.09, radius: 440, flap: 1.8, scale: 1.6, glide: true },
    { frames: ["butterfly_b_1", "butterfly_b_2"], count: 4, h: [14, 36], speed: 0.4, radius: 120, flap: 8, scale: 1 },
  ],
  water: [
    { frames: ["dragonfly_1", "dragonfly_2"], count: 10, h: [10, 30], speed: 0.7, radius: 120, flap: 22, scale: 1 },
    { frames: ["dove_1", "dove_2"], count: 6, h: [70, 120], speed: 0.16, radius: 360, flap: 4.5, scale: 1, glide: true },
    { frames: ["butterfly_b_1", "butterfly_b_2"], count: 6, h: [14, 40], speed: 0.45, radius: 140, flap: 9, scale: 1 },
  ],
  shadow: [
    { frames: ["bat_1", "bat_2"], count: 14, h: [30, 100], speed: 0.6, radius: 200, flap: 10, scale: 1.1 },
    { frames: ["raven_1", "raven_2"], count: 3, h: [90, 140], speed: 0.12, radius: 380, flap: 2.2, scale: 1.4, glide: true },
  ],
};

// Fish only make sense where there's water to leap from.
const FISH_THEMES = new Set(["light", "fire", "earth", "spirit", "water"]);

function ringTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const RING = ringTexture();

/**
 * Builds a zone's flyers and fish. Returns { group, update(now, dt, focus) }.
 * `isWater(tx, ty)` and `shadowTexture` come from the zone builder.
 */
export function createFauna({ sky, themeKey, zoneWidth, zoneHeight, tileSize, waterTiles, isWater, shadowTexture }) {
  const group = new THREE.Group();
  const rng = mulberry32(hashString(`sky:${themeKey}`));
  const spriteMaterials = new Map();
  const materialFor = (name) => {
    let material = spriteMaterials.get(name);
    if (!material) {
      material = registerTinted(new THREE.SpriteMaterial({ map: frameTexture(sky.img, sky.frames[name].frame, sky.size), alphaTest: 0.5 }));
      spriteMaterials.set(name, material);
    }
    return material;
  };

  const flyers = [];
  for (const spec of FLIERS[themeKey] ?? []) {
    if (!sky.frames[spec.frames[0]]) continue;
    const frame = sky.frames[spec.frames[0]].frame;
    for (let i = 0; i < spec.count; i++) {
      const sprite = new THREE.Sprite(materialFor(spec.frames[0]));
      sprite.scale.set(frame.w * spec.scale, frame.h * spec.scale, 1);
      group.add(sprite);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: shadowTexture, color: 0x0a0604, transparent: true, opacity: 0.3, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      group.add(shadow);

      flyers.push({
        spec,
        frame,
        sprite,
        shadow,
        // A third of them live near the middle, where players arrive.
        ax: i % 3 === 0 ? zoneWidth / 2 + (rng() - 0.5) * 700 : rng() * zoneWidth,
        az: i % 3 === 0 ? zoneHeight / 2 + (rng() - 0.5) * 500 : rng() * zoneHeight,
        r1: spec.radius * (0.55 + rng() * 0.45),
        r2: spec.radius * (0.4 + rng() * 0.4),
        w1: spec.speed * (0.8 + rng() * 0.5),
        w2: spec.speed * (0.5 + rng() * 0.5),
        p1: rng() * 6.28,
        p2: rng() * 6.28,
        h: spec.h[0] + rng() * (spec.h[1] - spec.h[0]),
        bob: 4 + rng() * 10,
        flapPhase: rng() * 6.28,
        facing: 1,
        lastX: 0,
      });
    }
  }

  // Fish: each water spot leaps now and then, throwing a ripple where it lands.
  const fish = [];
  const ripples = [];
  const open = (waterTiles ?? []).filter(({ tx, ty }) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => isWater(tx + dx, ty + dy)));
  const fishFrame = sky.frames.fish?.frame;

  if (FISH_THEMES.has(themeKey) && fishFrame && open.length) {
    const fishMaterial = new THREE.SpriteMaterial({ map: frameTexture(sky.img, fishFrame, sky.size), alphaTest: 0.5 });
    for (let i = 0; i < Math.min(8, open.length); i++) {
      const tile = open[Math.floor(rng() * open.length)];
      const sprite = new THREE.Sprite(registerTinted(fishMaterial.clone()));
      sprite.scale.set(fishFrame.w * 1.2, fishFrame.h * 1.2, 1);
      sprite.visible = false;
      group.add(sprite);
      fish.push({ sprite, x: (tile.tx + 0.5) * tileSize, z: (tile.ty + 0.5) * tileSize, leapAt: 1 + rng() * 6, t: -1, dx: 0 });
    }
  }
  const ambientSpots = open;

  for (let i = 0; i < 14 && ambientSpots.length; i++) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: RING, color: 0xe8fbff, transparent: true, opacity: 0, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    group.add(mesh);
    ripples.push({ mesh, age: 99, life: 1.3, x: 0, z: 0 });
  }

  const spawnRipple = (x, z, life = 1.3) => {
    const ripple = ripples.find((r) => r.age >= r.life);
    if (!ripple) return;
    ripple.age = 0;
    ripple.life = life;
    ripple.x = x;
    ripple.z = z;
    ripple.mesh.position.set(x, 0.5, z);
    ripple.mesh.visible = true;
  };

  let nextAmbient = 0;
  const NEAR = 760;

  return {
    group,
    update(now, dt, focus, env) {
      const t = now / 1000;
      const night = env?.night ?? 0;

      for (const f of flyers) {
        const near = Math.abs(f.ax - focus.x) < f.spec.radius + NEAR && Math.abs(f.az - focus.z) < f.spec.radius + NEAR;
        // Butterflies, doves and dragonflies turn in at night; bats and ravens don't.
        const asleep = night > 0.55 && !/^(bat|raven)/.test(f.spec.frames[0]);
        f.sprite.visible = f.shadow.visible = near && !asleep;
        if (!near || asleep) continue;

        const x = f.ax + Math.sin(t * f.w1 + f.p1) * f.r1 + Math.sin(t * f.w1 * 2.7 + f.p2) * f.r1 * 0.18;
        const z = f.az + Math.cos(t * f.w2 + f.p2) * f.r2 + Math.sin(t * f.w2 * 3.1 + f.p1) * f.r2 * 0.18;
        const y = f.h + Math.sin(t * 0.9 + f.flapPhase) * f.bob;

        const heading = x - f.lastX;
        if (Math.abs(heading) > 0.02) f.facing = heading < 0 ? -1 : 1;
        f.lastX = x;

        // Gliders mostly hold their wings out and beat only now and then.
        const beat = Math.sin(t * f.spec.flap * Math.PI * 2 + f.flapPhase);
        const frameName = f.spec.glide && beat < 0.7 ? f.spec.frames[1] : beat > 0 ? f.spec.frames[0] : f.spec.frames[1];
        const material = materialFor(frameName);
        if (f.sprite.material !== material) f.sprite.material = material;

        f.sprite.position.set(x, y, z);
        f.sprite.scale.x = f.facing * Math.abs(f.sprite.scale.x);

        // The shadow slides away from the creature and fades with height.
        const spread = f.frame.w * f.spec.scale * (0.9 + y / 140);
        f.shadow.scale.set(spread, spread * 0.55, 1);
        f.shadow.position.set(x + y * 0.32, 0.6, z + y * 0.18);
        f.shadow.material.opacity = Math.max(0.06, 0.34 - y / 520);
      }

      // Ripples spread and fade.
      for (const r of ripples) {
        if (r.age >= r.life) continue;
        r.age += dt;
        const k = Math.min(1, r.age / r.life);
        const s = 6 + k * 34;
        r.mesh.scale.set(s, s * 0.62, 1);
        r.mesh.material.opacity = 0.7 * (1 - k) * (1 - k);
        if (k >= 1) r.mesh.visible = false;
      }

      // Fish leap when they're near the player — no point animating the far side of the map.
      for (const f of fish) {
        const near = Math.abs(f.x - focus.x) < NEAR && Math.abs(f.z - focus.z) < NEAR;
        if (f.t < 0) {
          if (!near) continue;
          f.leapAt -= dt;
          if (f.leapAt <= 0) {
            f.t = 0;
            f.dx = (Math.random() < 0.5 ? -1 : 1) * (28 + Math.random() * 20);
            f.sprite.visible = true;
            spawnRipple(f.x, f.z, 1.1);
          }
          continue;
        }
        f.t += dt;
        const k = f.t / 0.85;
        if (k >= 1) {
          f.t = -1;
          f.leapAt = 4 + Math.random() * 7;
          f.sprite.visible = false;
          spawnRipple(f.x + f.dx, f.z, 1.4);
          f.x += f.dx;
          continue;
        }
        const arc = Math.sin(k * Math.PI);
        f.sprite.position.set(f.x + f.dx * k, 4 + arc * 36, f.z);
        // Nose up on the way out, down on the way in.
        f.sprite.material.rotation = (f.dx < 0 ? 1 : -1) * (0.9 - 1.8 * k) * 0.8;
        f.sprite.scale.x = (f.dx < 0 ? -1 : 1) * Math.abs(f.sprite.scale.x);
      }

      // Idle ripples near the player, so still water isn't glassy.
      if (ambientSpots.length && t > nextAmbient) {
        nextAmbient = t + 0.5 + Math.random() * 1.2;
        for (let tries = 0; tries < 8; tries++) {
          const tile = ambientSpots[Math.floor(Math.random() * ambientSpots.length)];
          const x = (tile.tx + 0.15 + Math.random() * 0.7) * tileSize;
          const z = (tile.ty + 0.15 + Math.random() * 0.7) * tileSize;
          if (Math.abs(x - focus.x) < NEAR && Math.abs(z - focus.z) < NEAR) {
            spawnRipple(x, z, 1.8);
            break;
          }
        }
      }
    },
  };
}
