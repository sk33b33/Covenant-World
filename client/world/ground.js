import { hash2, hashString, valueNoise } from "./noise.js";

// The ground is composited once per zone onto one big canvas (then lifted onto
// a lit plane). Tiles alone read as a visible grid, so this pass hides it:
// neighbouring terrain types bleed softly into each other, water gets a
// shoreline, large slow patches of light and shade run across everything, and
// small decals (pebbles, leaves, cracks, lily pads…) are scattered on top.

// How far (px) a neighbouring terrain's texture reaches into a tile, along edges and around corners.
const BLEED = 14;
const BLEED_CORNER = 12;

// Decals per theme: chance per tile and weighted frames, by terrain kind.
const DECALS = {
  light: {
    grass: { p: 0.3, kinds: [["decal_leaves", 1], ["decal_flowers", 1.4], ["decal_moss", 1], ["decal_pebbles", 0.6]] },
    flowers: { p: 0.35, kinds: [["decal_flowers", 3], ["decal_leaves", 1]] },
    sand: { p: 0.25, kinds: [["decal_ripple", 1.4], ["decal_pebbles", 1]] },
    path: { p: 0.22, kinds: [["decal_pebbles", 1], ["decal_leaves", 0.7]] },
    water: { p: 0.07, kinds: [["decal_lily", 1]] },
  },
  fire: {
    sand: { p: 0.32, kinds: [["decal_ripple", 3], ["decal_pebbles", 1], ["decal_crack", 1]] },
    grass: { p: 0.28, kinds: [["decal_leaves_dry", 2], ["decal_pebbles", 1], ["decal_crack", 0.6]] },
    flowers: { p: 0.3, kinds: [["decal_leaves_dry", 2], ["decal_flowers", 1]] },
    path: { p: 0.25, kinds: [["decal_pebbles", 1], ["decal_crack", 1.4]] },
    water: { p: 0.04, kinds: [["decal_lily", 1]] },
  },
  earth: {
    grass: { p: 0.26, kinds: [["decal_leaves", 1.2], ["decal_flowers", 1.2], ["decal_pebbles", 0.8]] },
    flowers: { p: 0.35, kinds: [["decal_flowers", 3]] },
    path: { p: 0.3, kinds: [["decal_pebbles", 2], ["decal_crack", 1], ["decal_leaves_dry", 0.6]] },
    sand: { p: 0.28, kinds: [["decal_pebbles", 2], ["decal_crack", 1]] },
    water: { p: 0.03, kinds: [["decal_lily", 1]] },
  },
  spirit: {
    grass: { p: 0.3, kinds: [["decal_leaves_dry", 1.4], ["decal_pebbles", 1.4], ["decal_moss", 1]] },
    flowers: { p: 0.3, kinds: [["decal_flowers", 2], ["decal_leaves_dry", 1]] },
    path: { p: 0.24, kinds: [["decal_pebbles", 2], ["decal_crack", 0.8]] },
    sand: { p: 0.24, kinds: [["decal_pebbles", 2], ["decal_ripple", 1]] },
    water: { p: 0.03, kinds: [["decal_lily", 1]] },
  },
  water: {
    grass: { p: 0.3, kinds: [["decal_leaves", 1], ["decal_flowers", 1.6], ["decal_moss", 1.2]] },
    flowers: { p: 0.35, kinds: [["decal_flowers", 3], ["decal_leaves", 1]] },
    sand: { p: 0.28, kinds: [["decal_ripple", 2.5], ["decal_pebbles", 1.2]] },
    path: { p: 0.2, kinds: [["decal_pebbles", 1]] },
    water: { p: 0.1, kinds: [["decal_lily", 1]] },
  },
  shadow: {
    grass: { p: 0.36, kinds: [["decal_ash", 3], ["decal_crack", 2], ["decal_ember", 0.7], ["decal_pebbles", 1]] },
    flowers: { p: 0.3, kinds: [["decal_ash", 2], ["decal_crack", 1]] },
    path: { p: 0.3, kinds: [["decal_ash", 2], ["decal_crack", 2], ["decal_ember", 0.5]] },
    sand: { p: 0.3, kinds: [["decal_ash", 3], ["decal_crack", 1]] },
    water: { p: 0.0, kinds: [] },
  },
};

// Marks that should sit softly in the ground rather than read as drawn on it.
const DECAL_ALPHA = { decal_crack: 0.4, decal_ripple: 0.6, decal_ash: 0.7, decal_moss: 0.6, decal_pebbles: 0.85 };

const SOLID_AS_GROUND = new Set(["tree", "rock", "tent", "cave", "building"]);

function pick(list, roll) {
  const total = list.reduce((sum, [, weight]) => sum + weight, 0);
  let acc = roll * total;
  for (const [name, weight] of list) {
    acc -= weight;
    if (acc <= 0) return name;
  }
  return list[list.length - 1][0];
}

function makeCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

const DIAGONALS = [
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: 1, dy: 1 },
];

