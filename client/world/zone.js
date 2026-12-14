import * as THREE from "three";
import { billboardPoint, buildBillboardLayer, buildShadowLayer } from "./billboards.js";
import { buildGround } from "./ground.js";
import { FLORA_KINDS, scatterFlora } from "./flora.js";
import { createClouds, createGlowLayer, createParticles, createWaterOverlay, FIREFLIES, hasFireflies } from "./atmosphere.js";
import { createFauna } from "./fauna.js";
import { hash2 } from "./noise.js";

// Everything that makes up one zone's scenery, built once when you arrive:
// the ground, the solid objects the server also knows about (trees, rocks,
// tents, caves), the non-solid flora, lights, water, clouds, motes and the
// creatures that fly or swim. Nothing here is rebuilt per frame — `update`
// only moves the few things that move.

const OBJECT_KINDS = ["tree", "rock", "tent", "cave"];
const OBJECT_FRAMES = { tree: "obj_tree", rock: "obj_rock", tent: "obj_tent", cave: "obj_cave" };

// How much each solid object sways. Palms bend most, oaks a little, stone not at all.
const OBJECT_SWAY = {
  tree: { light: 0.02, fire: 0.035, earth: 0.02, spirit: 0.02, water: 0.02, shadow: 0.008 },
  rock: {},
  tent: { light: 0.004, fire: 0.006, earth: 0.004, spirit: 0.004, water: 0.004, shadow: 0.003 },
  cave: {},
};

// Lit windows, embers and cave mouths, in each sprite's own design coordinates.
const OBJECT_GLOWS = {
  "*:cave": [{ at: [22, 30], color: 0xff9a50, size: 46 }],
  "earth:rock": [
    { at: [14.5, 23.5], color: 0xffd070, size: 24 }, { at: [29.5, 23.5], color: 0xffd070, size: 24 },
    { at: [12.5, 38.5], color: 0xffd070, size: 24 }, { at: [31.5, 38.5], color: 0xffd070, size: 24 },
  ],
  "shadow:rock": [
    { at: [18, 23.5], color: 0xff5a36, size: 30 }, { at: [27.5, 26], color: 0xff5a36, size: 26 },
    { at: [9.5, 28.5], color: 0xff5a36, size: 24 },
  ],
};

// A few zones draw one kind of tile as several variants, picked per tile, so a
// street of identical buildings doesn't read as copy-paste.
const OBJECT_VARIANTS = {
  "earth:rock": ["obj_rock", "obj_rock", "obj_rock_b", "obj_rock_c"],
};

// Enterable structures: lit doorways, windows and torches, in each sprite's own
// design coordinates ([x, y], colour, halo size). Keyed "kind:theme" or "kind".
const STRUCTURE_GLOWS = {
  tent: [{ at: [50, 73], color: 0xffa050, size: 64 }, { at: [24, 49], color: 0xffd070, size: 34 }],
  cave: [{ at: [80, 91], color: 0xffa050, size: 92 }, { at: [38, 52], color: 0xff9a50, size: 46 }, { at: [122, 52], color: 0xff9a50, size: 46 }],
  house: [{ at: [28, 72], color: 0xffd070, size: 44 }, { at: [76, 72], color: 0xffd070, size: 44 }],
  "cave:water": [{ at: [80, 91], color: 0x6aa8a0, size: 92 }, { at: [38, 52], color: 0xff9a50, size: 52 }, { at: [122, 52], color: 0xff9a50, size: 52 }],
  "cave:spirit": [{ at: [80, 91], color: 0xb89a60, size: 86 }, { at: [38, 52], color: 0xff9a50, size: 52 }, { at: [122, 52], color: 0xff9a50, size: 52 }],
  "cave:shadow": [{ at: [80, 91], color: 0xe0523a, size: 100 }, { at: [38, 52], color: 0xff6a3a, size: 52 }, { at: [122, 52], color: 0xff6a3a, size: 52 }],
  "house:shadow": [{ at: [28, 72], color: 0xff5a36, size: 40 }, { at: [76, 72], color: 0xff5a36, size: 40 }],
};

const THEME_WATER = {
  light: { tint: 0xbfe8ff, strength: 1 },
  fire: { tint: 0xb8f4ee, strength: 1 },
  earth: { tint: 0xcfe6ff, strength: 0.9 },
  spirit: { tint: 0xcfeaf0, strength: 0.9 },
  water: { tint: 0xcff0ff, strength: 1.1 },
  shadow: { tint: 0x9a70d0, strength: 0.6 },
};

