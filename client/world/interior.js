import * as THREE from "three";
import { billboardPoint, buildBillboardLayer, buildShadowLayer } from "./billboards.js";
import { createGlowLayer } from "./atmosphere.js";
import { hash2 } from "./noise.js";

// The inside of a tent, house or cave: a lit floor, real 3D walls cut away at
// the front like a dolls' house so you can see in, furniture and wall hangings
// as billboards, and warm lights that flicker.
//
// Returned in TWO groups on purpose. `base` (floor + walls) is rendered first;
// then the depth buffer is cleared and `group` (everything standing up) is
// rendered over it. The sprites lean back with the camera, so an upright
// piece against a wall would otherwise be sliced off by the wall's own depth.

const TALL = 64;
const SILL = { tent: 10, house: 18, cave: 22 };

// What each furniture kind draws as, per interior kind (falling back to "*").
const FURNITURE = {
  bed: { tent: "furn_bed_tent", cave: "furn_bed_tent", "*": "furn_bed" },
  table: { "*": "furn_table" },
  hearth: { "*": "furn_hearth" },
  chest: { "*": "furn_chest" },
  shelf: { "*": "furn_shelf" },
  jar: { "*": "furn_jar" },
  pillar: { "*": "furn_pillar" },
  fire: { cave: "furn_fire_cave", "*": "furn_fire" },
  altar: { "*": "furn_altar" },
};

// Pieces that stand against a wall are pushed back to it; the rest stand mid-tile.
const AGAINST_WALL = new Set(["bed", "hearth", "shelf", "chest", "jar", "altar"]);

// Warm light given off by furniture: [height above the floor, colour, halo size].
const FURNITURE_GLOW = {
  hearth: [14, 0xff9a50, 70],
  fire: [10, 0xff9a50, 64],
  altar: [26, 0xffcf80, 44],
};

const LIGHT_COLOUR = 0xffa862;

