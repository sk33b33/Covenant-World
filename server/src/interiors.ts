import { TERRAIN, getZoneTileMap, hash, seededRandom, type Random, type StructureKind, type TerrainKind, type TileMap } from "./terrain.js";
import { ZONES, getZone, type ZoneDefinition } from "./zones.js";

/**
 * The inside of every enterable structure. An interior is just another zone —
 * the same ZoneRoom runs it — whose map is generated from the structure it
 * belongs to. Ids look like "genesis:s0": the parent zone, then the structure's
 * id within that zone's map.
 *
 * Layouts are deterministic per id, like outdoor terrain, so every process
 * agrees on what's solid without shipping map data around.
 */

const SIZE: Record<StructureKind, { width: number; height: number }> = {
  tent: { width: 9, height: 8 },
  house: { width: 11, height: 9 },
  cave: { width: 17, height: 13 },
};

const KIND_SUBTITLE: Record<StructureKind, string> = {
  tent: "Inside the tent",
  house: "Inside the house",
  cave: "Inside the cave",
};

/** Resolves a zone id — an overworld zone or "<zone>:<structure>" — to its definition. */
export function resolveZone(id: unknown): ZoneDefinition {
  if (typeof id === "string" && id.includes(":")) {
    const [parentId, structureId] = id.split(":");
    const parent = ZONES[parentId];
    const structure = parent && getZoneTileMap(parent).structures.find((s) => s.id === structureId);
    if (parent && structure) {
      return {
        id,
        name: structure.name,
        subtitle: KIND_SUBTITLE[structure.kind],
        theme: parent.theme,
        tiles: SIZE[structure.kind],
        exits: {},
        interior: { parent: parentId, structureId, kind: structure.kind },
      };
    }
  }
  return getZone(id);
}

export function interiorZoneId(parentId: string, structureId: string) {
  return `${parentId}:${structureId}`;
}

const cache = new Map<string, TileMap>();

/** The map for any zone, overworld or interior. Generated once per process. */
export function getTileMap(zone: ZoneDefinition): TileMap {
  if (!zone.interior) return getZoneTileMap(zone);
  let map = cache.get(zone.id);
  if (!map) {
    map = buildInteriorMap(zone);
    cache.set(zone.id, map);
  }
  return map;
}

type Grid = string[][];
const CH = (kind: TerrainKind) => TERRAIN[kind].char as string;

export function buildInteriorMap(zone: ZoneDefinition): TileMap {
  const kind = zone.interior!.kind;
  const { width, height } = zone.tiles;

  // A generated layout can occasionally strand a pocket of floor; just re-roll
  // with the next seed until everything is reachable from the door.
  for (let attempt = 0; attempt < 40; attempt++) {
    const random = seededRandom(hash(`${zone.id}#${attempt}`));
    const grid: Grid = Array.from({ length: height }, () => Array<string>(width).fill(CH("wall")));
    const door = { tx: Math.floor(width / 2), ty: height - 1 };
    grid[door.ty][door.tx] = CH("door");

    if (kind === "tent") layoutTent(grid, width, height, random);
    else if (kind === "house") layoutHouse(grid, width, height, random);
    else layoutCave(grid, width, height, random);

    const spawn = { tx: door.tx, ty: door.ty - 1 };
    if (!isWalkableChar(grid[spawn.ty][spawn.tx])) continue;

    const reached = flood(grid, spawn.tx, spawn.ty);
    // Anything walkable that can't be reached becomes solid rock/wall.
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        if (grid[ty][tx] !== CH("door") && isWalkableChar(grid[ty][tx]) && !reached.has(ty * width + tx)) grid[ty][tx] = CH("wall");
      }
    }

    const spots: { tx: number; ty: number }[] = [];
    for (const key of reached) {
      const tx = key % width;
      const ty = Math.floor(key / width);
      const char = grid[ty][tx];
      if (char !== CH("floor") && char !== CH("rug")) continue;
      if (Math.abs(tx - spawn.tx) + Math.abs(ty - spawn.ty) < 3) continue;
      spots.push({ tx, ty });
    }
    if (spots.length < 3) continue;
    shuffle(spots, random);

    return {
      width,
      height,
      rows: grid.map((row) => row.join("")),
      structures: [],
      interior: { kind, door, spots },
    };
  }

  throw new Error(`could not lay out interior ${zone.id}`);
}

function isWalkableChar(char: string) {
  return char === CH("floor") || char === CH("rug") || char === CH("door");
}

