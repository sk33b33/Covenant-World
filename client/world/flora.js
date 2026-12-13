import { hash2, hashString, valueNoise } from "./noise.js";

// Non-solid scenery: what grows where, per zone theme. Placement is a pure
// function of the tile grid, so every client grows the same garden and the
// server needs to know nothing about it (animals and trees are the solid
// things — see server/src/animals.ts and terrain.ts).

/**
 * Per-frame rendering traits.
 *  sway   — how far the top drifts in the wind, as a fraction of sprite width
 *  base   — foot darkening (1 = none); taller things get more
 *  shadow — ground shadow width as a fraction of sprite width (0 = none)
 *  glow   — a soft light at [offsetY from centre, colour, size px]
 */
export const FLORA_KINDS = {
  tuft_lush: { sway: 0.14, base: 0.88 },
  tuft_dry: { sway: 0.14, base: 0.88 },
  tuft_dead: { sway: 0.1, base: 0.88 },
  grass_tall: { sway: 0.12, base: 0.8 },
  grass_tall_dry: { sway: 0.12, base: 0.8 },
  flowers_yellow: { sway: 0.1, base: 0.86 },
  flowers_pink: { sway: 0.1, base: 0.86 },
  flowers_white: { sway: 0.1, base: 0.86 },
  flowers_violet: { sway: 0.1, base: 0.86 },
  flowers_red: { sway: 0.1, base: 0.86 },
  flowers_dry: { sway: 0.1, base: 0.86 },
  fern: { sway: 0.06, base: 0.84, shadow: 0.6 },
  fern_dark: { sway: 0.06, base: 0.84, shadow: 0.6 },
  bush_round: { sway: 0.035, base: 0.8, shadow: 0.9 },
  bush_lush: { sway: 0.035, base: 0.8, shadow: 0.9 },
  bush_pink: { sway: 0.035, base: 0.8, shadow: 0.9 },
  bush_white: { sway: 0.035, base: 0.8, shadow: 0.9 },
  bush_yellow: { sway: 0.035, base: 0.8, shadow: 0.9 },
  bush_dry: { sway: 0.03, base: 0.8, shadow: 0.9 },
  bush_dead: { sway: 0.02, base: 0.8, shadow: 0.7 },
  hedge: { sway: 0.012, base: 0.78, shadow: 0.95 },
  mushrooms_red: { sway: 0, base: 0.9 },
  mushrooms_brown: { sway: 0, base: 0.9 },
  mushrooms_glow: { sway: 0, base: 0.9, glow: [0, 0xb070ff, 26] },
  reeds: { sway: 0.1, base: 0.8 },
  cactus_tall: { sway: 0, base: 0.82, shadow: 0.8 },
  cactus_barrel: { sway: 0, base: 0.85, shadow: 0.9 },
  agave: { sway: 0.012, base: 0.84, shadow: 0.8 },
  thistle: { sway: 0.08, base: 0.85 },
  heather: { sway: 0.07, base: 0.86 },
  rock_small: { sway: 0, base: 0.88, shadow: 0.9 },
  rock_small_b: { sway: 0, base: 0.88, shadow: 0.9 },
  rock_sand: { sway: 0, base: 0.88, shadow: 0.9 },
  rock_dark: { sway: 0, base: 0.88, shadow: 0.9 },
  pebbles: { sway: 0, base: 0.95 },
  bones: { sway: 0, base: 0.92 },
  skull: { sway: 0, base: 0.92, shadow: 0.7 },
  ember_vent: { sway: 0, base: 0.9, shadow: 0.9, glow: [0, 0xff6a3a, 34] },
  crystals: { sway: 0, base: 0.85, shadow: 0.8, glow: [4, 0xb070ff, 42] },
  barrel: { sway: 0, base: 0.82, shadow: 0.9 },
  crate: { sway: 0, base: 0.82, shadow: 0.9 },
  hay_bale: { sway: 0, base: 0.84, shadow: 0.9 },
  lamp_post: { sway: 0, base: 0.78, shadow: 0.7, glow: [12, 0xffc860, 52] },
  planter: { sway: 0.012, base: 0.84, shadow: 0.9 },
  signpost: { sway: 0, base: 0.82, shadow: 0.7 },
  log: { sway: 0, base: 0.86, shadow: 0.9 },
  stump: { sway: 0, base: 0.86, shadow: 0.9 },
};