function frameCanvas(sheet, name, crop) {
  const frame = sheet.frames[name].frame;
  const canvas = document.createElement("canvas");
  const sy = crop?.fromBottom ? frame.h - crop.fromBottom : 0;
  canvas.width = frame.w;
  canvas.height = crop?.fromBottom ?? frame.h;
  const g = canvas.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(sheet.img, frame.x, frame.y + sy, frame.w, canvas.height, 0, 0, frame.w, canvas.height);
  return canvas;
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

export function buildInterior({ terrainData, bundle, config, themeKey, tileToPixel, renderer, shadowTexture }) {
  const size = config.tileSize;
  const kind = terrainData.interiorKind ?? "house";
  const cols = terrainData.width;
  const rows = terrainData.height;
  const width = cols * size;
  const height = rows * size;

  const kindAt = (tx, ty) => {
    const char = terrainData.rows[ty]?.[tx];
    if (!char) return "wall";
    for (const [name, spec] of Object.entries(config.terrain)) if (spec.char === char) return name;
    return "wall";
  };
  const isWall = (tx, ty) => kindAt(tx, ty) === "wall";

  const base = new THREE.Group();
  const group = new THREE.Group();
  const updaters = [];

  // ---------------------------------------------------------------- floor
  const floors = bundle.floors;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0a0806";
  ctx.fillRect(0, 0, width, height);

  const drawTile = (name, tx, ty) => {
    const frame = floors.frames[name]?.frame;
    if (frame) ctx.drawImage(floors.img, frame.x, frame.y, frame.w, frame.h, tx * size, ty * size, size, size);
  };
  const rugName = kind === "house" ? "rug_house" : "rug_tent";

  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const tile = kindAt(tx, ty);
      if (tile === "wall") continue;
      drawTile(`floor_${kind}_${1 + Math.floor(hash2(tx, ty, 5) * 2)}`, tx, ty);
      if (tile === "rug") drawTile(rugName, tx, ty);
      if (tile === "door") drawTile("door_mat", tx, ty);
    }
  }

  // Rug borders where a rug ends.
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (kindAt(tx, ty) !== "rug") continue;
      const x = tx * size;
      const y = ty * size;
      const edge = (dx, dy) => {
        const other = kindAt(tx + dx, ty + dy);
        return other !== "rug" && other !== "table";
      };
      ctx.fillStyle = "rgba(30,12,8,0.55)";
      if (edge(0, -1)) ctx.fillRect(x, y, size, 2);
      if (edge(0, 1)) ctx.fillRect(x, y + size - 2, size, 2);
      if (edge(-1, 0)) ctx.fillRect(x, y, 2, size);
      if (edge(1, 0)) ctx.fillRect(x + size - 2, y, 2, size);
      ctx.fillStyle = "rgba(240,220,160,0.35)";
      if (edge(0, 1)) ctx.fillRect(x, y + size - 3, size, 1);
    }
  }

  // Walls darken the floor at their feet, where the room's light doesn't reach.
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (isWall(tx, ty)) continue;
      const x = tx * size;
      const y = ty * size;
      const shade = (x0, y0, x1, y1, w, h) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, "rgba(0,0,0,0.42)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), w, h);
      };
      if (isWall(tx, ty - 1)) shade(x, y, x, y + 18, size, 18);
      if (isWall(tx - 1, ty)) shade(x, y, x + 12, y, 12, size);
      if (isWall(tx + 1, ty)) shade(x + size, y, x + size - 12, y, 12, size);
    }
  }

  // Daylight spilling in through the doorway.
  const door = terrainData.interior.door;
  const spill = ctx.createRadialGradient((door.tx + 0.5) * size, (door.ty + 0.2) * size, 4, (door.tx + 0.5) * size, (door.ty - 0.8) * size, size * 3.4);
  spill.addColorStop(0, "rgba(255,240,200,0.42)");
  spill.addColorStop(1, "rgba(255,240,200,0)");
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = spill;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";

  const groundTexture = new THREE.CanvasTexture(canvas);
  groundTexture.colorSpace = THREE.SRGBColorSpace;
  groundTexture.magFilter = THREE.NearestFilter;
  groundTexture.minFilter = THREE.LinearMipmapLinearFilter;
  groundTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const floorGeometry = new THREE.PlaneGeometry(width, height);
  floorGeometry.rotateX(-Math.PI / 2);
  floorGeometry.translate(width / 2, 0, height / 2);
  base.add(new THREE.Mesh(floorGeometry, new THREE.MeshLambertMaterial({ map: groundTexture })));

  // ---------------------------------------------------------------- walls
  // A tile of wall is tall unless it is the low front edge of the room (floor
  // to its north, more wall to its south) — that one stays a sill so the room
  // can be seen into, and nothing tall stands between you and the player.
  const walls = bundle.walls;
  const tallTexture = canvasTexture(frameCanvas(walls, `wall_${kind}`));
  const sill = SILL[kind] ?? 16;
  const sillTexture = canvasTexture(frameCanvas(walls, `wall_${kind}`, { fromBottom: sill }));
  const capTexture = canvasTexture(frameCanvas(walls, `cap_${kind}`));
  const dim = new THREE.MeshLambertMaterial({ color: 0x1a1410 });

  const sides = (texture) => new THREE.MeshLambertMaterial({ map: texture });
  const capMaterial = new THREE.MeshLambertMaterial({ map: capTexture });

  const tall = [];
  const low = [];
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (!isWall(tx, ty)) continue;
      // Interior wall that no floor touches is never seen — skip it.
      const touchesFloor = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => !isWall(tx + dx, ty + dy));
      if (!touchesFloor) continue;
      const frontEdge = !isWall(tx, ty - 1) && ty + 1 < rows && isWall(tx, ty + 1);
      const frontRow = ty === rows - 1 && !isWall(tx, ty - 1);
      (frontEdge || frontRow ? low : tall).push({ tx, ty });
    }
  }

  const matrix = new THREE.Matrix4();
  const addWalls = (list, h, texture) => {
    if (!list.length) return;
    const geometry = new THREE.BoxGeometry(size, h, size);
    const material = [sides(texture), sides(texture), capMaterial, dim, sides(texture), sides(texture)];
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(({ tx, ty }, i) => {
      matrix.makeTranslation((tx + 0.5) * size, h / 2, (ty + 0.5) * size);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    base.add(mesh);
  };
  addWalls(tall, TALL, tallTexture);
  addWalls(low, sill, sillTexture);

  // ---------------------------------------------------------------- lights
  const ambient = new THREE.AmbientLight(0xffe6c8, themeKey === "shadow" ? 0.42 : 0.62);
  const fill = new THREE.DirectionalLight(0xfff0d8, 0.55);
  fill.position.set(width / 2 - 120, 320, height + 260);
  fill.target.position.set(width / 2, 0, height / 2);
  base.add(ambient, fill, fill.target);

  // ---------------------------------------------------------------- furniture
  const sheet = bundle.furniture;
  const pieces = new Map(); // frame name -> [{x, z}]
  const shadowItems = [];
  const glows = [];
  const lamps = []; // positions for real point lights

  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const tile = kindAt(tx, ty);
      const options = FURNITURE[tile];
      if (!options) continue;

      let name = options[kind] ?? options["*"];
      if (tile === "table" && hash2(tx, ty, 3) < 0.45) name = "furn_table_b";
      const frame = sheet.frames[name]?.frame;
      if (!frame) continue;

      const backed = AGAINST_WALL.has(tile) && isWall(tx, ty - 1);
      const x = tileToPixel(tx);
      const z = backed ? ty * size + 12 : (ty + 0.5) * size + 4;
      if (!pieces.has(name)) pieces.set(name, []);
      pieces.get(name).push({ x, z });
      shadowItems.push({ x: x + 1, z: z + 2, w: Math.min(frame.w, 30) * 0.9, d: 12 });

      const light = FURNITURE_GLOW[tile];
      if (light) {
        const centre = new THREE.Vector3(x, frame.h / 2, z);
        glows.push({ position: billboardPoint(centre, 0, light[0] - frame.h / 2 + 4), color: light[1], size: light[2] });
        lamps.push({ x, y: 38, z: z + 18 });
      }
    }
  }

  for (const [name, items] of pieces) {
    group.add(buildBillboardLayer({ img: sheet.img, frame: sheet.frames[name].frame, sheetSize: sheet.size, items, base: 0.9 }));
  }

  // ---------------------------------------------------------------- wall hangings
  // Hung on the faces of the back wall: torches, lanterns, windows, tapestries.
  const decor = new Map();
  const choices =
    kind === "house" ? ["deco_window", "deco_torch", "deco_tapestry", "deco_window"]
    : kind === "tent" ? ["deco_lantern", "deco_tapestry", "deco_lantern", "deco_torch"]
    : ["deco_torch", "deco_torch", "deco_torch", "deco_torch"];
  const LIFT = { deco_torch: 28, deco_lantern: 40, deco_window: 26, deco_tapestry: 22 };
  const GLOW_AT = { deco_torch: [0, 12, 0xff9a50, 46], deco_lantern: [0, -2, 0xffd070, 36], deco_window: [0, -4, 0xbcdcff, 30] };

  for (let ty = 0; ty < rows - 1; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (!isWall(tx, ty) || kindAt(tx, ty + 1) === "wall" || kindAt(tx, ty + 1) === "door") continue;
      // Not behind tall pieces of furniture, which would hide them anyway.
      const below = kindAt(tx, ty + 1);
      if (["shelf", "hearth", "altar"].includes(below)) continue;
      const roll = hash2(tx, ty, 11);
      if (roll > 0.34) continue;
      const name = choices[Math.floor(hash2(tx, ty, 12) * choices.length)];
      const frame = sheet.frames[name]?.frame;
      if (!frame) continue;

      const x = tileToPixel(tx);
      const z = (ty + 1) * size - 1;
      if (!decor.has(name)) decor.set(name, []);
      decor.get(name).push({ x, z, lift: LIFT[name] });

      const spot = GLOW_AT[name];
      if (spot) {
        const centre = new THREE.Vector3(x, frame.h / 2 + LIFT[name], z);
        glows.push({ position: billboardPoint(centre, spot[0], spot[1]), color: spot[2], size: spot[3] });
        if (name === "deco_torch") lamps.push({ x, y: 50, z: z + 14 });
      }
    }
  }
  for (const [name, items] of decor) {
    group.add(buildBillboardLayer({ img: sheet.img, frame: sheet.frames[name].frame, sheetSize: sheet.size, items, base: 1 }));
  }

  if (shadowItems.length) group.add(buildShadowLayer({ texture: shadowTexture, items: shadowItems, opacity: 0.35 }));

  // A handful of real point lights, spread out so the room has pools of warmth
  // rather than one flat wash. Capped: every light costs per-pixel work.
  const chosen = [];
  for (const lamp of lamps) {
    if (chosen.length >= 4) break;
    if (chosen.every((other) => Math.hypot(other.x - lamp.x, other.z - lamp.z) > size * 2.5)) chosen.push(lamp);
  }
  if (!chosen.length) chosen.push({ x: width / 2, y: 70, z: height / 2 });

  const pointLights = chosen.map((lamp, i) => {
    const light = new THREE.PointLight(LIGHT_COLOUR, 240, 380, 1);
    light.position.set(lamp.x, lamp.y, lamp.z);
    base.add(light);
    return { light, phase: i * 1.7 };
  });
  updaters.push((now) => {
    const t = now / 1000;
    for (const { light, phase } of pointLights) {
      light.intensity = 235 + 22 * Math.sin(t * 7.1 + phase) + 14 * Math.sin(t * 13.7 + phase * 2.1);
    }
  });

  const glowLayer = createGlowLayer(glows);
  if (glowLayer) {
    group.add(glowLayer.object);
    updaters.push((now, dt, focus, env) => glowLayer.update(now, env));
  }

  return {
    base,
    group,
    groundTexture,
    width,
    height,
    update(now, dt, focus, env) {
      for (const update of updaters) update(now, dt, focus, env);
    },
  };
}