/** Tiles reachable on foot from a start tile, as row*width+col keys. */
function flood(grid: Grid, startX: number, startY: number) {
  const width = grid[0].length;
  const seen = new Set<number>([startY * width + startX]);
  const queue = [[startX, startY]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * width + nx;
      if (ny < 0 || ny >= grid.length || nx < 0 || nx >= width || seen.has(key)) continue;
      // The door ends your visit — nothing is reachable *through* it.
      if (grid[ny][nx] === CH("door")) continue;
      if (!isWalkableChar(grid[ny][nx])) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

function shuffle<T>(items: T[], random: Random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

function fillFloor(grid: Grid, width: number, height: number) {
  for (let ty = 1; ty < height - 1; ty++) for (let tx = 1; tx < width - 1; tx++) grid[ty][tx] = CH("floor");
}

/** A nomad's tent: beds along the back, stores at the sides, a fire on a rug at the heart. */
function layoutTent(grid: Grid, width: number, height: number, random: Random) {
  fillFloor(grid, width, height);
  const cx = Math.floor(width / 2);

  for (let ty = 3; ty <= 5; ty++) for (let tx = cx - 2; tx <= cx + 2; tx++) grid[ty][tx] = CH("rug");
  grid[4][cx] = CH("fire");

  const flip = random() < 0.5;
  const back: TerrainKind[] = flip ? ["bed", "bed", "floor", "floor", "floor", "jar", "chest"] : ["jar", "chest", "floor", "floor", "floor", "bed", "bed"];
  back.forEach((kind, i) => {
    if (kind !== "floor") grid[1][1 + i] = CH(kind);
  });
  grid[4][1] = CH(random() < 0.5 ? "jar" : "chest");
  grid[5][width - 2] = CH(random() < 0.5 ? "chest" : "jar");
  if (random() < 0.6) grid[height - 2][1] = CH("jar");
}

/** A house: hearth and shelves on the back wall, beds in the corners, a long table on a rug. */
function layoutHouse(grid: Grid, width: number, height: number, random: Random) {
  fillFloor(grid, width, height);
  const cx = Math.floor(width / 2);

  grid[1][cx] = CH("hearth");
  grid[1][cx - 2] = CH("shelf");
  grid[1][cx + 2] = CH("shelf");
  grid[1][cx - 1] = CH("jar");
  grid[1][cx + 1] = CH("jar");
  grid[1][1] = CH("bed");
  grid[2][1] = CH("bed");
  grid[1][width - 2] = CH("bed");
  grid[2][width - 2] = CH("chest");

  for (let ty = 3; ty <= 5; ty++) for (let tx = cx - 2; tx <= cx + 2; tx++) grid[ty][tx] = CH("rug");
  for (let tx = cx - 1; tx <= cx + 1; tx++) grid[4][tx] = CH("table");

  if (random() < 0.5) grid[height - 2][1] = CH("chest");
  if (random() < 0.5) grid[height - 2][width - 2] = CH("jar");
  if (random() < 0.5) grid[5][1] = CH("shelf");
  if (random() < 0.5) grid[5][width - 2] = CH("jar");
}

/** A cave: a ragged chamber off a short passage, with a fire, stalagmites and a back altar. */
function layoutCave(grid: Grid, width: number, height: number, random: Random) {
  const cx = Math.floor(width / 2);
  const cy = 5;
  const rx = 6.6;
  const ry = 4.3;

  for (let ty = 1; ty < height - 3; ty++) {
    for (let tx = 1; tx < width - 1; tx++) {
      const d = ((tx - cx) / rx) ** 2 + ((ty - cy) / ry) ** 2;
      if (d < 0.78 + (random() - 0.5) * 0.7) grid[ty][tx] = CH("floor");
    }
  }
  // The passage from the mouth up into the chamber.
  for (let ty = cy + 2; ty < height - 1; ty++) grid[ty][cx] = CH("floor");
  grid[height - 3][cx - 1] = random() < 0.5 ? CH("floor") : grid[height - 3][cx - 1];

  const floor = (tx: number, ty: number) => grid[ty]?.[tx] === CH("floor");
  if (floor(cx, cy)) grid[cy][cx] = CH("fire");

  // The back of the chamber: an altar on the first floor tile found coming down the middle.
  for (let ty = 1; ty < cy; ty++) {
    if (floor(cx, ty)) {
      grid[ty][cx] = CH("altar");
      break;
    }
  }

  const candidates: { tx: number; ty: number }[] = [];
  for (let ty = 1; ty < height - 4; ty++) {
    for (let tx = 1; tx < width - 1; tx++) if (floor(tx, ty)) candidates.push({ tx, ty });
  }
  shuffle(candidates, random);

  let pillars = 0;
  let chests = 0;
  let jars = 0;
  for (const { tx, ty } of candidates) {
    if (Math.abs(tx - cx) <= 1 && ty >= cy - 1) continue; // keep the way in and the fire clear
    const nextToWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[ty + dy]?.[tx + dx] === CH("wall"));
    if (pillars < 6 && random() < 0.5) {
      grid[ty][tx] = CH("pillar");
      pillars++;
    } else if (chests < 2 && nextToWall) {
      grid[ty][tx] = CH("chest");
      chests++;
    } else if (jars < 3 && nextToWall) {
      grid[ty][tx] = CH("jar");
      jars++;
    }
  }
}