// `tiles` maps a terrain kind to what may grow on it: a chance per tile and a
// weighted list of plants. `shore` applies next to water, replacing or adding
// to that — reeds and lush growth cluster at the water's edge.
const LUSH_MEADOW = [
  ["tuft_lush", 5], ["grass_tall", 2], ["bush_round", 2], ["bush_lush", 1], ["bush_pink", 1], ["bush_white", 1],
  ["fern", 2], ["flowers_yellow", 2], ["flowers_pink", 2], ["flowers_white", 2], ["flowers_violet", 1],
  ["mushrooms_red", 0.6], ["rock_small", 0.7], ["log", 0.25], ["stump", 0.25],
];

export const THEME_FLORA = {
  light: {
    tiles: {
      grass: { density: 0.17, kinds: LUSH_MEADOW },
      flowers: { density: 0.3, kinds: [["flowers_yellow", 3], ["flowers_pink", 3], ["flowers_white", 3], ["flowers_violet", 2], ["flowers_red", 1.5], ["tuft_lush", 2]] },
      sand: { density: 0.07, kinds: [["tuft_dry", 2], ["rock_small_b", 1], ["pebbles", 1.5]] },
      path: { density: 0.025, kinds: [["pebbles", 2], ["rock_small_b", 1]] },
    },
    shore: { density: 0.22, kinds: [["reeds", 6], ["grass_tall", 2], ["flowers_white", 1.5], ["fern", 1]] },
  },
  fire: {
    tiles: {
      sand: { density: 0.1, kinds: [["tuft_dry", 4], ["cactus_barrel", 1.2], ["cactus_tall", 0.9], ["agave", 1.2], ["bush_dry", 1.5], ["rock_sand", 1.5], ["bones", 0.35], ["skull", 0.2], ["pebbles", 1], ["grass_tall_dry", 0.8]] },
      grass: { density: 0.2, kinds: [["tuft_dry", 5], ["bush_dry", 2], ["flowers_dry", 1.5], ["cactus_barrel", 0.6], ["rock_sand", 1], ["grass_tall_dry", 1.2]] },
      flowers: { density: 0.25, kinds: [["flowers_dry", 3], ["flowers_yellow", 2], ["tuft_dry", 2]] },
      path: { density: 0.04, kinds: [["pebbles", 2], ["rock_sand", 0.6]] },
    },
    shore: { density: 0.3, kinds: [["reeds", 5], ["bush_lush", 1.5], ["grass_tall", 2], ["fern", 1.2], ["flowers_yellow", 1], ["tuft_lush", 3]] },
  },
  earth: {
    tiles: {
      grass: { density: 0.17, kinds: [["tuft_lush", 4], ["bush_round", 1.5], ["bush_pink", 1.5], ["bush_yellow", 1], ["flowers_yellow", 2], ["flowers_pink", 2], ["flowers_white", 2], ["flowers_red", 1.5], ["hedge", 0.9], ["fern", 0.6], ["planter", 0.5]] },
      flowers: { density: 0.3, kinds: [["flowers_yellow", 3], ["flowers_pink", 3], ["flowers_red", 3], ["flowers_white", 2], ["tuft_lush", 2]] },
      path: { density: 0.075, kinds: [["barrel", 1], ["crate", 1], ["hay_bale", 0.6], ["lamp_post", 1.2], ["signpost", 0.25], ["pebbles", 2]] },
      sand: { density: 0.1, kinds: [["planter", 1.5], ["barrel", 1], ["crate", 1], ["lamp_post", 1.2], ["pebbles", 2], ["hay_bale", 0.5]] },
    },
    shore: { density: 0.12, kinds: [["reeds", 4], ["flowers_white", 1.5], ["bush_round", 1]] },
  },
  spirit: {
    tiles: {
      grass: { density: 0.19, kinds: [["tuft_dry", 4], ["grass_tall_dry", 2], ["heather", 3], ["thistle", 2], ["bush_dry", 1], ["fern_dark", 1], ["rock_small", 2], ["rock_small_b", 1.5], ["flowers_violet", 1.5], ["flowers_white", 1], ["mushrooms_brown", 0.7], ["log", 0.2], ["stump", 0.2]] },
      flowers: { density: 0.3, kinds: [["flowers_violet", 3], ["flowers_white", 3], ["heather", 3]] },
      path: { density: 0.04, kinds: [["pebbles", 2], ["rock_small_b", 1.5]] },
      sand: { density: 0.07, kinds: [["rock_small", 1.5], ["tuft_dry", 2], ["pebbles", 2]] },
    },
    shore: { density: 0.2, kinds: [["reeds", 4], ["fern_dark", 2], ["heather", 1]] },
  },
  water: {
    tiles: {
      grass: { density: 0.18, kinds: [["tuft_lush", 4], ["grass_tall", 3], ["bush_round", 1.5], ["bush_lush", 1], ["flowers_yellow", 2], ["flowers_white", 2.5], ["flowers_pink", 1], ["fern", 1.5], ["mushrooms_brown", 0.4], ["log", 0.3], ["stump", 0.2], ["rock_small", 0.5]] },
      flowers: { density: 0.3, kinds: [["flowers_white", 3], ["flowers_yellow", 3], ["flowers_pink", 2], ["tuft_lush", 2]] },
      sand: { density: 0.09, kinds: [["reeds", 2], ["tuft_dry", 1], ["pebbles", 1.5], ["rock_small_b", 1]] },
      path: { density: 0.03, kinds: [["pebbles", 2], ["rock_small_b", 1]] },
    },
    shore: { density: 0.38, kinds: [["reeds", 6], ["grass_tall", 2], ["flowers_white", 1], ["fern", 1]] },
  },
  shadow: {
    tiles: {
      grass: { density: 0.19, kinds: [["tuft_dead", 5], ["bush_dead", 2.5], ["rock_dark", 2], ["bones", 0.7], ["skull", 0.4], ["ember_vent", 0.55], ["crystals", 0.5], ["mushrooms_glow", 0.7], ["pebbles", 1.5]] },
      flowers: { density: 0.22, kinds: [["tuft_dead", 3], ["mushrooms_glow", 1.5], ["crystals", 0.6]] },
      path: { density: 0.06, kinds: [["pebbles", 2], ["rock_dark", 1], ["bones", 0.3], ["ember_vent", 0.3]] },
      sand: { density: 0.08, kinds: [["tuft_dead", 2], ["pebbles", 1.5], ["rock_dark", 1], ["bones", 0.4], ["ember_vent", 0.3]] },
    },
    shore: { density: 0.14, kinds: [["bush_dead", 2], ["crystals", 1.2], ["mushrooms_glow", 1.5]] },
  },
};