const THEME_CLOUDS = {
  light: { color: 0x0e1a14, opacity: 0.1 },
  fire: { color: 0x2a1a08, opacity: 0.11 },
  earth: { color: 0x14110c, opacity: 0.12 },
  spirit: { color: 0x10161a, opacity: 0.16 },
  water: { color: 0x0a1a1c, opacity: 0.12 },
  shadow: { color: 0x05020a, opacity: 0.26 },
};

export function buildZone({ terrainData, bundle, themeKey, config, tileAt, tileNoise, groundFrameName, tileToPixel, renderer, shadowTexture }) {
  const size = config.tileSize;
  const width = terrainData.width * size;
  const height = terrainData.height * size;
  const group = new THREE.Group();
  const updaters = [];
  const glows = [];
  const shadowItems = [];

  // ---------------------------------------------------------------- ground
  const ground = buildGround({
    terrainData,
    tileAt,
    tileNoise,
    groundFrameName,
    tileSize: size,
    groundSheet: bundle.ground,
    floraSheet: bundle.flora,
    themeKey,
  });

  const groundTexture = new THREE.CanvasTexture(ground.canvas);
  groundTexture.colorSpace = THREE.SRGBColorSpace;
  groundTexture.magFilter = THREE.NearestFilter;
  groundTexture.minFilter = THREE.LinearMipmapLinearFilter;
  groundTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const groundGeometry = new THREE.PlaneGeometry(width, height);
  groundGeometry.rotateX(-Math.PI / 2);
  groundGeometry.translate(width / 2, 0, height / 2);
  group.add(new THREE.Mesh(groundGeometry, new THREE.MeshLambertMaterial({ map: groundTexture })));

  // A thin perimeter line marking the zone's edge.
  const border = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(width, 1, 0), new THREE.Vector3(width, 1, height),
      new THREE.Vector3(0, 1, height), new THREE.Vector3(0, 1, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }),
  );
  group.add(border);

  // ---------------------------------------------------------------- solid objects
  const buckets = new Map(); // frame name -> { kind, items }
  for (let ty = 0; ty < terrainData.height; ty++) {
    for (let tx = 0; tx < terrainData.width; tx++) {
      const kind = tileAt(tx, ty);
      if (!OBJECT_KINDS.includes(kind)) continue;
      const variants = OBJECT_VARIANTS[`${themeKey}:${kind}`] ?? [OBJECT_FRAMES[kind]];
      const frameName = variants[Math.floor(hash2(tx, ty, 21) * variants.length)];
      if (!buckets.has(frameName)) buckets.set(frameName, { kind, items: [] });
      buckets.get(frameName).items.push({ x: tileToPixel(tx), z: tileToPixel(ty) });
    }
  }

  for (const [frameName, { kind, items }] of buckets) {
    const frame = bundle.objects.frames[frameName]?.frame;
    if (!items.length || !frame) continue;

    group.add(
      buildBillboardLayer({
        img: bundle.objects.img,
        frame,
        sheetSize: bundle.objects.size,
        items,
        sway: OBJECT_SWAY[kind][themeKey] ?? 0,
        base: kind === "tree" ? 0.8 : 0.84,
      }),
    );
    for (const item of items) shadowItems.push({ x: item.x + 2, z: item.z + size * 0.18, w: frame.w * 0.8 });

    const spots = OBJECT_GLOWS[`${themeKey}:${kind}`] ?? OBJECT_GLOWS[`*:${kind}`] ?? [];
    for (const item of items) {
      const centre = new THREE.Vector3(item.x, frame.h / 2, item.z);
      for (const spot of spots) {
        const ox = spot.at[0] + 1 - frame.w / 2;
        const oy = frame.h / 2 - (spot.at[1] + 1);
        glows.push({ position: billboardPoint(centre, ox, oy), color: spot.color, size: spot.size });
      }
    }
  }

  // ---------------------------------------------------------------- structures
  // Tents, caves and houses you can walk into. Each stands over its solid
  // footprint, centred on its door tile; the server decides what's inside.
  const structureFrames = new Map();
  for (const structure of terrainData.structures ?? []) {
    const frameName = `str_${structure.kind}_${themeKey}`;
    const frame = bundle.structures.frames[frameName]?.frame;
    if (!frame) continue;
    if (!structureFrames.has(frameName)) structureFrames.set(frameName, { frame, kind: structure.kind, items: [] });

    const x = tileToPixel(structure.tx);
    const z = (structure.ty + 0.6) * size;
    structureFrames.get(frameName).items.push({ x, z });
    shadowItems.push({ x: x + 3, z: z + 6, w: frame.w * 0.96, d: 30 });

    const spots = STRUCTURE_GLOWS[`${structure.kind}:${themeKey}`] ?? STRUCTURE_GLOWS[structure.kind] ?? [];
    const centre = new THREE.Vector3(x, frame.h / 2, z);
    for (const spot of spots) {
      glows.push({
        position: billboardPoint(centre, spot.at[0] + 1 - frame.w / 2, frame.h / 2 - (spot.at[1] + 1)),
        color: spot.color,
        size: spot.size,
      });
    }
  }
  for (const { frame, items } of structureFrames.values()) {
    group.add(buildBillboardLayer({ img: bundle.structures.img, frame, sheetSize: bundle.structures.size, items, sway: 0, base: 0.86 }));
  }

  // ---------------------------------------------------------------- flora
  const { items: floraItems } = scatterFlora({
    terrain: terrainData,
    tileAt,
    themeKey,
    tileSize: size,
    hasFrame: (name) => !!bundle.flora.frames[name],
  });

  for (const [name, items] of floraItems) {
    const frame = bundle.flora.frames[name].frame;
    const traits = FLORA_KINDS[name] ?? {};

    group.add(
      buildBillboardLayer({
        img: bundle.flora.img,
        frame,
        sheetSize: bundle.flora.size,
        items,
        sway: traits.sway ?? 0,
        base: traits.base ?? 0.86,
      }),
    );

    if (traits.shadow) {
      for (const item of items) shadowItems.push({ x: item.x + 1.5, z: item.z + 2, w: frame.w * traits.shadow * item.scale, d: frame.w * traits.shadow * item.scale * 0.45 });
    }
    if (traits.glow) {
      const [oy, color, glowSize] = traits.glow;
      for (const item of items) {
        const centre = new THREE.Vector3(item.x, (frame.h * item.scale) / 2, item.z);
        glows.push({ position: billboardPoint(centre, 0, oy * item.scale), color, size: glowSize });
      }
    }
  }

  if (shadowItems.length) group.add(buildShadowLayer({ texture: shadowTexture, items: shadowItems }));

  // ---------------------------------------------------------------- light, water, sky
  const glowLayer = createGlowLayer(glows);
  if (glowLayer) {
    group.add(glowLayer.object);
    updaters.push((now, dt, focus, env) => glowLayer.update(now, env));
  }

  if (ground.waterTiles.length) {
    const spec = THEME_WATER[themeKey] ?? THEME_WATER.light;
    const water = createWaterOverlay({ mask: ground.mask, width, height, ...spec });
    group.add(water.object);
    updaters.push((now, dt, focus, env) => water.update(env));
  }

  const cloudSpec = THEME_CLOUDS[themeKey] ?? THEME_CLOUDS.light;
  const clouds = createClouds({ width, height, ...cloudSpec });
  group.add(clouds.object);
  updaters.push((now, dt, focus, env) => clouds.update(env));

  const motes = createParticles(themeKey);
  group.add(motes.object);
  updaters.push((now, dt, focus, env) => motes.update(now, dt, focus, env));

  if (hasFireflies(themeKey)) {
    const fireflies = createParticles(themeKey, FIREFLIES);
    group.add(fireflies.object);
    updaters.push((now, dt, focus, env) => fireflies.update(now, dt, focus, env));
  }

  const isWater = (tx, ty) => tileAt(tx, ty) === "water";
  const fauna = createFauna({
    sky: bundle.sky,
    themeKey,
    zoneWidth: width,
    zoneHeight: height,
    tileSize: size,
    waterTiles: ground.waterTiles,
    isWater,
    shadowTexture,
  });
  group.add(fauna.group);
  updaters.push((now, dt, focus, env) => fauna.update(now, dt, focus, env));

  return {
    group,
    groundTexture,
    width,
    height,
    update(now, dt, focus, env) {
      for (const update of updaters) update(now, dt, focus, env);
    },
  };
}
