import { schema, t, type SchemaType } from "@colyseus/schema";
import { TILE_SIZE } from "./config.js";
import { isWalkableTile, type TileMap } from "./terrain.js";
import type { ZoneTheme } from "./zones.js";

/**
 * Wildlife is server-authoritative so it can be solid: a player and an animal
 * can never share a tile, and only the server can enforce that for everyone.
 * Like players, animals occupy a tile — or, mid-step, the one being stepped
 * onto — so a walking animal produces one state update per step.
 */
export const Animal = schema(
  {
    tx: t.uint16(),
    ty: t.uint16(),
    /** Which sprite the client draws — see art/animals.px.js. */
    species: t.string(),
    /** Last direction stepped; clients only use left/right, to flip the sprite. */
    dir: t.string().default("right"),
    moving: t.boolean().default(false),
    /** How long one step takes, so the client slides at the right pace. */
    stepMs: t.uint16().default(1000),
  },
  "Animal",
);
export type Animal = SchemaType<typeof Animal>;

export const ANIMALS_PER_ZONE = 22;

/** Which species roam each zone's theme; animals are dealt out round-robin. */
const SPECIES_BY_THEME: Record<ZoneTheme, string[]> = {
  light: ["sheep", "deer", "rabbit", "fox", "cow"],
  fire: ["camel", "goat", "rabbit", "lizard", "donkey"],
  earth: ["dog", "horse", "chicken", "donkey", "cow"],
  spirit: ["goat", "deer", "wolf", "fox", "rabbit"],
  water: ["sheep", "deer", "chicken", "cow", "donkey"],
  shadow: ["crow", "wolf", "crow"],
};

/** Walking pace in pixels/second (the player moves at ~145). */
const SPEED: Record<string, number> = {
  sheep: 14, camel: 18, goat: 20, dog: 30, crow: 22,
  rabbit: 36, deer: 32, horse: 34, chicken: 24, wolf: 30,
  fox: 34, cow: 12, donkey: 22, lizard: 40,
};

/** How many tiles an animal may drift from where it spawned. */
const LEASH_TILES = 7;

const STEPS = [
  { dir: "up", dx: 0, dy: -1 },
  { dir: "down", dx: 0, dy: 1 },
  { dir: "left", dx: -1, dy: 0 },
  { dir: "right", dx: 1, dy: 0 },
] as const;

type Brain = {
  homeX: number;
  homeY: number;
  stepEndsAt: number;
  idleUntil: number;
  stepsLeft: number;
  heading: (typeof STEPS)[number];
};

/**
 * A zone's animals and the little bit of AI that moves them: stand for a few
 * seconds, walk a short run of tiles, stand again — always on a walkable tile,
 * never onto a tile something else holds, never far from home.
 */
export class AnimalHerd {
  readonly animals = new Map<string, Animal>();
  private brains = new Map<string, Brain>();

  /**
   * @param isPlayerAt Whether anything else (a player, a villager) holds a tile.
   * Animals yield to them; they yield to animals via {@link animalAt}.
   */
  constructor(
    private terrain: TileMap,
    theme: ZoneTheme,
    private isPlayerAt: (tx: number, ty: number) => boolean,
    count = ANIMALS_PER_ZONE,
    /** Tiles to never start on ("tx:ty"), e.g. the doorstep in front of a building. */
    avoid: ReadonlySet<string> = new Set(),
  ) {
    const species = SPECIES_BY_THEME[theme] ?? SPECIES_BY_THEME.light;

    const open: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < terrain.height; ty++) {
      for (let tx = 0; tx < terrain.width; tx++) {
        if (isWalkableTile(terrain, tx, ty) && !avoid.has(`${tx}:${ty}`)) open.push({ tx, ty });
      }
    }

    for (let i = 0; i < Math.min(count, open.length); i++) {
      // Partial Fisher-Yates: swap a random remaining tile into place.
      const pick = i + Math.floor(Math.random() * (open.length - i));
      [open[i], open[pick]] = [open[pick], open[i]];
      const { tx, ty } = open[i];

      const kind = species[i % species.length];
      const stepMs = Math.round(((TILE_SIZE / (SPEED[kind] ?? 20)) * 1000) * (0.85 + Math.random() * 0.3));
      const id = `a${i}`;

      this.animals.set(id, new Animal({ tx, ty, species: kind, stepMs }));
      this.brains.set(id, {
        homeX: tx,
        homeY: ty,
        stepEndsAt: 0,
        idleUntil: Date.now() + Math.random() * 3000,
        stepsLeft: 0,
        heading: STEPS[Math.floor(Math.random() * STEPS.length)],
      });
    }
  }

  animalAt(tx: number, ty: number, except?: Animal) {
    for (const animal of this.animals.values()) {
      if (animal !== except && animal.tx === tx && animal.ty === ty) return animal;
    }
    return undefined;
  }

  update(now: number) {
    for (const [id, animal] of this.animals) {
      const brain = this.brains.get(id);
      if (!brain) continue;

      if (animal.moving) {
        if (now < brain.stepEndsAt) continue;
        animal.moving = false;
      }
      if (now < brain.idleUntil) continue;

      if (brain.stepsLeft <= 0) brain.stepsLeft = 2 + Math.floor(Math.random() * 5);

      const step = this.chooseStep(animal, brain);
      if (!step) {
        // Boxed in by a tree, the water, or somebody standing there — wait it out.
        brain.stepsLeft = 0;
        brain.idleUntil = now + 800 + Math.random() * 1500;
        continue;
      }

      brain.heading = step;
      animal.tx += step.dx;
      animal.ty += step.dy;
      animal.dir = step.dir;
      animal.moving = true;
      brain.stepEndsAt = now + animal.stepMs;
      brain.stepsLeft--;

      if (brain.stepsLeft <= 0) {
        brain.idleUntil = brain.stepEndsAt + 1500 + Math.random() * 4500;
      }
    }
  }

  /** Mostly keeps its heading, sometimes turns; only ever picks a tile that's actually free. */
  private chooseStep(animal: Animal, brain: Brain) {
    const free = STEPS.filter((step) => this.isFree(animal, brain, animal.tx + step.dx, animal.ty + step.dy));
    if (free.length === 0) return undefined;
    const ahead = free.find((step) => step === brain.heading);
    if (ahead && Math.random() < 0.75) return ahead;
    return free[Math.floor(Math.random() * free.length)];
  }

  private isFree(animal: Animal, brain: Brain, tx: number, ty: number) {
    if (!isWalkableTile(this.terrain, tx, ty)) return false;
    if (Math.max(Math.abs(tx - brain.homeX), Math.abs(ty - brain.homeY)) > LEASH_TILES) return false;
    if (this.animalAt(tx, ty, animal)) return false;
    return !this.isPlayerAt(tx, ty);
  }
}