function pickWeighted(list, roll) {
  const total = list.reduce((sum, [, weight]) => sum + weight, 0);
  let acc = roll * total;
  for (const [kind, weight] of list) {
    acc -= weight;
    if (acc <= 0) return kind;
  }
  return list[list.length - 1][0];
}

/**
 * Decides every plant in a zone. Returns instances grouped by frame name:
 * { items: Map<frameName, {x, z, scale, flip}[]> }.
 */
export function scatterFlora({ terrain, tileAt, themeKey, tileSize, hasFrame }) {
  const rules = THEME_FLORA[themeKey] ?? THEME_FLORA.light;
  const seed = hashString(`flora:${themeKey}`) & 0x7fffffff;
  const items = new Map();

  const nearWater = (tx, ty) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (tileAt(tx + dx, ty + dy) === "water") return true;
    }
    return false;
  };

  for (let ty = 0; ty < terrain.height; ty++) {
    for (let tx = 0; tx < terrain.width; tx++) {
      const table = rules.tiles[tileAt(tx, ty)];
      if (!table) continue;

      const shore = rules.shore && nearWater(tx, ty);
      // Low-frequency noise gathers plants into drifts and leaves clearings.
      const cluster = valueNoise(tx * 0.16, ty * 0.16, seed);
      const density = table.density * (0.35 + 1.5 * cluster) + (shore ? rules.shore.density : 0);
      if (hash2(tx, ty, seed + 1) > density) continue;

      const pool = shore && hash2(tx, ty, seed + 9) < 0.65 ? rules.shore.kinds : table.kinds;
      const kind = pickWeighted(pool, hash2(tx, ty, seed + 2));
      if (!hasFrame(kind)) continue;

      const list = items.get(kind) ?? [];
      list.push({
        x: (tx + 0.2 + 0.6 * hash2(tx, ty, seed + 3)) * tileSize,
        z: (ty + 0.35 + 0.55 * hash2(tx, ty, seed + 4)) * tileSize,
        scale: 0.92 + 0.22 * hash2(tx, ty, seed + 5),
        flip: hash2(tx, ty, seed + 6) < 0.5,
      });
      items.set(kind, list);
    }
  }

  return { items };
}