/** Smooth 0..0.5 falloff: half-and-half exactly at the boundary, fading to nothing `depth` px in. */
function falloff(distance, depth) {
  if (distance >= depth) return 0;
  return Math.min(1, 0.5 * Math.pow(1 - distance / depth, 1.4));
}

const NEIGHBOURS = [
  { edge: "N", dx: 0, dy: -1 },
  { edge: "S", dx: 0, dy: 1 },
  { edge: "W", dx: -1, dy: 0 },
  { edge: "E", dx: 1, dy: 0 },
];

/**
 * Builds the zone's ground. Returns the canvas plus a 1-pixel-per-tile water mask
 * (white = water) for the animated overlay, and the list of water tiles.
 */
export function buildGround({ terrainData, tileAt, tileNoise, groundFrameName, tileSize: size, groundSheet, floraSheet, themeKey }) {
  const { width, height } = terrainData;
  const canvas = makeCanvas(width * size, height * size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const seed = hashString(`ground:${themeKey}`) & 0x7fffffff;

  const frameAt = (tx, ty) => {
    const kind = tileAt(tx, ty);
    return { kind, frame: groundFrameName(kind, tileNoise(tx, ty)) };
  };
  const drawFrame = (name, x, y) => {
    const frame = groundSheet.frames[name]?.frame;
    if (frame) ctx.drawImage(groundSheet.img, frame.x, frame.y, frame.w, frame.h, x, y, size, size);
  };

  // 1. Base tiles.
  const grid = [];
  for (let ty = 0; ty < height; ty++) {
    const row = [];
    for (let tx = 0; tx < width; tx++) {
      const cell = frameAt(tx, ty);
      row.push(cell);
      drawFrame(cell.frame, tx * size, ty * size);
    }
    grid.push(row);
  }
  const cellAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= width || ty >= height ? null : grid[ty][tx]);

  // 2. Blend neighbouring land textures into each other, per pixel. Each side
  // contributes half-and-half at the boundary, so the two tiles agree where they
  // meet; world-space noise wobbles the boundary so it meanders instead of
  // following the tile grid, and corners round off.
  const pixelsOfFrame = new Map();
  const framePixels = (name) => {
    let data = pixelsOfFrame.get(name);
    if (!data) {
      const frame = groundSheet.frames[name]?.frame;
      const tile = makeCanvas(size, size);
      const tg = tile.getContext("2d", { willReadFrequently: true });
      if (frame) tg.drawImage(groundSheet.img, frame.x, frame.y, frame.w, frame.h, 0, 0, size, size);
      data = tg.getImageData(0, 0, size, size).data;
      pixelsOfFrame.set(name, data);
    }
    return data;
  };

  const W = canvas.width;
  const terrainImage = ctx.getImageData(0, 0, W, canvas.height);
  const px = terrainImage.data;
  const land = (cell) => cell && cell.kind !== "water";

  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const here = grid[ty][tx];
      if (here.kind === "water") continue;

      const contributions = [];
      for (const { dx, dy } of NEIGHBOURS) {
        const other = cellAt(tx + dx, ty + dy);
        if (land(other) && other.frame !== here.frame) contributions.push({ edge: true, dx, dy, pixels: framePixels(other.frame) });
      }
      for (const { dx, dy } of DIAGONALS) {
        const other = cellAt(tx + dx, ty + dy);
        if (!land(other) || other.frame === here.frame) continue;
        // Only where both sides of the corner are our own terrain; otherwise the edges already cover it.
        if (cellAt(tx + dx, ty)?.frame === here.frame && cellAt(tx, ty + dy)?.frame === here.frame) {
          contributions.push({ edge: false, dx, dy, pixels: framePixels(other.frame) });
        }
      }
      if (!contributions.length) continue;

      for (let py = 0; py < size; py++) {
        for (let pxl = 0; pxl < size; pxl++) {
          const gx = tx * size + pxl;
          const gy = ty * size + py;
          const wobble = (valueNoise(gx * 0.06, gy * 0.06, seed) * 2 - 1) * 3.4;
          const at = (gy * W + gx) * 4;
          const own = (py * size + pxl) * 4;

          for (const c of contributions) {
            let w;
            if (c.edge) {
              const distance = c.dx === 0 ? (c.dy < 0 ? py + 0.5 : size - py - 0.5) : c.dx < 0 ? pxl + 0.5 : size - pxl - 0.5;
              // The boundary is shifted by `wobble` toward the positive side; both tiles see the same shift.
              w = falloff(distance + (c.dx < 0 || c.dy < 0 ? wobble : -wobble), BLEED);
            } else {
              const cornerX = c.dx < 0 ? 0 : size;
              const cornerY = c.dy < 0 ? 0 : size;
              w = falloff(Math.hypot(pxl + 0.5 - cornerX, py + 0.5 - cornerY) + wobble * 0.5, BLEED_CORNER);
            }
            if (w <= 0.01) continue;
            px[at] += (c.pixels[own] - px[at]) * w;
            px[at + 1] += (c.pixels[own + 1] - px[at + 1]) * w;
            px[at + 2] += (c.pixels[own + 2] - px[at + 2]) * w;
          }
        }
      }
    }
  }
  ctx.putImageData(terrainImage, 0, 0);

  // 3. Shorelines: lighter shallows on the water side, damp earth and a thin
  // foam line on the land side.
  const shore = (x, y, edge, color, depth) => {
    const g = {
      N: ctx.createLinearGradient(x, y, x, y + depth),
      S: ctx.createLinearGradient(x, y + size, x, y + size - depth),
      W: ctx.createLinearGradient(x, y, x + depth, y),
      E: ctx.createLinearGradient(x + size, y, x + size - depth, y),
    }[edge];
    g.addColorStop(0, color);
    g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
  };
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const here = grid[ty][tx];
      for (const { edge, dx, dy } of NEIGHBOURS) {
        const other = cellAt(tx + dx, ty + dy);
        if (!other) continue;
        if (here.kind === "water" && other.kind !== "water") {
          shore(tx * size, ty * size, edge, "rgba(190,236,246,0.42)", 9);
        } else if (here.kind !== "water" && other.kind === "water") {
          shore(tx * size, ty * size, edge, "rgba(18,30,26,0.22)", 7);
          // Foam: short broken dashes right at the water line.
          ctx.fillStyle = "rgba(255,255,255,0.55)";
          const horizontal = edge === "N" || edge === "S";
          for (let i = 0; i < size; i += 4) {
            if (hash2(tx * 7 + i, ty * 5 + edge.charCodeAt(0), seed) > 0.62) continue;
            const along = i;
            const across = edge === "N" || edge === "W" ? 0 : size - 1;
            ctx.fillRect(
              tx * size + (horizontal ? along : across),
              ty * size + (horizontal ? across : along),
              horizontal ? 3 : 1,
              horizontal ? 1 : 3,
            );
          }
        }
      }
    }
  }

  // 4. Slow large-scale light and shade, so no stretch of ground repeats evenly.
  const macroScale = 2;
  const macro = makeCanvas(width * macroScale, height * macroScale);
  const mg = macro.getContext("2d");
  const image = mg.createImageData(macro.width, macro.height);
  for (let y = 0; y < macro.height; y++) {
    for (let x = 0; x < macro.width; x++) {
      const fx = x / macroScale;
      const fy = y / macroScale;
      const v = 0.55 * valueNoise(fx * 0.06, fy * 0.06, seed) + 0.3 * valueNoise(fx * 0.17, fy * 0.17, seed + 7) + 0.15 * valueNoise(fx * 0.5, fy * 0.5, seed + 13);
      const c = Math.round(255 * (0.34 + 0.46 * v));
      const i = (y * macro.width + x) * 4;
      image.data[i] = c;
      image.data[i + 1] = c;
      image.data[i + 2] = c;
      image.data[i + 3] = 255;
    }
  }
  mg.putImageData(image, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.38;
  ctx.drawImage(macro, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  // 5. Decals.
  const rules = DECALS[themeKey] ?? DECALS.light;
  const waterTiles = [];
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const { kind } = grid[ty][tx];
      if (kind === "water") waterTiles.push({ tx, ty });
      if (SOLID_AS_GROUND.has(kind)) continue;
      const rule = rules[kind];
      if (!rule || !rule.kinds.length) continue;

      // Lily pads only on open water, not at the shoreline.
      if (kind === "water") {
        const open = NEIGHBOURS.every(({ dx, dy }) => cellAt(tx + dx, ty + dy)?.kind === "water");
        if (!open) continue;
      }
      if (hash2(tx, ty, seed + 21) > rule.p) continue;

      const name = pick(rule.kinds, hash2(tx, ty, seed + 22));
      const frame = floraSheet.frames[name]?.frame;
      if (!frame) continue;
      const x = tx * size + 2 + hash2(tx, ty, seed + 23) * (size - frame.w - 4);
      const y = ty * size + 2 + hash2(tx, ty, seed + 24) * (size - frame.h - 4);
      ctx.globalAlpha = DECAL_ALPHA[name] ?? 0.9;
      ctx.drawImage(floraSheet.img, frame.x, frame.y, frame.w, frame.h, Math.round(x), Math.round(y), frame.w, frame.h);
      ctx.globalAlpha = 1;
    }
  }

  // 6. A 1px-per-tile water mask for the animated overlay.
  const mask = makeCanvas(width, height);
  const maskCtx = mask.getContext("2d");
  maskCtx.fillStyle = "#000";
  maskCtx.fillRect(0, 0, width, height);
  maskCtx.fillStyle = "#fff";
  for (const { tx, ty } of waterTiles) maskCtx.fillRect(tx, ty, 1, 1);

  return { canvas, ctx, mask, waterTiles };
}
